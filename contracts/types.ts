import type { AgentGrant, Capabilities, MemberRole, SectorFeature } from "../shared/features";

// Tipos que atravessam as camadas e chegam à tela. Puro: servidor e navegador.

export type { AgentGrant, Capabilities, Capability, MemberRole, SectorFeature } from "../shared/features";

/** Pessoa do portal: e-mail em minúsculas e o nome, copiado para os registros. */
export type Person = { email: string; name: string };

// ---------------------------------------------------------------------------------------------------------------
// Situação do equipamento. A chave vai para o banco; o rótulo e o endereço do filtro ficam aqui.

export const ASSET_STATUSES = ["in_use", "maintenance", "waiting_part", "out_of_use", "retired"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** "Baixado": saiu do patrimônio. Some da lista padrão e continua consultável. */
export const RETIRED: AssetStatus = "retired";
export const ACTIVE_STATUSES: readonly AssetStatus[] = ASSET_STATUSES.filter((status) => status !== RETIRED);

export const STATUS_LABEL: Record<AssetStatus, string> = {
  in_use: "Em uso",
  maintenance: "Em manutenção",
  waiting_part: "Aguardando peça",
  out_of_use: "Fora de uso",
  retired: "Baixado",
};

export function isAssetStatus(value: unknown): value is AssetStatus {
  return typeof value === "string" && (ASSET_STATUSES as readonly string[]).includes(value);
}

export const INTERVENTION_TYPES = ["corrective", "preventive", "part_replacement", "cleaning", "installation"] as const;
export type InterventionType = (typeof INTERVENTION_TYPES)[number];

export const INTERVENTION_LABEL: Record<InterventionType, string> = {
  corrective: "Corretiva",
  preventive: "Preventiva",
  part_replacement: "Troca de peça",
  cleaning: "Limpeza",
  installation: "Instalação",
};

export function isInterventionType(value: unknown): value is InterventionType {
  return typeof value === "string" && (INTERVENTION_TYPES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------------------------------------------
// Equipamento como as regras o enxergam (a linha do banco tem estes campos e mais as datas de controle).

export type AssetState = {
  id: string;
  assetNumber: string;
  labelCode: string | null;
  categoryId: string;
  brand: string;
  model: string;
  serial: string;
  locationId: string;
  custodianName: string;
  /** AAAA-MM-DD ou null. */
  acquiredOn: string | null;
  purchasePriceCents: number | null;
  warrantyUntil: string | null;
  status: AssetStatus;
  lampHours: number | null;
  lampLifeHours: number | null;
  /** Com quem está emprestado; null = não está. */
  loanedTo: string | null;
  /** AAAA-MM-DD combinado para a devolução, ou null. */
  loanDueOn: string | null;
  notes: string;
};

/** Campos cadastrais (cadastro e correção usam a mesma leitura). Local, situação e etiqueta têm caminho próprio. */
export type AssetFields = Pick<
  AssetState,
  "assetNumber" | "categoryId" | "brand" | "model" | "serial" | "custodianName" | "acquiredOn" | "purchasePriceCents" | "warrantyUntil" | "lampHours" | "lampLifeHours" | "notes"
>;

export type AssetPatch = Partial<Omit<AssetState, "id">>;

// ---------------------------------------------------------------------------------------------------------------
// Histórico: só recebe inserções. `kind` repete a coluna `type` do registro.

export type AssetEventType = "registered" | "intervention" | "moved" | "status_changed" | "edited" | "lent" | "returned" | "reversal";

export type FieldChange = { field: string; from: string | number | null; to: string | number | null };

export type AssetEventData =
  | { kind: "registered"; labelCode: string | null; locationName: string; status: AssetStatus }
  | {
      kind: "intervention";
      interventionType: InterventionType;
      description: string;
      statusBefore: AssetStatus;
      statusAfter: AssetStatus;
      lampHoursBefore: number | null;
      lampHoursAfter: number | null;
    }
  | { kind: "moved"; fromLocationId: string; fromLocationName: string; toLocationId: string; toLocationName: string; reason: string }
  | { kind: "status_changed"; from: AssetStatus; to: AssetStatus; reason: string }
  | { kind: "edited"; changes: FieldChange[] }
  | { kind: "lent"; borrower: string; dueOn: string | null; note: string }
  | { kind: "returned"; borrower: string; dueOn: string | null; note: string }
  | { kind: "reversal"; reversedType: AssetEventType; reversedTitle: string; reversedAt: string; reason: string };

/** Um registro do histórico, com os campos que as regras leem. */
export type AssetEventState = {
  id: string;
  assetId: string;
  type: AssetEventType;
  data: AssetEventData;
  laborCents: number | null;
  /** ISO, com hora. */
  occurredAt: string;
  reversedByEventId: string | null;
};

/** O que uma mudança faz: o que muda no equipamento e o registro que entra no histórico. */
export type AssetPlan = { patch: AssetPatch; event: { type: AssetEventType; data: AssetEventData; laborCents: number | null } };

// ---------------------------------------------------------------------------------------------------------------
// Cadastros de apoio

export type LocationOption = { id: string; name: string; area: string; active: boolean };
export type CategoryOption = { id: string; name: string; tracksLampHours: boolean; active: boolean };

// ---------------------------------------------------------------------------------------------------------------
// O que a tela recebe (já filtrado pelo que a pessoa pode ver)

export type AssetSummary = {
  id: string;
  assetNumber: string;
  name: string;
  locationName: string;
  status: AssetStatus;
  warnings: string[];
};

export type AssetEventView = {
  id: string;
  /** ISO, com hora. */
  at: string;
  actorName: string;
  title: string;
  lines: string[];
  reversed: boolean;
  canReverse: boolean;
};

export type AssetCosts = { purchaseCents: number | null; laborCents: number; totalCents: number };

export type AssetDetail = {
  id: string;
  sectorId: string;
  assetNumber: string;
  name: string;
  categoryId: string;
  categoryName: string;
  tracksLampHours: boolean;
  brand: string;
  model: string;
  serial: string;
  locationId: string;
  locationName: string;
  custodianName: string;
  acquiredOn: string | null;
  warrantyUntil: string | null;
  status: AssetStatus;
  lampHours: number | null;
  lampLifeHours: number | null;
  loanedTo: string | null;
  loanDueOn: string | null;
  notes: string;
  labelCode: string | null;
  warnings: string[];
  /** null para quem não vê valores. */
  purchasePriceCents: number | null;
  costs: AssetCosts | null;
  events: AssetEventView[];
};

export type ActivityItem = { eventId: string; assetId: string; assetNumber: string; assetName: string; title: string; actorName: string; at: string };

/** Início de um setor. Cada bloco é null quando o setor não tem o recurso. */
export type HomeData = {
  assets: { total: number; attention: AssetSummary[]; attentionCount: number; activity: ActivityItem[] } | null;
  stock: { total: number; low: StockItemSummary[]; lowCount: number } | null;
};

export type LabelBatchSummary = { id: number; createdAt: string; createdByName: string; total: number; free: number };
export type LabelView = { code: string; targetLabel: string | null };
export type LabelBatchDetail = { id: number; sectorId: string; createdAt: string; createdByName: string; labels: LabelView[] };

/** Para onde uma etiqueta lida leva. Os endereços usam o `sectorSlug`. */
export type LabelResolution =
  | { kind: "not_found"; code: string }
  | { kind: "asset"; code: string; assetId: string; sectorSlug: string }
  /** A etiqueta é de um setor em que a pessoa não atua: só o nome do setor sai daqui. */
  | { kind: "other_sector"; code: string; sectorName: string }
  | {
      kind: "free";
      code: string;
      batchId: number;
      createdAt: string;
      sectorSlug: string;
      sectorName: string;
      canRegister: boolean;
      /** Equipamentos do setor já cadastrados que estão sem etiqueta (só para quem pode cadastrar). */
      unlabeled: { id: string; label: string }[];
    };

// ---------------------------------------------------------------------------------------------------------------
// Estoque: itens contados por quantidade. O histórico (movimentações) só recebe inserções.

export type StockMovementType = "in" | "out" | "adjust" | "reversal";

export type StockItemState = { id: string; quantity: number; active: boolean };

export type StockMovementState = { id: string; itemId: string; type: StockMovementType; delta: number; reversedByMovementId: string | null };

/** O que uma movimentação faz: o registro que entra e o saldo que fica. */
export type StockPlan = {
  type: StockMovementType;
  delta: number;
  balanceAfter: number;
  unitCostCents: number | null;
  counterpart: string;
  note: string;
};

export type StockItemFields = { code: string; name: string; unit: string; locationId: string | null; minQuantity: number; notes: string };

export type StockItemSummary = {
  id: string;
  code: string;
  name: string;
  unit: string;
  quantity: number;
  minQuantity: number;
  locationName: string | null;
  active: boolean;
  warning: string | null;
};

export type StockMovementView = {
  id: string;
  at: string;
  actorName: string;
  title: string;
  lines: string[];
  balanceAfter: number;
  reversed: boolean;
  canReverse: boolean;
};

export type StockItemDetail = StockItemSummary & {
  sectorId: string;
  locationId: string | null;
  notes: string;
  /** null para quem não vê valores. */
  lastUnitCostCents: number | null;
  valueCents: number | null;
  movements: StockMovementView[];
};

// ---------------------------------------------------------------------------------------------------------------
// Setores e pessoas

/** O setor como as telas e as regras o enxergam. */
export type SectorInfo = { id: string; slug: string; name: string; features: SectorFeature[] };

export type MemberView = { email: string; name: string; role: MemberRole; grants: AgentGrant[] };

/** Um setor na administração (/admin/patrimonio). */
export type SectorAdminView = SectorInfo & { description: string; active: boolean; admins: MemberView[]; agentCount: number };

/** Um setor na entrada de /patrimonio: o que a pessoa logada é e pode nele. */
export type SectorEntry = SectorInfo & { description: string; role: MemberRole; capabilities: Capabilities };

// ---------------------------------------------------------------------------------------------------------------
// Relatório do setor (só o administrador do setor). Cada bloco é null quando o setor não tem o recurso.

export type Count = { label: string; count: number };

export type SectorReport = {
  periodDays: number;
  assets: { total: number; retired: number; registeredInPeriod: number; byStatus: Count[]; byCategory: Count[]; byLocation: Count[] } | null;
  maintenance: { count: number; byType: Count[]; mostServiced: { assetId: string; label: string; count: number }[] } | null;
  loans: { open: number; overdue: number; lentInPeriod: number; returnedInPeriod: number; openList: { assetId: string; label: string; borrower: string; dueOn: string | null; overdue: boolean }[] } | null;
  stock: { items: number; low: number; entries: number; exits: number; mostWithdrawn: { itemId: string; label: string; quantity: number }[] } | null;
  /** null quando o setor não usa valores ou a pessoa não os vê. */
  costs: { purchaseCents: number | null; laborCents: number | null; stockValueCents: number | null; stockEntriesCents: number | null } | null;
};
