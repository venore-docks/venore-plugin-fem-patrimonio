import type { OperationResult } from "@venore/plugin-sdk";
import type { AgentGrant, CustomFieldDef, MemberRole, Person, SectorFeature } from "../../contracts/types";
import { normalizeFeatures } from "../../shared/features";
import { sectorAccessFor, type Access, type SectorAccess } from "../../shared/sector-access";
import type { AssetRecord, AssetRow, EventRow, SectorEvent } from "../../shared/stores/asset-store";
import { placeKey, placeLabel } from "../../shared/rules/places";
import type { CategoryRow } from "../../shared/stores/catalog-store";
import type { InventoryItemRow, InventoryRow } from "../../shared/stores/inventory-store";
import type { AssetLinkRow } from "../../shared/stores/link-store";
import type { SupplierRow } from "../../shared/stores/supplier-store";
import type { AssetTicketRow } from "../../shared/stores/ticket-store";
import type { LabelRow, SectorLabel } from "../../shared/stores/label-store";
import type { AreaRow, LocationPlace, LocationRow, MergeRow, UnitRow } from "../../shared/stores/place-store";
import type { MemberRow, MemberValues, SectorRow } from "../../shared/stores/sector-store";
import type { SectorMovement, StockItemRecord, StockItemRow, StockMovementRow } from "../../shared/stores/stock-store";
import type { AcceptanceRow, TeamMemberRow, TeamRow } from "../../shared/stores/team-store";
import type { Unit } from "../../shared/stores/unit-of-work";

// Banco de mentira, em memória, para testar os casos de uso sem Postgres. Faz o que a transação de verdade faz no
// que importa para as regras: se o trabalho devolve falha, tudo volta ao que era. Não testa concorrência (isso é do
// banco: SELECT ... FOR UPDATE e os índices únicos).

/** Recursos de um setor de equipamentos completo (como a TI) e de um almoxarifado. */
export const TECH_FEATURES: SectorFeature[] = ["assets", "maintenance", "loans", "lamp_hours", "labels", "costs"];
export const STOCK_FEATURES: SectorFeature[] = ["stock", "costs"];

export const TECHNICIAN: Person = { email: "tecnico@escola.test", name: "Técnico" };

type State = {
  sectors: SectorRow[];
  members: MemberRow[];
  assets: AssetRow[];
  events: EventRow[];
  labels: LabelRow[];
  batches: { id: number; sectorId: string; categoryId: string | null }[];
  locations: LocationRow[];
  units: UnitRow[];
  areas: AreaRow[];
  merges: MergeRow[];
  locationAdmins: { email: string; name: string; addedByName: string; createdAt: Date }[];
  categories: CategoryRow[];
  stockItems: StockItemRow[];
  movements: StockMovementRow[];
  teams: TeamRow[];
  teamMembers: TeamMemberRow[];
  acceptances: AcceptanceRow[];
  suppliers: SupplierRow[];
  links: AssetLinkRow[];
  inventories: InventoryRow[];
  inventoryItems: InventoryItemRow[];
  assetTickets: AssetTicketRow[];
  sequence: number;
};

