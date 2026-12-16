import "server-only";
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db, type OperationResult } from "@venore/plugin-sdk";
import {
  assetCategories,
  assetEvents,
  assets,
  labelBatches,
  labels,
  locationAreas,
  locationMerges,
  locations,
  assetLinks,
  assetTickets,
  inventories,
  inventoryItems,
  responsibilityAcceptances,
  stockItems,
  stockMovements,
  suppliers,
  teams,
  units,
} from "../../database/schema";
import type { AssetEventData, AssetEventType, AssetFields, AssetLinkKind, AssetPatch, AssetStatus, Person, StockItemFields, StockPlan } from "../../contracts/types";
import { failure } from "../results";
import type { AssetRow, EventRow } from "./asset-store";
import type { CategoryRow } from "./catalog-store";
import type { InventoryItemRow, InventoryRow } from "./inventory-store";
import type { AssetLinkRow } from "./link-store";
import { locationLabelSql, type AreaRow, type LocationRow, type MergeRow, type UnitRow } from "./place-store";
import type { SectorLabel } from "./label-store";
import type { StockItemRow, StockMovementRow } from "./stock-store";
import type { SupplierRow } from "./supplier-store";
import type { TeamRow } from "./team-store";

// Toda escrita de equipamento e de etiqueta acontece aqui, dentro de UMA transação. O service recebe uma `Unit` (as
// operações de banco, sem regra) e decide; se devolver falha, nada é gravado. Assim uma mudança nunca fica pela metade
// e duas pessoas mexendo no mesmo equipamento ao mesmo tempo não se atropelam: `lockAsset` trava a linha até o fim.
//
// Ordem das travas, sempre a mesma para não haver impasse: primeiro o equipamento, depois a etiqueta. O item de estoque
// é travado sozinho (nenhum caso de uso mexe em estoque e equipamento na mesma transação). A mescla de locais trava os
// dois locais e move os equipamentos com UM `UPDATE ... WHERE location_id = origem`, sem travar equipamento por
// equipamento (assim não disputa a ordem das travas com quem está movendo um equipamento ao mesmo tempo).

export type NewAssetValues = AssetFields & { sectorId: string; locationId: string; status: AssetStatus; labelCode: string | null; responsibleSince?: Date | null };
export type NewStockMovementValues = StockPlan & { itemId: string; actor: Person; reversesMovementId?: string };
export type NewEventValues = { assetId: string; type: AssetEventType; data: AssetEventData; laborCents: number | null; actor: Person; reversesEventId?: string };
export type PlaceValues = { name: string; nameKey: string };
export type LocationValues = PlaceValues & { unitId: string | null; areaId: string | null; scope: string };
export type NewMergeValues = {
  fromLocationId: string;
  toLocationId: string;
  fromLabel: string;
  toLabel: string;
  assetCount: number;
  stockItemIds: string[];
  actor: Person;
  reversesMergeId?: string;
};

/** Cadastros de apoio que se apagam quando nunca foram usados (features/delete-records). */
export type RecordKind = "category" | "unit" | "area" | "location" | "supplier";

