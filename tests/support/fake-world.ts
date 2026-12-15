import type { OperationResult } from "@venore/plugin-sdk";
import type { AgentGrant, MemberRole, Person, SectorFeature } from "../../contracts/types";
import { normalizeFeatures } from "../../shared/features";
import { sectorAccessFor, type Access, type SectorAccess } from "../../shared/sector-access";
import type { AssetRecord, AssetRow, EventRow, SectorEvent } from "../../shared/stores/asset-store";
import type { CategoryRow, LocationRow } from "../../shared/stores/catalog-store";
import type { LabelRow, SectorLabel } from "../../shared/stores/label-store";
import type { MemberRow, MemberValues, SectorRow } from "../../shared/stores/sector-store";
import type { SectorMovement, StockItemRecord, StockItemRow, StockMovementRow } from "../../shared/stores/stock-store";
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
  batches: { id: number; sectorId: string }[];
  locations: LocationRow[];
  categories: CategoryRow[];
  stockItems: StockItemRow[];
  movements: StockMovementRow[];
  sequence: number;
};

export function createWorld() {
  let state: State = { sectors: [], members: [], assets: [], events: [], labels: [], batches: [], locations: [], categories: [], stockItems: [], movements: [], sequence: 0 };
  let clock = Date.parse("2026-12-01T12:00:00Z");
  const tick = () => new Date((clock += 60_000));
  const nextId = (prefix: string) => `${prefix}-${(state.sequence += 1)}`;
  const sectorOfLabel = (label: LabelRow): SectorLabel => ({ ...label, sectorId: state.batches.find((batch) => batch.id === label.batchId)?.sectorId ?? "?" });
  const newBatch = (sectorId: string) => {
    const id = state.batches.length + 1;
    state.batches.push({ id, sectorId });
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
    async findCategory(categoryId) {
      return state.categories.find((category) => category.id === categoryId) ?? null;
    },
    async assetNumberTaken(assetNumber, exceptAssetId) {
      return state.assets.some((asset) => asset.assetNumber === assetNumber && asset.id !== exceptAssetId);
    },
    async insertAsset(values) {
      const now = tick();
      const row: AssetRow = { id: nextId("asset"), ...values, loanedTo: null, loanDueOn: null, createdAt: now, updatedAt: now };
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
    async takenLabelCodes(codes) {
      return codes.filter((code) => state.labels.some((label) => label.code === code));
    },
    async insertLabelBatch(sectorId, _actor, codes) {
      const batchId = newBatch(sectorId);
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
    return { ...asset, categoryName: category?.name ?? "?", tracksLampHours: category?.tracksLampHours ?? false, locationName: location?.name ?? "?" };
  };
  const stockRecord = (item: StockItemRow): StockItemRecord => ({ ...item, locationName: state.locations.find((location) => location.id === item.locationId)?.name ?? null });
  const sectorEvent = (event: EventRow): SectorEvent => {
    const asset = record(state.assets.find((item) => item.id === event.assetId) as AssetRow);
    return { event, assetNumber: asset.assetNumber, categoryName: asset.categoryName, brand: asset.brand, model: asset.model };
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
      return { viewer: sectors[0]?.viewer ?? TECHNICIAN, sectors };
    },
    addLocation(name: string, active = true): LocationRow {
      const row: LocationRow = { id: nextId("location"), name, area: "", active, createdAt: tick() };
      state.locations.push(row);
      return row;
    },
    /** Categoria do primeiro setor, a menos que outro seja dado. */
    addCategory(name: string, options: { tracksLampHours?: boolean; active?: boolean; sector?: SectorRow } = {}): CategoryRow {
      const row: CategoryRow = { id: nextId("category"), sectorId: (options.sector ?? firstSector()).id, name, tracksLampHours: options.tracksLampHours ?? false, active: options.active ?? true, createdAt: tick() };
      state.categories.push(row);
      return row;
    },
    /** Etiqueta livre num lote do primeiro setor, a menos que outro seja dado. */
    addLabel(code: string, sector: SectorRow = firstSector()): LabelRow {
      const batchId = state.batches.find((batch) => batch.sectorId === sector.id)?.id ?? newBatch(sector.id);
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

    // Leituras e gravações que os stores de verdade fazem no banco.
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