export function createWorld() {
  let state: State = {
    sectors: [],
    members: [],
    assets: [],
    events: [],
    labels: [],
    batches: [],
    locations: [],
    units: [],
    areas: [],
    merges: [],
    locationAdmins: [],
    categories: [],
    stockItems: [],
    movements: [],
    teams: [],
    teamMembers: [],
    acceptances: [],
    suppliers: [],
    links: [],
    inventories: [],
    inventoryItems: [],
    assetTickets: [],
    sequence: 0,
  };
  let clock = Date.parse("2026-12-01T12:00:00Z");
  const tick = () => new Date((clock += 60_000));
  const nextId = (prefix: string) => `${prefix}-${(state.sequence += 1)}`;
  const sectorOfLabel = (label: LabelRow): SectorLabel => {
    const batch = state.batches.find((item) => item.id === label.batchId);
    const category = state.categories.find((item) => item.id === batch?.categoryId);
    return { ...label, sectorId: batch?.sectorId ?? "?", categoryId: batch?.categoryId ?? null, categoryName: category?.name ?? null };
  };
  const place = (location: LocationRow): LocationPlace => {
    const unitName = state.units.find((item) => item.id === location.unitId)?.name ?? null;
    const areaName = state.areas.find((item) => item.id === location.areaId)?.name ?? null;
    return { ...location, unitName, areaName, label: placeLabel({ unitName, areaName, name: location.name }) };
  };
  const labelOf = (locationId: string | null) => {
    const location = state.locations.find((item) => item.id === locationId);
    return location ? place(location).label : null;
  };
  const newBatch = (sectorId: string, categoryId: string | null = null) => {
    const id = Math.max(0, ...state.batches.map((batch) => batch.id)) + 1;
    state.batches.push({ id, sectorId, categoryId });
    return id;
  };

  const unit: Unit = {
    async lockAsset(assetId) {
      return state.assets.find((asset) => asset.id === assetId) ?? null;
    },
    async lockLabel(code) {
      const label = state.labels.find((item) => item.code === code);
      return label ? sectorOfLabel(label) : null;
    },
    async findEvent(eventId) {
      return state.events.find((event) => event.id === eventId) ?? null;
    },
    async findLocation(locationId) {
      return state.locations.find((location) => location.id === locationId) ?? null;
    },
    async findLocationLabel(locationId) {
      return labelOf(locationId);
    },
    async legacyTagTaken(legacyTag, exceptAssetId) {
      return state.assets.some((asset) => asset.legacyTag === legacyTag && asset.id !== exceptAssetId);
    },
    async findUnit(unitId) {
      return state.units.find((item) => item.id === unitId) ?? null;
    },
    async insertUnit(values) {
      const row: UnitRow = { id: nextId("unit"), ...values, active: true, createdAt: tick() };
      state.units.push(row);
      return row;
    },
    async updateUnit(unitId, values) {
      state.units = state.units.map((item) => (item.id === unitId ? { ...item, ...values } : item));
    },
    async findArea(areaId) {
      return state.areas.find((item) => item.id === areaId) ?? null;
    },
    async insertArea(values) {
      const row: AreaRow = { id: nextId("area"), ...values, active: true, createdAt: tick() };
      state.areas.push(row);
      return row;
    },
    async updateArea(areaId, values) {
      state.areas = state.areas.map((item) => (item.id === areaId ? { ...item, ...values } : item));
    },
    async activeLocationWithKey(scope, nameKey, exceptId) {
      return state.locations.find((item) => item.active && item.scope === scope && item.nameKey === nameKey && item.id !== exceptId) ?? null;
    },
    async activeAreaWithKey(scope, nameKey, exceptId) {
      return state.areas.find((item) => item.active && item.scope === scope && item.nameKey === nameKey && item.id !== exceptId) ?? null;
    },
    async activeUnitWithKey(nameKey, exceptId) {
      return state.units.find((item) => item.active && item.nameKey === nameKey && item.id !== exceptId) ?? null;
    },
    async insertLocation(values) {
      const row: LocationRow = { id: nextId("location"), ...values, mergedIntoId: null, active: true, createdAt: tick() };
      state.locations.push(row);
      return row;
    },
    async updateLocation(locationId, values) {
      state.locations = state.locations.map((item) => (item.id === locationId ? { ...item, ...values } : item));
    },
    async lockLocation(locationId) {
      return state.locations.find((item) => item.id === locationId) ?? null;
    },
    async moveAllAssets(fromLocationId, toLocationId) {
      const moved = state.assets.filter((asset) => asset.locationId === fromLocationId).map((asset) => asset.id);
      state.assets = state.assets.map((asset) => (asset.locationId === fromLocationId ? { ...asset, locationId: toLocationId, updatedAt: tick() } : asset));
      return moved.sort();
    },
    async moveAssetBack(assetId, fromLocationId, toLocationId) {
      const asset = state.assets.find((item) => item.id === assetId);
      if (!asset || asset.locationId !== toLocationId) return false;
      state.assets = state.assets.map((item) => (item.id === assetId ? { ...item, locationId: fromLocationId, updatedAt: tick() } : item));
      return true;
    },
    async moveStockItems(fromLocationId, toLocationId, onlyIds) {
      const moved = state.stockItems.filter((item) => item.locationId === fromLocationId && (!onlyIds || onlyIds.includes(item.id))).map((item) => item.id);
      state.stockItems = state.stockItems.map((item) => (moved.includes(item.id) ? { ...item, locationId: toLocationId, updatedAt: tick() } : item));
      return moved.sort();
    },
    async insertMerge(values) {
      const row: MergeRow = {
        id: nextId("merge"),
        seq: state.merges.length + 1,
        fromLocationId: values.fromLocationId,
        toLocationId: values.toLocationId,
        fromLabel: values.fromLabel,
        toLabel: values.toLabel,
        assetCount: values.assetCount,
        stockItemIds: values.stockItemIds,
        actorEmail: values.actor.email,
        actorName: values.actor.name,
        occurredAt: tick(),
        reversesMergeId: values.reversesMergeId ?? null,
        reversedByMergeId: null,
      };
      state.merges.push(row);
      return row;
    },
    async lockMerge(mergeId) {
      return state.merges.find((item) => item.id === mergeId) ?? null;
    },
    async markMergeReversed(mergeId, byMergeId) {
      state.merges = state.merges.map((item) => (item.id === mergeId ? { ...item, reversedByMergeId: byMergeId } : item));
    },
    async listMergeEvents(mergeId) {
      return state.events.filter((event) => event.type === "moved" && !event.reversedByEventId && (event.data as { mergeId?: string }).mergeId === mergeId).sort((a, b) => a.seq - b.seq);
    },
    async findCategory(categoryId) {
      return state.categories.find((category) => category.id === categoryId) ?? null;
    },
    async findTeam(teamId) {
      return state.teams.find((team) => team.id === teamId) ?? null;
    },
    async insertTeam(values) {
      const row: TeamRow = { id: nextId("team"), ...values, active: true, createdAt: tick() };
      state.teams.push(row);
      return row;
    },
    async updateTeam(teamId, values) {
      state.teams = state.teams.map((team) => (team.id === teamId ? { ...team, ...values } : team));
    },
    async activeTeamWithKey(nameKey, exceptId) {
      return state.teams.find((team) => team.active && team.nameKey === nameKey && team.id !== exceptId) ?? null;
    },
    async findSupplier(supplierId) {
      return state.suppliers.find((supplier) => supplier.id === supplierId) ?? null;
    },
    async insertSupplier(values) {
      const row: SupplierRow = { id: nextId("supplier"), ...values, active: true, createdAt: tick() };
      state.suppliers.push(row);
      return row;
    },
    async updateSupplier(supplierId, values) {
      state.suppliers = state.suppliers.map((supplier) => (supplier.id === supplierId ? { ...supplier, ...values } : supplier));
    },
    async activeSupplierWithKey(nameKey, exceptId) {
      return state.suppliers.find((supplier) => supplier.active && supplier.nameKey === nameKey && supplier.id !== exceptId) ?? null;
    },
    async activeLinksOf(assetId) {
      return state.links.filter((link) => !link.removedAt && (link.assetId === assetId || link.relatedAssetId === assetId));
    },
    async findAssetLink(linkId) {
      return state.links.find((link) => link.id === linkId) ?? null;
    },
    async insertAssetLink(values) {
      const row: AssetLinkRow = {
        id: nextId("link"),
        assetId: values.assetId,
        relatedAssetId: values.relatedAssetId,
        kind: values.kind,
        note: values.note,
        createdByEmail: values.actor.email,
        createdByName: values.actor.name,
        createdAt: tick(),
        removedAt: null,
        removedByName: null,
      };
      state.links.push(row);
      return row;
    },
    async removeAssetLink(linkId, values) {
      state.links = state.links.map((link) => (link.id === linkId ? { ...link, ...values } : link));
    },
    async lockInventory(inventoryId) {
      return state.inventories.find((inventory) => inventory.id === inventoryId) ?? null;
    },
    async openInventoryAt(sectorId, locationId) {
      return state.inventories.find((inventory) => inventory.sectorId === sectorId && inventory.locationId === locationId && !inventory.closedAt) ?? null;
    },
    async listAssetsAt(sectorId, locationId) {
      return state.assets.filter((asset) => asset.sectorId === sectorId && asset.locationId === locationId);
    },
    async insertInventory(values) {
      const row: InventoryRow = {
        id: nextId("inventory"),
        sectorId: values.sectorId,
        locationId: values.locationId,
        locationName: values.locationName,
        startedByEmail: values.actor.email,
        startedByName: values.actor.name,
        startedAt: values.startedAt,
        closedAt: null,
        closedByName: null,
      };
      state.inventories.push(row);
      return row;
    },
    async insertInventoryItems(rows) {
      for (const row of rows) state.inventoryItems.push({ fromLocationName: null, foundAt: null, foundByName: null, ...row });
    },
    async findInventoryItem(inventoryId, assetId) {
      return state.inventoryItems.find((item) => item.inventoryId === inventoryId && item.assetId === assetId) ?? null;
    },
    async markInventoryItem(inventoryId, assetId, values) {
      state.inventoryItems = state.inventoryItems.map((item) => (item.inventoryId === inventoryId && item.assetId === assetId ? { ...item, ...values } : item));
    },
    async closeInventory(inventoryId, values) {
      state.inventories = state.inventories.map((inventory) => (inventory.id === inventoryId ? { ...inventory, ...values } : inventory));
    },
    async insertAssetTicket(values) {
      if (state.assetTickets.some((row) => row.assetId === values.assetId && row.ticketId === values.ticketId)) return;
      state.assetTickets.push({
        id: nextId("asset-ticket"),
        assetId: values.assetId,
        ticketId: values.ticketId,
        ticketNumber: values.ticketNumber,
        ticketTitle: values.ticketTitle,
        openedByEmail: values.opener.email,
        openedByName: values.opener.name,
        createdAt: tick(),
      });
    },
    async insertAcceptance(values) {
      state.acceptances.push({ id: nextId("acceptance"), assetId: values.assetId, email: values.person.email, name: values.person.name, termText: values.termText, acceptedAt: values.acceptedAt });
    },
    async assetNumberTaken(assetNumber, exceptAssetId) {
      return state.assets.some((asset) => asset.assetNumber === assetNumber && asset.id !== exceptAssetId);
    },
    async insertAsset(values) {
      const now = tick();
      const row: AssetRow = {
        id: nextId("asset"),
        legacyTag: null,
        responsibleSince: null,
        maintenanceDueOn: null,
        maintenanceSupplierId: null,
        maintenanceNote: "",
        ...values,
        loanedTo: null,
        loanDueOn: null,
        createdAt: now,
        updatedAt: now,
      };
      state.assets.push(row);
      return row;
    },
    async updateAsset(assetId, patch) {
      state.assets = state.assets.map((asset) => (asset.id === assetId ? { ...asset, ...patch, updatedAt: tick() } : asset));
    },
    async insertEvent(values) {
      const row: EventRow = {
        id: nextId("event"),
        seq: state.events.length + 1,
        assetId: values.assetId,
        type: values.type,
        data: values.data,
        laborCents: values.laborCents,
        actorEmail: values.actor.email,
        actorName: values.actor.name,
        occurredAt: tick(),
        reversesEventId: values.reversesEventId ?? null,
        reversedByEventId: null,
      };
      state.events.push(row);
      return row;
    },
    async markReversed(eventId, byEventId) {
      state.events = state.events.map((event) => (event.id === eventId ? { ...event, reversedByEventId: byEventId } : event));
    },
    async assignLabel(code, target) {
      state.labels = state.labels.map((label) => (label.code === code ? { ...label, targetType: target.type, targetId: target.id, assignedAt: tick() } : label));
    },
    async releaseLabel(code) {
      state.labels = state.labels.map((label) => (label.code === code ? { ...label, targetType: null, targetId: null, assignedAt: null } : label));
    },
    async lockRecord(kind, id) {
      if (kind === "category") {
        const found = state.categories.find((category) => category.id === id);
        return found ? { id: found.id, sectorId: found.sectorId } : null;
      }
      const list: { id: string }[] = kind === "unit" ? state.units : kind === "area" ? state.areas : kind === "location" ? state.locations : state.suppliers;
      return list.some((row) => row.id === id) ? { id, sectorId: null } : null;
    },
    async recordUsage(kind, id) {
      const inHistory = state.events.some((event) => JSON.stringify(event.data).includes(`"${id}"`));
      const used: string[] = [];
      if (kind === "category") {
        if (state.assets.some((asset) => asset.categoryId === id)) used.push("equipamentos");
        if (state.batches.some((batch) => batch.categoryId === id)) used.push("lotes de etiquetas");
      } else if (kind === "unit") {
        if (state.areas.some((area) => area.unitId === id)) used.push("blocos");
        if (state.locations.some((location) => location.unitId === id)) used.push("locais");
      } else if (kind === "area") {
        if (state.locations.some((location) => location.areaId === id)) used.push("locais");
      } else if (kind === "location") {
        if (state.assets.some((asset) => asset.locationId === id)) used.push("equipamentos");
        if (state.stockItems.some((item) => item.locationId === id)) used.push("itens de estoque");
        if (state.inventories.some((inventory) => inventory.locationId === id)) used.push("conferências");
        if (state.merges.some((merge) => merge.fromLocationId === id || merge.toLocationId === id) || state.locations.some((location) => location.mergedIntoId === id)) used.push("mesclas");
        if (inHistory) used.push("histórico de equipamentos");
      } else {
        if (state.assets.some((asset) => asset.purchaseSupplierId === id || asset.maintenanceSupplierId === id)) used.push("equipamentos");
        if (inHistory) used.push("histórico de equipamentos");
      }
      return used.length > 0 ? used.join(", ") : null;
    },
    async deleteRecord(kind, id) {
      if (kind === "category") state.categories = state.categories.filter((row) => row.id !== id);
      else if (kind === "unit") state.units = state.units.filter((row) => row.id !== id);
      else if (kind === "area") state.areas = state.areas.filter((row) => row.id !== id);
      else if (kind === "location") state.locations = state.locations.filter((row) => row.id !== id);
      else state.suppliers = state.suppliers.filter((row) => row.id !== id);
    },
    async lockBatch(batchId) {
      const found = state.batches.find((batch) => batch.id === batchId);
      return found ? { id: found.id, sectorId: found.sectorId } : null;
    },
    async deletableLabels(batchId) {
      return state.labels
        .filter((label) => label.batchId === batchId && label.targetType === null)
        .filter((label) => !state.assets.some((asset) => asset.labelCode === label.code) && !state.events.some((event) => JSON.stringify(event.data).includes(`"${label.code}"`)))
        .map((label) => label.code)
        .sort();
    },
    async deleteLabels(batchId, codes) {
      state.labels = state.labels.filter((label) => !(label.batchId === batchId && codes.includes(label.code)));
      if (state.labels.some((label) => label.batchId === batchId)) return false;
      state.batches = state.batches.filter((batch) => batch.id !== batchId);
      return true;
    },
    async purgeAsset(assetId) {
      state.assetTickets = state.assetTickets.filter((ticket) => ticket.assetId !== assetId);
      state.inventoryItems = state.inventoryItems.filter((item) => item.assetId !== assetId);
      state.links = state.links.filter((link) => link.assetId !== assetId && link.relatedAssetId !== assetId);
      state.acceptances = state.acceptances.filter((acceptance) => acceptance.assetId !== assetId);
      state.events = state.events.filter((event) => event.assetId !== assetId);
      state.assets = state.assets.filter((asset) => asset.id !== assetId);
    },
    async lockCategory(categoryId) {
      return state.categories.find((category) => category.id === categoryId) ?? null;
    },
    async labelCodesWithPrefix(prefix) {
      return state.labels.map((label) => label.code).filter((code) => code.startsWith(prefix));
    },
    async insertLabelBatch(sectorId, categoryId, _actor, codes) {
      const batchId = newBatch(sectorId, categoryId);
      for (const code of codes) state.labels.push({ code, batchId, targetType: null, targetId: null, assignedAt: null, createdAt: tick() });
      return batchId;
    },
    async lockStockItem(itemId) {
      return state.stockItems.find((item) => item.id === itemId) ?? null;
    },
    async stockNameTaken(sectorId, name, exceptItemId) {
      return state.stockItems.some((item) => item.sectorId === sectorId && item.name.toLowerCase() === name.toLowerCase() && item.id !== exceptItemId);
    },
    async insertStockItem(sectorId, fields) {
      const now = tick();
      const row: StockItemRow = { id: nextId("item"), sectorId, ...fields, quantity: 0, lastUnitCostCents: null, active: true, createdAt: now, updatedAt: now };
      state.stockItems.push(row);
      return row;
    },
    async updateStockItem(itemId, patch) {
      state.stockItems = state.stockItems.map((item) => (item.id === itemId ? { ...item, ...patch, updatedAt: tick() } : item));
    },
    async insertStockMovement(values) {
      const row: StockMovementRow = {
        id: nextId("movement"),
        seq: state.movements.length + 1,
        itemId: values.itemId,
        type: values.type,
        delta: values.delta,
        balanceAfter: values.balanceAfter,
        unitCostCents: values.unitCostCents,
        counterpart: values.counterpart,
        note: values.note,
        actorEmail: values.actor.email,
        actorName: values.actor.name,
        occurredAt: tick(),
        reversesMovementId: values.reversesMovementId ?? null,
        reversedByMovementId: null,
      };
      state.movements.push(row);
      return row;
    },
    async findStockMovement(movementId) {
      return state.movements.find((movement) => movement.id === movementId) ?? null;
    },
    async markMovementReversed(movementId, byMovementId) {
      state.movements = state.movements.map((movement) => (movement.id === movementId ? { ...movement, reversedByMovementId: byMovementId } : movement));
    },
  };

  const record = (asset: AssetRow): AssetRecord => {
    const category = state.categories.find((item) => item.id === asset.categoryId);
    const location = state.locations.find((item) => item.id === asset.locationId);
    return {
      ...asset,
      categoryName: category?.name ?? "?",
      tracksLampHours: category?.tracksLampHours ?? false,
      categoryFields: category?.customFields ?? [],
      locationName: location ? place(location).label : "?",
      teamName: state.teams.find((team) => team.id === asset.teamId)?.name ?? null,
      purchaseSupplierName: state.suppliers.find((supplier) => supplier.id === asset.purchaseSupplierId)?.name ?? null,
      maintenanceSupplierName: state.suppliers.find((supplier) => supplier.id === asset.maintenanceSupplierId)?.name ?? null,
    };
  };
  const stockRecord = (item: StockItemRow): StockItemRecord => ({ ...item, locationName: labelOf(item.locationId) });
  const sectorEvent = (event: EventRow): SectorEvent => {
    const asset = record(state.assets.find((item) => item.id === event.assetId) as AssetRow);
    return { event, assetNumber: asset.assetNumber, labelCode: asset.labelCode, categoryName: asset.categoryName, brand: asset.brand, model: asset.model };
  };
  const eventsOfSector = (sectorId: string) => state.events.filter((event) => state.assets.find((asset) => asset.id === event.assetId)?.sectorId === sectorId).sort((a, b) => b.seq - a.seq);
  const firstSector = () => {
    if (!state.sectors[0]) throw new Error("Crie um setor antes (addSector).");
    return state.sectors[0];
  };

  return {
    /** Faz as vezes de inTransaction: falha desfaz tudo. */
    async run<T>(work: (unit: Unit) => Promise<OperationResult<T>>): Promise<OperationResult<T>> {
      const before = structuredClone(state);
      const result = await work(unit);
      if (!result.success) state = before;
      return result;
    },
    addSector(name: string, features: SectorFeature[], slug = name.toLowerCase()): SectorRow {
      const row: SectorRow = { id: nextId("sector"), slug, name, description: "", features, active: true, createdAt: tick() };
      state.sectors.push(row);
      return row;
    },
    /** A pessoa dentro do setor, como o servidor a monta a partir do vínculo. */
    access(sector: SectorRow, role: MemberRole, grants: AgentGrant[] = [], viewer: Person = TECHNICIAN): SectorAccess {
      return sectorAccessFor(viewer, { id: sector.id, slug: sector.slug, name: sector.name, description: sector.description, features: normalizeFeatures(sector.features) }, role, grants);
    },
    /** A pessoa com todos os setores dela (para ler uma etiqueta). */
    portal(...sectors: SectorAccess[]): Access {
      return { viewer: sectors[0]?.viewer ?? TECHNICIAN, sectors, isLocationAdmin: false };
    },
    /** Local direto em FEM, a menos que unidade ou bloco sejam dados (o bloco diz a unidade). */
    addLocation(name: string, active = true, where: { unit?: UnitRow; area?: AreaRow } = {}): LocationRow {
      const unitId = where.area ? where.area.unitId : (where.unit?.id ?? null);
      const areaId = where.area?.id ?? null;
      const row: LocationRow = { id: nextId("location"), unitId, areaId, scope: `${unitId ?? ""}/${areaId ?? ""}`, name, nameKey: placeKey(name), mergedIntoId: null, active, createdAt: tick() };
      state.locations.push(row);
      return row;
    },
    addUnit(name: string): UnitRow {
      const row: UnitRow = { id: nextId("unit"), name, nameKey: placeKey(name), active: true, createdAt: tick() };
      state.units.push(row);
      return row;
    },
    addArea(name: string, unit: UnitRow | null = null): AreaRow {
      const row: AreaRow = { id: nextId("area"), unitId: unit?.id ?? null, scope: unit?.id ?? "", name, nameKey: placeKey(name), active: true, createdAt: tick() };
      state.areas.push(row);
      return row;
    },
    location(locationId: string): LocationRow {
      const found = state.locations.find((item) => item.id === locationId);
      if (!found) throw new Error(`Local ${locationId} não existe no teste.`);
      return found;
    },
    get locations() {
      return state.locations;
    },
    get merges() {
      return state.merges;
    },
    /** Categoria do primeiro setor, a menos que outro seja dado. */
    addCategory(name: string, options: { tracksLampHours?: boolean; active?: boolean; sector?: SectorRow; customFields?: CustomFieldDef[]; labelPrefix?: string } = {}): CategoryRow {
      const row: CategoryRow = {
        id: nextId("category"),
        sectorId: (options.sector ?? firstSector()).id,
        name,
        tracksLampHours: options.tracksLampHours ?? false,
        customFields: options.customFields ?? [],
        labelPrefix: options.labelPrefix ?? null,
        active: options.active ?? true,
        createdAt: tick(),
      };
      state.categories.push(row);
      return row;
    },
    /** Etiqueta livre num lote do primeiro setor, a menos que outro seja dado. Com `category`, num lote dessa categoria. */
    addLabel(code: string, sector: SectorRow = firstSector(), category: CategoryRow | null = null): LabelRow {
      const categoryId = category?.id ?? null;
      const batchId = state.batches.find((batch) => batch.sectorId === sector.id && batch.categoryId === categoryId)?.id ?? newBatch(sector.id, categoryId);
      const row: LabelRow = { code, batchId, targetType: null, targetId: null, assignedAt: null, createdAt: tick() };
      state.labels.push(row);
      return row;
    },
    asset(assetId: string): AssetRow {
      const found = state.assets.find((asset) => asset.id === assetId);
      if (!found) throw new Error(`Equipamento ${assetId} não existe no teste.`);
      return found;
    },
    stockItem(itemId: string): StockItemRow {
      const found = state.stockItems.find((item) => item.id === itemId);
      if (!found) throw new Error(`Item ${itemId} não existe no teste.`);
      return found;
    },
    label(code: string): LabelRow | null {
      return state.labels.find((label) => label.code === code) ?? null;
    },
    get assets() {
      return state.assets;
    },
    get labels() {
      return state.labels;
    },
    get sectors() {
      return state.sectors;
    },
    get members() {
      return state.members;
    },
    /** Histórico de um equipamento, do mais recente para o mais antigo (como o store de verdade). */
    eventsOf(assetId: string): EventRow[] {
      return state.events.filter((event) => event.assetId === assetId).sort((a, b) => b.seq - a.seq);
    },
    movementsOf(itemId: string): StockMovementRow[] {
      return state.movements.filter((movement) => movement.itemId === itemId).sort((a, b) => b.seq - a.seq);
    },

    /** Equipe ativa da instituição, com os membros dados. */
    addTeam(name: string, members: Person[] = [], active = true): TeamRow {
      const row: TeamRow = { id: nextId("team"), name, nameKey: name.toLowerCase(), active, createdAt: tick() };
      state.teams.push(row);
      for (const member of members) state.teamMembers.push({ teamId: row.id, email: member.email, name: member.name, createdAt: tick() });
      return row;
    },
    get teams() {
      return state.teams;
    },
    /** Fornecedor ou assistência ativo da instituição. */
    addSupplier(name: string, active = true): SupplierRow {
      const row: SupplierRow = { id: nextId("supplier"), name, nameKey: name.toLowerCase(), contact: "", active, createdAt: tick() };
      state.suppliers.push(row);
      return row;
    },
    get suppliers() {
      return state.suppliers;
    },
    get links() {
      return state.links;
    },
    get inventoryItems() {
      return state.inventoryItems;
    },
    get assetTickets() {
      return state.assetTickets;
    },
    listSuppliers: async () => [...state.suppliers].sort((a, b) => a.name.localeCompare(b.name)),
    listActiveLinks: async (assetId: string) => state.links.filter((link) => !link.removedAt && (link.assetId === assetId || link.relatedAssetId === assetId)),
    listInventories: async (sectorId: string, limit: number) => state.inventories.filter((inventory) => inventory.sectorId === sectorId).slice(0, limit),
    findInventory: async (inventoryId: string) => state.inventories.find((inventory) => inventory.id === inventoryId) ?? null,
    listInventoryItems: async (inventoryIds: string[]) => state.inventoryItems.filter((item) => inventoryIds.includes(item.inventoryId)),
    listAssetTickets: async (assetId: string) => state.assetTickets.filter((row) => row.assetId === assetId).reverse(),
    listTicketLinks: async (ticketId: number) => state.assetTickets.filter((row) => row.ticketId === ticketId),
    findAssetByNumber: async (assetNumber: string) => {
      const found = state.assets.find((asset) => asset.assetNumber === assetNumber);
      return found ? { id: found.id, sectorId: found.sectorId } : null;
    },
    get acceptances() {
      return state.acceptances;
    },
    get categories() {
      return state.categories;
    },

    // Leituras e gravações que os stores de verdade fazem no banco.
    listTeams: async () => [...state.teams].sort((a, b) => a.name.localeCompare(b.name)),
    listTeamMembers: async () => state.teamMembers,
    countAssetsByTeam: async () => {
      const counts = new Map<string, number>();
      for (const asset of state.assets) if (asset.teamId) counts.set(asset.teamId, (counts.get(asset.teamId) ?? 0) + 1);
      return counts;
    },
    listTeamsOf: async (email: string) => state.teams.filter((team) => team.active && state.teamMembers.some((member) => member.teamId === team.id && member.email === email)),
    upsertTeamMember: async (values: { teamId: string; email: string; name: string }) => {
      state.teamMembers = [...state.teamMembers.filter((member) => !(member.teamId === values.teamId && member.email === values.email)), { ...values, createdAt: tick() }];
    },
    deleteTeamMember: async (teamId: string, email: string) => {
      state.teamMembers = state.teamMembers.filter((member) => !(member.teamId === teamId && member.email === email));
    },
    latestAcceptances: async (assetIds: string[], email: string) => {
      const latest = new Map<string, Date>();
      for (const row of state.acceptances) if (assetIds.includes(row.assetId) && row.email === email) latest.set(row.assetId, row.acceptedAt);
      return latest;
    },
    listResponsibleAssetRecords: async (email: string, teamIds: string[]) =>
      state.assets
        .filter((asset) => asset.responsibleEmail === email || (asset.teamId !== null && teamIds.includes(asset.teamId)))
        .map(record)
        .sort((a, b) => a.assetNumber.localeCompare(b.assetNumber)),
    listAssetKeys: async () => state.assets.map((asset) => ({ assetNumber: asset.assetNumber, legacyTag: asset.legacyTag })),
    listCategories: async (sectorId: string) => state.categories.filter((category) => category.sectorId === sectorId),
    findCategory: async (id: string) => state.categories.find((category) => category.id === id) ?? null,
    findCategoryByPrefix: async (prefix: string) => state.categories.find((category) => category.labelPrefix === prefix) ?? null,
    categoryHasBatches: async (categoryId: string) => state.batches.some((batch) => batch.categoryId === categoryId),
    insertCategory: async (values: { sectorId: string; name: string; tracksLampHours: boolean; labelPrefix: string | null }) => {
      const row: CategoryRow = { id: nextId("category"), customFields: [], active: true, createdAt: tick(), ...values };
      state.categories.push(row);
      return row;
    },
    updateCategory: async (id: string, values: Partial<CategoryRow>) => {
      state.categories = state.categories.map((category) => (category.id === id ? { ...category, ...values } : category));
    },
    findAssetRecord: async (assetId: string) => {
      const found = state.assets.find((asset) => asset.id === assetId);
      return found ? record(found) : null;
    },
    listAssetRecords: async (sectorId: string) =>
      state.assets
        .filter((asset) => asset.sectorId === sectorId)
        .map(record)
        .sort((a, b) => a.assetNumber.localeCompare(b.assetNumber)),
    listUnlabeledAssetRecords: async (sectorId: string) => state.assets.filter((asset) => asset.sectorId === sectorId && !asset.labelCode).map(record),
    listAssetEvents: async (assetId: string) => state.events.filter((event) => event.assetId === assetId).sort((a, b) => b.seq - a.seq),
    listRecentEvents: async (sectorId: string, limit: number) => eventsOfSector(sectorId).slice(0, limit).map(sectorEvent),
    listEventsSince: async (sectorId: string, since: Date) =>
      eventsOfSector(sectorId)
        .filter((event) => event.occurredAt >= since)
        .map(sectorEvent),
    findLabel: async (code: string) => {
      const label = state.labels.find((item) => item.code === code);
      return label ? sectorOfLabel(label) : null;
    },
    listStockItemRecords: async (sectorId: string) =>
      state.stockItems
        .filter((item) => item.sectorId === sectorId)
        .map(stockRecord)
        .sort((a, b) => a.name.localeCompare(b.name)),
    findStockItemRecord: async (itemId: string) => {
      const found = state.stockItems.find((item) => item.id === itemId);
      return found ? stockRecord(found) : null;
    },
    listStockMovements: async (itemId: string) => state.movements.filter((movement) => movement.itemId === itemId).sort((a, b) => b.seq - a.seq),
    listStockMovementsSince: async (sectorId: string, since: Date): Promise<SectorMovement[]> =>
      state.movements
        .filter((movement) => movement.occurredAt >= since)
        .flatMap((movement) => {
          const item = state.stockItems.find((candidate) => candidate.id === movement.itemId && candidate.sectorId === sectorId);
          return item ? [{ movement, itemName: item.name, unit: item.unit }] : [];
        }),
    listUnits: async () => [...state.units].sort((a, b) => a.name.localeCompare(b.name)),
    listAreas: async () => state.areas.map((area) => ({ ...area, unitName: state.units.find((item) => item.id === area.unitId)?.name ?? null })),
    listLocationPlaces: async () => state.locations.map(place).sort((a, b) => a.label.localeCompare(b.label)),
    countByLocation: async () => {
      const counts = new Map<string, { assets: number; stock: number }>();
      for (const asset of state.assets) counts.set(asset.locationId, { assets: (counts.get(asset.locationId)?.assets ?? 0) + 1, stock: counts.get(asset.locationId)?.stock ?? 0 });
      for (const item of state.stockItems) if (item.locationId) counts.set(item.locationId, { assets: counts.get(item.locationId)?.assets ?? 0, stock: (counts.get(item.locationId)?.stock ?? 0) + 1 });
      return counts;
    },
    listMerges: async (limit: number) => [...state.merges].sort((a, b) => b.seq - a.seq).slice(0, limit),
    listLocationAdmins: async () => state.locationAdmins,
    upsertLocationAdmin: async (values: { email: string; name: string; addedByName: string }) => {
      state.locationAdmins = [...state.locationAdmins.filter((item) => item.email !== values.email), { ...values, createdAt: tick() }];
    },
    deleteLocationAdmin: async (email: string) => {
      state.locationAdmins = state.locationAdmins.filter((item) => item.email !== email);
    },
    findAssetByLegacyTag: async (legacyTag: string) => {
      const found = state.assets.find((asset) => asset.legacyTag === legacyTag);
      return found ? record(found) : null;
    },
    listSectors: async () => state.sectors,
    findSector: async (id: string) => state.sectors.find((sector) => sector.id === id) ?? null,
    insertSector: async (values: { slug: string; name: string; description: string; features: SectorFeature[] }) => {
      const row: SectorRow = { id: nextId("sector"), ...values, active: true, createdAt: tick() };
      state.sectors.push(row);
      return row;
    },
    updateSector: async (id: string, values: { name: string; description: string; features: SectorFeature[]; active: boolean }) => {
      state.sectors = state.sectors.map((sector) => (sector.id === id ? { ...sector, ...values } : sector));
    },
    listAllMembers: async () => state.members,
    listMembers: async (sectorId: string) => state.members.filter((member) => member.sectorId === sectorId),
    findMember: async (sectorId: string, email: string) => state.members.find((member) => member.sectorId === sectorId && member.email === email) ?? null,
    upsertMember: async (values: MemberValues) => {
      state.members = [...state.members.filter((member) => !(member.sectorId === values.sectorId && member.email === values.email)), { ...values, createdAt: tick() }];
    },
    deleteMember: async (sectorId: string, email: string) => {
      state.members = state.members.filter((member) => !(member.sectorId === sectorId && member.email === email));
    },
  };
}

export type World = ReturnType<typeof createWorld>;