export type Unit = {
  /** Lê o equipamento e trava a linha até o fim da transação. */
  lockAsset(assetId: string): Promise<AssetRow | null>;
  /** Lê a etiqueta e trava a linha até o fim da transação. */
  lockLabel(code: string): Promise<SectorLabel | null>;
  findEvent(eventId: string): Promise<EventRow | null>;
  findLocation(locationId: string): Promise<LocationRow | null>;
  /** "Unidade · Bloco · Sala" do local, para copiar no histórico. */
  findLocationLabel(locationId: string): Promise<string | null>;
  findCategory(categoryId: string): Promise<CategoryRow | null>;
  assetNumberTaken(assetNumber: string, exceptAssetId: string | null): Promise<boolean>;
  insertAsset(values: NewAssetValues): Promise<AssetRow>;
  updateAsset(assetId: string, patch: AssetPatch): Promise<void>;
  insertEvent(values: NewEventValues): Promise<EventRow>;
  markReversed(eventId: string, byEventId: string): Promise<void>;
  assignLabel(code: string, target: { type: "asset"; id: string }): Promise<void>;
  /** Solta a etiqueta do alvo: volta a ficar livre (a correção que troca a etiqueta de um equipamento). */
  releaseLabel(code: string): Promise<void>;
  /** Apaga de vez o equipamento e tudo que é dele (só para cadastro errado ou de teste: features/delete-asset). */
  purgeAsset(assetId: string): Promise<void>;
  /** Trava o cadastro de apoio; `sectorId` só existe na categoria. */
  lockRecord(kind: RecordKind, id: string): Promise<{ id: string; sectorId: string | null } | null>;
  /** O que ainda aponta para o cadastro, em palavras ("equipamentos", "histórico"…); null = nunca foi usado. */
  recordUsage(kind: RecordKind, id: string): Promise<string | null>;
  deleteRecord(kind: RecordKind, id: string): Promise<void>;
  /** Lê o lote de etiquetas e trava a linha até o fim da transação. */
  lockBatch(batchId: number): Promise<{ id: number; sectorId: string } | null>;
  /** As etiquetas do lote que se apagam (travadas): livres, sem equipamento e nunca citadas no histórico. */
  deletableLabels(batchId: number): Promise<string[]>;
  /** Apaga as etiquetas do lote; sem nenhuma etiqueta, apaga o lote também (devolve true). */
  deleteLabels(batchId: number, codes: string[]): Promise<boolean>;
  /** Lê a categoria e trava a linha: dois lotes da mesma categoria não tiram a mesma faixa de códigos. */
  lockCategory(categoryId: string): Promise<CategoryRow | null>;
  /** Todos os códigos que começam pelo prefixo (em qualquer setor: o código é único no portal). */
  labelCodesWithPrefix(prefix: string): Promise<string[]>;
  /** Cria o lote da categoria com as etiquetas e devolve o número dele. */
  insertLabelBatch(sectorId: string, categoryId: string, actor: Person, codes: string[]): Promise<number>;
  /** Lê o item de estoque e trava a linha até o fim da transação. */
  lockStockItem(itemId: string): Promise<StockItemRow | null>;
  stockNameTaken(sectorId: string, name: string, exceptItemId: string | null): Promise<boolean>;
  insertStockItem(sectorId: string, fields: StockItemFields): Promise<StockItemRow>;
  updateStockItem(itemId: string, patch: Partial<StockItemFields> & { quantity?: number; lastUnitCostCents?: number | null; active?: boolean }): Promise<void>;
  insertStockMovement(values: NewStockMovementValues): Promise<StockMovementRow>;
  findStockMovement(movementId: string): Promise<StockMovementRow | null>;
  markMovementReversed(movementId: string, byMovementId: string): Promise<void>;
  legacyTagTaken(legacyTag: string, exceptAssetId: string | null): Promise<boolean>;
  // Locais da instituição
  findUnit(unitId: string): Promise<UnitRow | null>;
  insertUnit(values: PlaceValues): Promise<UnitRow>;
  updateUnit(unitId: string, values: PlaceValues & { active: boolean }): Promise<void>;
  findArea(areaId: string): Promise<AreaRow | null>;
  insertArea(values: PlaceValues & { unitId: string | null; scope: string }): Promise<AreaRow>;
  updateArea(areaId: string, values: PlaceValues & { active: boolean }): Promise<void>;
  /** Locais ativos em `scope` com esta chave (para recusar duplicado com mensagem clara antes do índice). */
  activeLocationWithKey(scope: string, nameKey: string, exceptId: string | null): Promise<LocationRow | null>;
  activeAreaWithKey(scope: string, nameKey: string, exceptId: string | null): Promise<AreaRow | null>;
  activeUnitWithKey(nameKey: string, exceptId: string | null): Promise<UnitRow | null>;
  insertLocation(values: LocationValues): Promise<LocationRow>;
  updateLocation(locationId: string, values: Partial<LocationValues> & { active?: boolean; mergedIntoId?: string | null }): Promise<void>;
  /** Lê o local e trava a linha até o fim da transação. */
  lockLocation(locationId: string): Promise<LocationRow | null>;
  /** Move TODOS os equipamentos de um local para outro e devolve os ids movidos. */
  moveAllAssets(fromLocationId: string, toLocationId: string): Promise<string[]>;
  /** Devolve o equipamento ao local de antes, só se ele ainda está onde a mescla deixou. */
  moveAssetBack(assetId: string, fromLocationId: string, toLocationId: string): Promise<boolean>;
  /** Move os itens de estoque de um local (todos, ou só os `onlyIds`) e devolve os ids movidos. */
  moveStockItems(fromLocationId: string, toLocationId: string, onlyIds?: string[]): Promise<string[]>;
  insertMerge(values: NewMergeValues): Promise<MergeRow>;
  /** Lê a mescla e trava a linha até o fim da transação. */
  lockMerge(mergeId: string): Promise<MergeRow | null>;
  markMergeReversed(mergeId: string, byMergeId: string): Promise<void>;
  /** Os registros "moved" que a mescla criou e ainda não foram estornados. */
  listMergeEvents(mergeId: string): Promise<EventRow[]>;

  // Equipes e termo de responsabilidade
  findTeam(teamId: string): Promise<TeamRow | null>;
  insertTeam(values: PlaceValues): Promise<TeamRow>;
  updateTeam(teamId: string, values: PlaceValues & { active: boolean }): Promise<void>;
  activeTeamWithKey(nameKey: string, exceptId: string | null): Promise<TeamRow | null>;

  // Fornecedores e assistências
  findSupplier(supplierId: string): Promise<SupplierRow | null>;
  insertSupplier(values: PlaceValues & { contact: string }): Promise<SupplierRow>;
  updateSupplier(supplierId: string, values: PlaceValues & { contact: string; active: boolean }): Promise<void>;
  activeSupplierWithKey(nameKey: string, exceptId: string | null): Promise<SupplierRow | null>;
  /** `acceptedAt` vem do mesmo relógio de `assets.responsible_since` (o do servidor), para os dois se compararem. */
  insertAcceptance(values: { assetId: string; person: Person; termText: string; acceptedAt: Date }): Promise<void>;

  // Vínculos entre equipamentos
  /** Vínculos ativos em que o equipamento aparece, de um lado ou do outro. */
  activeLinksOf(assetId: string): Promise<AssetLinkRow[]>;
  findAssetLink(linkId: string): Promise<AssetLinkRow | null>;
  insertAssetLink(values: { assetId: string; relatedAssetId: string; kind: AssetLinkKind; note: string; actor: Person }): Promise<AssetLinkRow>;
  removeAssetLink(linkId: string, values: { removedAt: Date; removedByName: string }): Promise<void>;

  // Conferência de local
  lockInventory(inventoryId: string): Promise<InventoryRow | null>;
  openInventoryAt(sectorId: string, locationId: string): Promise<InventoryRow | null>;
  /** Equipamentos do setor cadastrados no local. */
  listAssetsAt(sectorId: string, locationId: string): Promise<AssetRow[]>;
  insertInventory(values: { sectorId: string; locationId: string; locationName: string; actor: Person; startedAt: Date }): Promise<InventoryRow>;
  insertInventoryItems(rows: { inventoryId: string; assetId: string; expected: boolean; fromLocationName?: string | null; foundAt?: Date | null; foundByName?: string | null }[]): Promise<void>;
  findInventoryItem(inventoryId: string, assetId: string): Promise<InventoryItemRow | null>;
  markInventoryItem(inventoryId: string, assetId: string, values: { foundAt: Date | null; foundByName: string | null }): Promise<void>;
  closeInventory(inventoryId: string, values: { closedAt: Date; closedByName: string }): Promise<void>;

  /** Liga o equipamento a um chamado do Colabora. Repetir o mesmo par não cria outra linha. */
  insertAssetTicket(values: { assetId: string; ticketId: number; ticketNumber: string; ticketTitle: string; opener: Person }): Promise<void>;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function unitFor(tx: Transaction): Unit {
  return {
    async lockAsset(assetId) {
      const [row] = await tx.select().from(assets).where(eq(assets.id, assetId)).limit(1).for("update");
      return row ?? null;
    },
    async lockLabel(code) {
      const [row] = await tx.select().from(labels).where(eq(labels.code, code)).limit(1).for("update");
      if (!row) return null;
      const [batch] = await tx
        .select({ sectorId: labelBatches.sectorId, categoryId: labelBatches.categoryId, categoryName: assetCategories.name })
        .from(labelBatches)
        .leftJoin(assetCategories, eq(assetCategories.id, labelBatches.categoryId))
        .where(eq(labelBatches.id, row.batchId))
        .limit(1);
      return batch ? { ...row, sectorId: batch.sectorId, categoryId: batch.categoryId, categoryName: batch.categoryName } : null;
    },
    async findEvent(eventId) {
      const [row] = await tx.select().from(assetEvents).where(eq(assetEvents.id, eventId)).limit(1);
      return row ?? null;
    },
    async findLocation(locationId) {
      const [row] = await tx.select().from(locations).where(eq(locations.id, locationId)).limit(1);
      return row ?? null;
    },
    async findLocationLabel(locationId) {
      const [row] = await tx
        .select({ label: locationLabelSql })
        .from(locations)
        .leftJoin(units, eq(locations.unitId, units.id))
        .leftJoin(locationAreas, eq(locations.areaId, locationAreas.id))
        .where(eq(locations.id, locationId))
        .limit(1);
      return row?.label ?? null;
    },
    async findCategory(categoryId) {
      const [row] = await tx.select().from(assetCategories).where(eq(assetCategories.id, categoryId)).limit(1);
      return row ?? null;
    },
    async assetNumberTaken(assetNumber, exceptAssetId) {
      const sameNumber = eq(assets.assetNumber, assetNumber);
      const [row] = await tx
        .select({ id: assets.id })
        .from(assets)
        .where(exceptAssetId ? and(sameNumber, ne(assets.id, exceptAssetId)) : sameNumber)
        .limit(1);
      return Boolean(row);
    },
    async insertAsset(values) {
      const [row] = await tx.insert(assets).values(values).returning();
      return row;
    },
    async updateAsset(assetId, patch) {
      await tx
        .update(assets)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(assets.id, assetId));
    },
    async insertEvent(values) {
      const [row] = await tx
        .insert(assetEvents)
        .values({
          assetId: values.assetId,
          type: values.type,
          data: values.data,
          laborCents: values.laborCents,
          actorEmail: values.actor.email,
          actorName: values.actor.name,
          reversesEventId: values.reversesEventId ?? null,
        })
        .returning();
      return row;
    },
    async markReversed(eventId, byEventId) {
      await tx.update(assetEvents).set({ reversedByEventId: byEventId }).where(eq(assetEvents.id, eventId));
    },
    async assignLabel(code, target) {
      await tx.update(labels).set({ targetType: target.type, targetId: target.id, assignedAt: new Date() }).where(eq(labels.code, code));
    },
    async releaseLabel(code) {
      await tx.update(labels).set({ targetType: null, targetId: null, assignedAt: null }).where(eq(labels.code, code));
    },
    async lockRecord(kind, id) {
      if (kind === "category") {
        const [row] = await tx.select({ id: assetCategories.id, sectorId: assetCategories.sectorId }).from(assetCategories).where(eq(assetCategories.id, id)).limit(1).for("update");
        return row ?? null;
      }
      const table = kind === "unit" ? units : kind === "area" ? locationAreas : kind === "location" ? locations : suppliers;
      const [row] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id)).limit(1).for("update");
      return row ? { id: row.id, sectorId: null } : null;
    },
    async recordUsage(kind, id) {
      const any = async (query: Promise<unknown[]>) => (await query).length > 0;
      // O histórico guarda ids de local e de fornecedor dentro do registro (o estorno precisa deles).
      const inHistory = () => any(tx.select({ id: assetEvents.id }).from(assetEvents).where(sql`${assetEvents.data}::text like ${`%"${id}"%`}`).limit(1));
      const used: string[] = [];
      if (kind === "category") {
        if (await any(tx.select({ id: assets.id }).from(assets).where(eq(assets.categoryId, id)).limit(1))) used.push("equipamentos");
        if (await any(tx.select({ id: labelBatches.id }).from(labelBatches).where(eq(labelBatches.categoryId, id)).limit(1))) used.push("lotes de etiquetas");
      } else if (kind === "unit") {
        if (await any(tx.select({ id: locationAreas.id }).from(locationAreas).where(eq(locationAreas.unitId, id)).limit(1))) used.push("blocos");
        if (await any(tx.select({ id: locations.id }).from(locations).where(eq(locations.unitId, id)).limit(1))) used.push("locais");
      } else if (kind === "area") {
        if (await any(tx.select({ id: locations.id }).from(locations).where(eq(locations.areaId, id)).limit(1))) used.push("locais");
      } else if (kind === "location") {
        if (await any(tx.select({ id: assets.id }).from(assets).where(eq(assets.locationId, id)).limit(1))) used.push("equipamentos");
        if (await any(tx.select({ id: stockItems.id }).from(stockItems).where(eq(stockItems.locationId, id)).limit(1))) used.push("itens de estoque");
        if (await any(tx.select({ id: inventories.id }).from(inventories).where(eq(inventories.locationId, id)).limit(1))) used.push("conferências");
        if (await any(tx.select({ id: locationMerges.id }).from(locationMerges).where(or(eq(locationMerges.fromLocationId, id), eq(locationMerges.toLocationId, id))).limit(1))) used.push("mesclas");
        if (await any(tx.select({ id: locations.id }).from(locations).where(eq(locations.mergedIntoId, id)).limit(1))) used.push("mesclas");
        if (await inHistory()) used.push("histórico de equipamentos");
      } else {
        if (await any(tx.select({ id: assets.id }).from(assets).where(or(eq(assets.purchaseSupplierId, id), eq(assets.maintenanceSupplierId, id))).limit(1))) used.push("equipamentos");
        if (await inHistory()) used.push("histórico de equipamentos");
      }
      return used.length > 0 ? [...new Set(used)].join(", ") : null;
    },
    async deleteRecord(kind, id) {
      const table = kind === "category" ? assetCategories : kind === "unit" ? units : kind === "area" ? locationAreas : kind === "location" ? locations : suppliers;
      await tx.delete(table).where(eq(table.id, id));
    },
    async lockBatch(batchId) {
      const [row] = await tx.select({ id: labelBatches.id, sectorId: labelBatches.sectorId }).from(labelBatches).where(eq(labelBatches.id, batchId)).limit(1).for("update");
      return row ?? null;
    },
    async deletableLabels(batchId) {
      // A etiqueta solta de um equipamento (troca na edição) fica citada no histórico: essa não se apaga.
      const rows = await tx
        .select({ code: labels.code })
        .from(labels)
        .where(
          and(
            eq(labels.batchId, batchId),
            isNull(labels.targetType),
            sql`not exists (select 1 from ${assets} where ${assets.labelCode} = ${labels.code})`,
            sql`not exists (select 1 from ${assetEvents} where ${assetEvents.data}::text like '%"' || ${labels.code} || '"%')`,
          ),
        )
        .orderBy(asc(labels.code))
        .for("update");
      return rows.map((row) => row.code);
    },
    async deleteLabels(batchId, codes) {
      if (codes.length > 0) await tx.delete(labels).where(and(eq(labels.batchId, batchId), inArray(labels.code, codes)));
      const [left] = await tx.select({ code: labels.code }).from(labels).where(eq(labels.batchId, batchId)).limit(1);
      if (left) return false;
      await tx.delete(labelBatches).where(eq(labelBatches.id, batchId));
      return true;
    },
    async purgeAsset(assetId) {
      await tx.delete(assetTickets).where(eq(assetTickets.assetId, assetId));
      await tx.delete(inventoryItems).where(eq(inventoryItems.assetId, assetId));
      await tx.delete(assetLinks).where(or(eq(assetLinks.assetId, assetId), eq(assetLinks.relatedAssetId, assetId)));
      await tx.delete(responsibilityAcceptances).where(eq(responsibilityAcceptances.assetId, assetId));
      await tx.delete(assetEvents).where(eq(assetEvents.assetId, assetId));
      await tx.delete(assets).where(eq(assets.id, assetId));
    },
    async lockCategory(categoryId) {
      const [row] = await tx.select().from(assetCategories).where(eq(assetCategories.id, categoryId)).limit(1).for("update");
      return row ?? null;
    },
    async labelCodesWithPrefix(prefix) {
      const rows = await tx.select({ code: labels.code }).from(labels).where(sql`left(${labels.code}, ${prefix.length}) = ${prefix}`);
      return rows.map((row) => row.code);
    },
    async insertLabelBatch(sectorId, categoryId, actor, codes) {
      const [batch] = await tx.insert(labelBatches).values({ sectorId, categoryId, quantity: codes.length, createdByEmail: actor.email, createdByName: actor.name }).returning({ id: labelBatches.id });
      await tx.insert(labels).values(codes.map((code) => ({ code, batchId: batch.id })));
      return batch.id;
    },
    async lockStockItem(itemId) {
      const [row] = await tx.select().from(stockItems).where(eq(stockItems.id, itemId)).limit(1).for("update");
      return row ?? null;
    },
    async stockNameTaken(sectorId, name, exceptItemId) {
      const same = and(eq(stockItems.sectorId, sectorId), sql`lower(${stockItems.name}) = ${name.toLowerCase()}`);
      const [row] = await tx
        .select({ id: stockItems.id })
        .from(stockItems)
        .where(exceptItemId ? and(same, ne(stockItems.id, exceptItemId)) : same)
        .limit(1);
      return Boolean(row);
    },
    async insertStockItem(sectorId, fields) {
      const [row] = await tx
        .insert(stockItems)
        .values({ sectorId, ...fields })
        .returning();
      return row;
    },
    async updateStockItem(itemId, patch) {
      await tx
        .update(stockItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(stockItems.id, itemId));
    },
    async insertStockMovement(values) {
      const [row] = await tx
        .insert(stockMovements)
        .values({
          itemId: values.itemId,
          type: values.type,
          delta: values.delta,
          balanceAfter: values.balanceAfter,
          unitCostCents: values.unitCostCents,
          counterpart: values.counterpart,
          note: values.note,
          actorEmail: values.actor.email,
          actorName: values.actor.name,
          reversesMovementId: values.reversesMovementId ?? null,
        })
        .returning();
      return row;
    },
    async findStockMovement(movementId) {
      const [row] = await tx.select().from(stockMovements).where(eq(stockMovements.id, movementId)).limit(1);
      return row ?? null;
    },
    async markMovementReversed(movementId, byMovementId) {
      await tx.update(stockMovements).set({ reversedByMovementId: byMovementId }).where(eq(stockMovements.id, movementId));
    },
    async legacyTagTaken(legacyTag, exceptAssetId) {
      const same = eq(assets.legacyTag, legacyTag);
      const [row] = await tx
        .select({ id: assets.id })
        .from(assets)
        .where(exceptAssetId ? and(same, ne(assets.id, exceptAssetId)) : same)
        .limit(1);
      return Boolean(row);
    },
    async findUnit(unitId) {
      const [row] = await tx.select().from(units).where(eq(units.id, unitId)).limit(1);
      return row ?? null;
    },
    async insertUnit(values) {
      const [row] = await tx.insert(units).values(values).returning();
      return row;
    },
    async updateUnit(unitId, values) {
      await tx.update(units).set(values).where(eq(units.id, unitId));
    },
    async findArea(areaId) {
      const [row] = await tx.select().from(locationAreas).where(eq(locationAreas.id, areaId)).limit(1);
      return row ?? null;
    },
    async insertArea(values) {
      const [row] = await tx.insert(locationAreas).values(values).returning();
      return row;
    },
    async updateArea(areaId, values) {
      await tx.update(locationAreas).set(values).where(eq(locationAreas.id, areaId));
    },
    async activeLocationWithKey(scope, nameKey, exceptId) {
      const same = and(eq(locations.scope, scope), eq(locations.nameKey, nameKey), eq(locations.active, true));
      const [row] = await tx
        .select()
        .from(locations)
        .where(exceptId ? and(same, ne(locations.id, exceptId)) : same)
        .limit(1);
      return row ?? null;
    },
    async activeAreaWithKey(scope, nameKey, exceptId) {
      const same = and(eq(locationAreas.scope, scope), eq(locationAreas.nameKey, nameKey), eq(locationAreas.active, true));
      const [row] = await tx
        .select()
        .from(locationAreas)
        .where(exceptId ? and(same, ne(locationAreas.id, exceptId)) : same)
        .limit(1);
      return row ?? null;
    },
    async activeUnitWithKey(nameKey, exceptId) {
      const same = and(eq(units.nameKey, nameKey), eq(units.active, true));
      const [row] = await tx
        .select()
        .from(units)
        .where(exceptId ? and(same, ne(units.id, exceptId)) : same)
        .limit(1);
      return row ?? null;
    },
    async insertLocation(values) {
      const [row] = await tx.insert(locations).values(values).returning();
      return row;
    },
    async updateLocation(locationId, values) {
      await tx.update(locations).set(values).where(eq(locations.id, locationId));
    },
    async lockLocation(locationId) {
      const [row] = await tx.select().from(locations).where(eq(locations.id, locationId)).limit(1).for("update");
      return row ?? null;
    },
    async moveAllAssets(fromLocationId, toLocationId) {
      const rows = await tx
        .update(assets)
        .set({ locationId: toLocationId, updatedAt: new Date() })
        .where(eq(assets.locationId, fromLocationId))
        .returning({ id: assets.id });
      return rows.map((row) => row.id).sort();
    },
    async moveAssetBack(assetId, fromLocationId, toLocationId) {
      const rows = await tx
        .update(assets)
        .set({ locationId: fromLocationId, updatedAt: new Date() })
        .where(and(eq(assets.id, assetId), eq(assets.locationId, toLocationId)))
        .returning({ id: assets.id });
      return rows.length > 0;
    },
    async moveStockItems(fromLocationId, toLocationId, onlyIds) {
      if (onlyIds && onlyIds.length === 0) return [];
      const at = eq(stockItems.locationId, fromLocationId);
      const rows = await tx
        .update(stockItems)
        .set({ locationId: toLocationId, updatedAt: new Date() })
        .where(onlyIds ? and(at, inArray(stockItems.id, onlyIds)) : at)
        .returning({ id: stockItems.id });
      return rows.map((row) => row.id).sort();
    },
    async insertMerge(values) {
      const [row] = await tx
        .insert(locationMerges)
        .values({
          fromLocationId: values.fromLocationId,
          toLocationId: values.toLocationId,
          fromLabel: values.fromLabel,
          toLabel: values.toLabel,
          assetCount: values.assetCount,
          stockItemIds: values.stockItemIds,
          actorEmail: values.actor.email,
          actorName: values.actor.name,
          reversesMergeId: values.reversesMergeId ?? null,
        })
        .returning();
      return row;
    },
    async lockMerge(mergeId) {
      const [row] = await tx.select().from(locationMerges).where(eq(locationMerges.id, mergeId)).limit(1).for("update");
      return row ?? null;
    },
    async markMergeReversed(mergeId, byMergeId) {
      await tx.update(locationMerges).set({ reversedByMergeId: byMergeId }).where(eq(locationMerges.id, mergeId));
    },
    async listMergeEvents(mergeId) {
      return tx
        .select()
        .from(assetEvents)
        .where(and(eq(assetEvents.type, "moved"), sql`${assetEvents.data}->>'mergeId' = ${mergeId}`, isNull(assetEvents.reversedByEventId)))
        .orderBy(asc(assetEvents.assetId));
    },
    async findTeam(teamId) {
      const [row] = await tx.select().from(teams).where(eq(teams.id, teamId)).limit(1);
      return row ?? null;
    },
    async insertTeam(values) {
      const [row] = await tx.insert(teams).values(values).returning();
      return row;
    },
    async updateTeam(teamId, values) {
      await tx.update(teams).set(values).where(eq(teams.id, teamId));
    },
    async activeTeamWithKey(nameKey, exceptId) {
      const [row] = await tx
        .select()
        .from(teams)
        .where(and(eq(teams.nameKey, nameKey), eq(teams.active, true), exceptId ? ne(teams.id, exceptId) : undefined))
        .limit(1);
      return row ?? null;
    },
    async findSupplier(supplierId) {
      const [row] = await tx.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
      return row ?? null;
    },
    async insertSupplier(values) {
      const [row] = await tx.insert(suppliers).values(values).returning();
      return row;
    },
    async updateSupplier(supplierId, values) {
      await tx.update(suppliers).set(values).where(eq(suppliers.id, supplierId));
    },
    async activeSupplierWithKey(nameKey, exceptId) {
      const [row] = await tx
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.nameKey, nameKey), eq(suppliers.active, true), exceptId ? ne(suppliers.id, exceptId) : undefined))
        .limit(1);
      return row ?? null;
    },
    async activeLinksOf(assetId) {
      return tx
        .select()
        .from(assetLinks)
        .where(and(isNull(assetLinks.removedAt), or(eq(assetLinks.assetId, assetId), eq(assetLinks.relatedAssetId, assetId))));
    },
    async findAssetLink(linkId) {
      const [row] = await tx.select().from(assetLinks).where(eq(assetLinks.id, linkId)).limit(1).for("update");
      return row ?? null;
    },
    async insertAssetLink(values) {
      const [row] = await tx
        .insert(assetLinks)
        .values({ assetId: values.assetId, relatedAssetId: values.relatedAssetId, kind: values.kind, note: values.note, createdByEmail: values.actor.email, createdByName: values.actor.name })
        .returning();
      return row;
    },
    async removeAssetLink(linkId, values) {
      await tx.update(assetLinks).set(values).where(eq(assetLinks.id, linkId));
    },
    async lockInventory(inventoryId) {
      const [row] = await tx.select().from(inventories).where(eq(inventories.id, inventoryId)).limit(1).for("update");
      return row ?? null;
    },
    async openInventoryAt(sectorId, locationId) {
      const [row] = await tx
        .select()
        .from(inventories)
        .where(and(eq(inventories.sectorId, sectorId), eq(inventories.locationId, locationId), isNull(inventories.closedAt)))
        .limit(1);
      return row ?? null;
    },
    async listAssetsAt(sectorId, locationId) {
      return tx
        .select()
        .from(assets)
        .where(and(eq(assets.sectorId, sectorId), eq(assets.locationId, locationId)));
    },
    async insertInventory(values) {
      const [row] = await tx
        .insert(inventories)
        .values({ sectorId: values.sectorId, locationId: values.locationId, locationName: values.locationName, startedByEmail: values.actor.email, startedByName: values.actor.name, startedAt: values.startedAt })
        .returning();
      return row;
    },
    async insertInventoryItems(rows) {
      if (rows.length > 0) await tx.insert(inventoryItems).values(rows);
    },
    async findInventoryItem(inventoryId, assetId) {
      const [row] = await tx
        .select()
        .from(inventoryItems)
        .where(and(eq(inventoryItems.inventoryId, inventoryId), eq(inventoryItems.assetId, assetId)))
        .limit(1);
      return row ?? null;
    },
    async markInventoryItem(inventoryId, assetId, values) {
      await tx
        .update(inventoryItems)
        .set(values)
        .where(and(eq(inventoryItems.inventoryId, inventoryId), eq(inventoryItems.assetId, assetId)));
    },
    async closeInventory(inventoryId, values) {
      await tx.update(inventories).set(values).where(eq(inventories.id, inventoryId));
    },
    async insertAssetTicket(values) {
      await tx
        .insert(assetTickets)
        .values({ assetId: values.assetId, ticketId: values.ticketId, ticketNumber: values.ticketNumber, ticketTitle: values.ticketTitle, openedByEmail: values.opener.email, openedByName: values.opener.name })
        .onConflictDoNothing();
    },
    async insertAcceptance(values) {
      await tx.insert(responsibilityAcceptances).values({ assetId: values.assetId, email: values.person.email, name: values.person.name, termText: values.termText, acceptedAt: values.acceptedAt });
    },
  };
}

class Rollback extends Error {
  constructor(readonly result: { success: false; error: { code: string; message: string } }) {
    super(result.error.message);
  }
}

/** Violação de índice único do Postgres (23505), direto ou embrulhada pelo driver. */
function isUniqueViolation(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current && depth < 4; depth += 1) {
    if (typeof current !== "object") return false;
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Roda `work` numa transação. Se ele devolver falha, desfaz tudo e devolve a falha. Os índices únicos (patrimônio,
 * etiqueta, nome do item no setor, um estorno por registro) são a última barreira contra dois envios simultâneos: viram uma falha legível.
 */
export async function inTransaction<T>(work: (unit: Unit) => Promise<OperationResult<T>>): Promise<OperationResult<T>> {
  try {
    return await db.transaction(async (tx) => {
      const result = await work(unitFor(tx));
      if (!result.success) throw new Rollback(result);
      return result;
    });
  } catch (error) {
    if (error instanceof Rollback) return error.result;
    if (isUniqueViolation(error)) return failure("CONFLICT", "Outra pessoa gravou a mesma coisa agora há pouco. Atualize a página e confira.");
    throw error;
  }
}
