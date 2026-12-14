import type { OperationResult } from "@venore/plugin-sdk";
import type { Capabilities, Person } from "../../contracts/types";
import type { Access } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS, type PatrimonioPermission } from "../../shared/permissions";
import type { AssetRecord, AssetRow, EventRow } from "../../shared/stores/asset-store";
import type { CategoryRow, LocationRow } from "../../shared/stores/catalog-store";
import type { LabelRow } from "../../shared/stores/label-store";
import type { Unit } from "../../shared/stores/unit-of-work";

// Banco de mentira, em memória, para testar os casos de uso sem Postgres. Faz o que a transação de verdade faz no
// que importa para as regras: se o trabalho devolve falha, tudo volta ao que era. Não testa concorrência (isso é do
// banco: SELECT ... FOR UPDATE e os índices únicos).

const P = PATRIMONIO_PERMISSIONS;

/** Papéis como o desenho do plugin os descreve. */
export const ROLES = {
  /** TI: equipamentos, sem valores. */
  technician: [P.assetsView, P.assetsRegister, P.assetsIntervene, P.assetsMove, P.labelsGenerate],
  /** Gestor geral: tudo, inclusive valores. */
  manager: Object.values(P),
  /** Só consulta. */
  reader: [P.assetsView],
  /** Sem nada de equipamentos (almoxarifado, na 0.2). */
  outsider: [] as PatrimonioPermission[],
};

export function accessFor(permissions: readonly PatrimonioPermission[], viewer: Person = { email: "tecnico@escola.test", name: "Técnico" }): Access {
  const granted = new Set<string>(permissions);
  const can = (permission: PatrimonioPermission) => granted.has(permission);
  const capabilities: Capabilities = {
    viewAssets: can(P.assetsView),
    registerAssets: can(P.assetsRegister),
    intervene: can(P.assetsIntervene),
    move: can(P.assetsMove),
    viewCosts: can(P.costsView),
    generateLabels: can(P.labelsGenerate),
    manageSettings: can(P.settingsManage),
  };
  return { viewer, can, capabilities, hasAny: permissions.length > 0 };
}

type State = {
  assets: AssetRow[];
  events: EventRow[];
  labels: LabelRow[];
  locations: LocationRow[];
  categories: CategoryRow[];
  lastBatchId: number;
  sequence: number;
};

export function createWorld() {
  let state: State = { assets: [], events: [], labels: [], locations: [], categories: [], lastBatchId: 0, sequence: 0 };
  let clock = Date.parse("2026-12-01T12:00:00Z");
  const tick = () => new Date((clock += 60_000));
  const nextId = (prefix: string) => `${prefix}-${(state.sequence += 1)}`;

  const unit: Unit = {
    async lockAsset(assetId) {
      return state.assets.find((asset) => asset.id === assetId) ?? null;
    },
    async lockLabel(code) {
      return state.labels.find((label) => label.code === code) ?? null;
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
      const row: AssetRow = { id: nextId("asset"), ...values, createdAt: now, updatedAt: now };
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
    async insertLabelBatch(_actor, codes) {
      state.lastBatchId += 1;
      for (const code of codes) state.labels.push({ code, batchId: state.lastBatchId, targetType: null, targetId: null, assignedAt: null, createdAt: tick() });
      return state.lastBatchId;
    },
  };

  const record = (asset: AssetRow): AssetRecord => {
    const category = state.categories.find((item) => item.id === asset.categoryId);
    const location = state.locations.find((item) => item.id === asset.locationId);
    return { ...asset, categoryName: category?.name ?? "?", tracksLampHours: category?.tracksLampHours ?? false, locationName: location?.name ?? "?" };
  };

  return {
    /** Faz as vezes de inTransaction: falha desfaz tudo. */
    async run<T>(work: (unit: Unit) => Promise<OperationResult<T>>): Promise<OperationResult<T>> {
      const before = structuredClone(state);
      const result = await work(unit);
      if (!result.success) state = before;
      return result;
    },
    addLocation(name: string, active = true): LocationRow {
      const row: LocationRow = { id: nextId("location"), name, area: "", active, createdAt: tick() };
      state.locations.push(row);
      return row;
    },
    addCategory(name: string, options: { tracksLampHours?: boolean; active?: boolean } = {}): CategoryRow {
      const row: CategoryRow = { id: nextId("category"), name, tracksLampHours: options.tracksLampHours ?? false, active: options.active ?? true, createdAt: tick() };
      state.categories.push(row);
      return row;
    },
    addLabel(code: string, target: { type: string; id: string } | null = null): LabelRow {
      state.lastBatchId = Math.max(state.lastBatchId, 1);
      const row: LabelRow = { code, batchId: 1, targetType: target?.type ?? null, targetId: target?.id ?? null, assignedAt: target ? tick() : null, createdAt: tick() };
      state.labels.push(row);
      return row;
    },
    asset(assetId: string): AssetRow {
      const found = state.assets.find((asset) => asset.id === assetId);
      if (!found) throw new Error(`Equipamento ${assetId} não existe no teste.`);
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
    /** Histórico de um equipamento, do mais recente para o mais antigo (como o store de verdade). */
    eventsOf(assetId: string): EventRow[] {
      return state.events.filter((event) => event.assetId === assetId).sort((a, b) => b.seq - a.seq);
    },
    // Leituras que os stores de verdade fazem no banco.
    findAssetRecord: async (assetId: string) => {
      const found = state.assets.find((asset) => asset.id === assetId);
      return found ? record(found) : null;
    },
    listAssetRecords: async () => state.assets.map(record).sort((a, b) => a.assetNumber.localeCompare(b.assetNumber)),
    listUnlabeledAssetRecords: async () => state.assets.filter((asset) => !asset.labelCode).map(record),
    listAssetEvents: async (assetId: string) => state.events.filter((event) => event.assetId === assetId).sort((a, b) => b.seq - a.seq),
    findLabel: async (code: string) => state.labels.find((label) => label.code === code) ?? null,
  };
}

export type World = ReturnType<typeof createWorld>;
