import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db, type OperationResult } from "@venore/plugin-sdk";
import { assetCategories, assetEvents, assets, labelBatches, labels, locations, stockItems, stockMovements } from "../../database/schema";
import type { AssetEventData, AssetEventType, AssetFields, AssetPatch, AssetStatus, Person, StockItemFields, StockPlan } from "../../contracts/types";
import { failure } from "../results";
import type { AssetRow, EventRow } from "./asset-store";
import type { CategoryRow, LocationRow } from "./catalog-store";
import type { SectorLabel } from "./label-store";
import type { StockItemRow, StockMovementRow } from "./stock-store";

// Toda escrita de equipamento e de etiqueta acontece aqui, dentro de UMA transação. O service recebe uma `Unit` (as
// operações de banco, sem regra) e decide; se devolver falha, nada é gravado. Assim uma mudança nunca fica pela metade
// e duas pessoas mexendo no mesmo equipamento ao mesmo tempo não se atropelam: `lockAsset` trava a linha até o fim.
//
// Ordem das travas, sempre a mesma para não haver impasse: primeiro o equipamento, depois a etiqueta. O item de estoque
// é travado sozinho (nenhum caso de uso mexe em estoque e equipamento na mesma transação).

export type NewAssetValues = AssetFields & { sectorId: string; locationId: string; status: AssetStatus; labelCode: string | null };
export type NewStockMovementValues = StockPlan & { itemId: string; actor: Person; reversesMovementId?: string };
export type NewEventValues = { assetId: string; type: AssetEventType; data: AssetEventData; laborCents: number | null; actor: Person; reversesEventId?: string };

export type Unit = {
  /** Lê o equipamento e trava a linha até o fim da transação. */
  lockAsset(assetId: string): Promise<AssetRow | null>;
  /** Lê a etiqueta e trava a linha até o fim da transação. */
  lockLabel(code: string): Promise<SectorLabel | null>;
  findEvent(eventId: string): Promise<EventRow | null>;
  findLocation(locationId: string): Promise<LocationRow | null>;
  findCategory(categoryId: string): Promise<CategoryRow | null>;
  assetNumberTaken(assetNumber: string, exceptAssetId: string | null): Promise<boolean>;
  insertAsset(values: NewAssetValues): Promise<AssetRow>;
  updateAsset(assetId: string, patch: AssetPatch): Promise<void>;
  insertEvent(values: NewEventValues): Promise<EventRow>;
  markReversed(eventId: string, byEventId: string): Promise<void>;
  assignLabel(code: string, target: { type: "asset"; id: string }): Promise<void>;
  /** Dos códigos dados, os que já existem. */
  takenLabelCodes(codes: string[]): Promise<string[]>;
  /** Cria o lote do setor com as etiquetas e devolve o número dele. */
  insertLabelBatch(sectorId: string, actor: Person, codes: string[]): Promise<number>;
  /** Lê o item de estoque e trava a linha até o fim da transação. */
  lockStockItem(itemId: string): Promise<StockItemRow | null>;
  stockNameTaken(sectorId: string, name: string, exceptItemId: string | null): Promise<boolean>;
  insertStockItem(sectorId: string, fields: StockItemFields): Promise<StockItemRow>;
  updateStockItem(itemId: string, patch: Partial<StockItemFields> & { quantity?: number; lastUnitCostCents?: number | null; active?: boolean }): Promise<void>;
  insertStockMovement(values: NewStockMovementValues): Promise<StockMovementRow>;
  findStockMovement(movementId: string): Promise<StockMovementRow | null>;
  markMovementReversed(movementId: string, byMovementId: string): Promise<void>;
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
      const [batch] = await tx.select({ sectorId: labelBatches.sectorId }).from(labelBatches).where(eq(labelBatches.id, row.batchId)).limit(1);
      return batch ? { ...row, sectorId: batch.sectorId } : null;
    },
    async findEvent(eventId) {
      const [row] = await tx.select().from(assetEvents).where(eq(assetEvents.id, eventId)).limit(1);
      return row ?? null;
    },
    async findLocation(locationId) {
      const [row] = await tx.select().from(locations).where(eq(locations.id, locationId)).limit(1);
      return row ?? null;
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
    async takenLabelCodes(codes) {
      if (codes.length === 0) return [];
      const rows = await tx.select({ code: labels.code }).from(labels).where(inArray(labels.code, codes));
      return rows.map((row) => row.code);
    },
    async insertLabelBatch(sectorId, actor, codes) {
      const [batch] = await tx.insert(labelBatches).values({ sectorId, quantity: codes.length, createdByEmail: actor.email, createdByName: actor.name }).returning({ id: labelBatches.id });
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
