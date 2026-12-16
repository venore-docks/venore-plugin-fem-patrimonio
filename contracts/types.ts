import type { AgentGrant, Capabilities, MemberRole, SectorFeature } from "../shared/features";

// Tipos que atravessam as camadas e chegam à tela. Puro: servidor e navegador.

export type { AgentGrant, Capabilities, Capability, MemberRole, SectorFeature } from "../shared/features";

/** Pessoa do portal: e-mail em minúsculas e o nome, copiado para os registros. */
export type Person = { email: string; name: string };

// ---------------------------------------------------------------------------------------------------------------
// Situação do equipamento. A chave vai para o banco; o rótulo e o endereço do filtro ficam aqui.

export const ASSET_STATUSES = ["in_use", "maintenance", "waiting_part", "out_of_use", "retired"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** Tipos de campo a mais que uma categoria pode pedir. */
export const CUSTOM_FIELD_TYPES = ["text", "number", "date", "choice"] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

/** Um campo a mais de uma categoria. `key` é fixa (nasce do rótulo); o rótulo pode mudar. */
export type CustomFieldDef = { key: string; label: string; type: CustomFieldType; required: boolean; options: string[] };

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
  /** Etiqueta patrimonial antiga (sem QR), ou null. */
  legacyTag: string | null;
  categoryId: string;
  brand: string;
  model: string;
  serial: string;
  locationId: string;
  custodianName: string;
  /** Responsável com conta no portal (e-mail minúsculo) ou null; o nome é copiado. */
  responsibleEmail: string | null;
  responsibleName: string;
  /** Equipe responsável, ou null. */
  teamId: string | null;
  /** Valores dos campos a mais da categoria, por chave. */
  customValues: Record<string, string>;
  /** AAAA-MM-DD ou null. */
  acquiredOn: string | null;
  purchasePriceCents: number | null;
  /** Compra: fornecedor (da lista da instituição) e número da nota fiscal. */
  purchaseSupplierId: string | null;
  invoiceNumber: string;
  warrantyUntil: string | null;
  status: AssetStatus;
  /** Manutenção em aberto: retorno previsto (AAAA-MM-DD), assistência e o que se aguarda. */
  maintenanceDueOn: string | null;
  maintenanceSupplierId: string | null;
  maintenanceNote: string;
  lampHours: number | null;
  lampLifeHours: number | null;
  /** Com quem está emprestado; null = não está. */
  loanedTo: string | null;
  /** AAAA-MM-DD combinado para a devolução, ou null. */
  loanDueOn: string | null;
  notes: string;
};

/** Dados de uma manutenção em aberto, como ficam no histórico (o nome da assistência é copiado). */
export type MaintenanceSnapshot = { dueOn: string | null; supplierId: string | null; supplierName: string | null; note: string };

/** Campos cadastrais (cadastro e correção usam a mesma leitura). Local, situação e etiqueta têm caminho próprio. */
export type AssetFields = Pick<
  AssetState,
  | "assetNumber"
  | "legacyTag"
  | "categoryId"
  | "brand"
  | "model"
  | "serial"
  | "custodianName"
  | "responsibleEmail"
  | "responsibleName"
  | "teamId"
  | "customValues"
  | "acquiredOn"
  | "purchasePriceCents"
  | "purchaseSupplierId"
  | "invoiceNumber"
  | "warrantyUntil"
  | "lampHours"
  | "lampLifeHours"
  | "notes"
>;

/** `responsibleSince`: muda junto com o responsável ou a equipe (o aceite do termo antigo deixa de valer). */
export type AssetPatch = Partial<Omit<AssetState, "id">> & { responsibleSince?: Date | null };

// ---------------------------------------------------------------------------------------------------------------
// Histórico: só recebe inserções. `kind` repete a coluna `type` do registro.

export type AssetEventType = "registered" | "intervention" | "moved" | "status_changed" | "edited" | "lent" | "returned" | "reversal";

/** `label`: rótulo copiado na hora (campos a mais da categoria, cujo rótulo pode mudar depois). */
export type FieldChange = { field: string; from: string | number | null; to: string | number | null; label?: string };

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
      /** A intervenção tirou o equipamento da manutenção: o que estava anotado (o estorno devolve). */
      maintenanceBefore?: MaintenanceSnapshot;
    }
  /** `mergeId`: a mudança veio de uma mescla de locais (location_merges) e só se desfaz desfazendo a mescla. */
  | { kind: "moved"; fromLocationId: string; fromLocationName: string; toLocationId: string; toLocationName: string; reason: string; mergeId?: string }
  /** `maintenance`: o que foi anotado ao entrar em manutenção; `maintenanceBefore`: o que estava antes (o estorno devolve). */
  | { kind: "status_changed"; from: AssetStatus; to: AssetStatus; reason: string; maintenance?: MaintenanceSnapshot; maintenanceBefore?: MaintenanceSnapshot }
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

/** Local para escolher num formulário. `label` = "Unidade · Bloco · Sala" (FEM, a raiz, não aparece). */
export type LocationOption = { id: string; name: string; label: string; unitId: string | null; areaId: string | null; active: boolean };

/** Unidade ou bloco, nas listas de escolha. */
export type PlaceListItem = { id: string; name: string; active: boolean };
export type AreaListItem = PlaceListItem & { unitId: string | null; unitName: string | null };

/** Local na tela de locais: onde fica, quantos equipamentos e itens de estoque (de todos os setores) estão nele. */
export type LocationAdminItem = LocationOption & {
  unitName: string | null;
  areaName: string | null;
  assetCount: number;
  stockCount: number;
  mergedIntoLabel: string | null;
};

export type LocationMergeView = {
  id: string;
  at: string;
  actorName: string;
  fromLabel: string;
  toLabel: string;
  assetCount: number;
  stockCount: number;
  reversed: boolean;
  /** É o estorno de outra mescla. */
  isReversal: boolean;
};

/** Grupo de locais ativos com o mesmo nome comparável no mesmo lugar (sobrou de antes da chave): candidatos a mesclar. */
export type DuplicateGroup = { label: string; locationIds: string[] };

export type PlacesData = {
  units: PlaceListItem[];
  areas: AreaListItem[];
  locations: LocationAdminItem[];
  duplicates: DuplicateGroup[];
  merges: LocationMergeView[];
  /** Quem administra os locais (cria unidades e blocos, mescla). Os demais (administradores de setor) só criam e corrigem locais. */
  canManagePlaces: boolean;
};
/** `labelPrefix`: as 3 letras das etiquetas da categoria (null = ainda não gera etiquetas). */
export type CategoryOption = { id: string; name: string; tracksLampHours: boolean; active: boolean; labelPrefix: string | null; customFields: CustomFieldDef[] };

/** Equipe da instituição (lista única). */
/** Vínculo entre equipamentos: `part_of` = faz parte de outro; `related` = usados juntos. */
export const ASSET_LINK_KINDS = ["part_of", "related"] as const;
export type AssetLinkKind = (typeof ASSET_LINK_KINDS)[number];

/** O equipamento como aparece num chamado do Colabora: só o que o identifica. */
export type TicketAsset = { id: string; assetNumber: string; name: string; locationName: string; sectorName: string; href: string };

/** Um chamado em que o equipamento foi citado. `stateLabel`/`closed`/`href`: null se a pessoa não pode abrir o chamado no Colabora. */
export type AssetTicketView = { ticketId: number; number: string; title: string; openedByName: string; openedAt: string; stateLabel: string | null; closed: boolean | null; href: string | null };

/** Um vínculo visto a partir de um equipamento: faz parte de outro, tem o outro como parte, ou é usado junto. */
export type AssetLinkRelation = "part_of" | "has_part" | "related";
export type AssetLinkView = {
  id: string;
  relation: AssetLinkRelation;
  note: string;
  other: { id: string; assetNumber: string; name: string; locationName: string; status: AssetStatus };
};

/** Uma conferência (inventário) de um local, na lista do setor. */
export type InventorySummary = { id: string; locationName: string; startedByName: string; startedAt: string; closedAt: string | null; expected: number; found: number; missing: number; outOfPlace: number };
export type InventoryItemView = { assetId: string; assetNumber: string; name: string; foundAt: string | null; foundByName: string | null; fromLocationName: string | null; currentLocationName: string; canMoveHere: boolean };
export type InventoryDetail = InventorySummary & { locationId: string; missingItems: InventoryItemView[]; foundItems: InventoryItemView[]; outOfPlaceItems: InventoryItemView[] };
export type InventoryScan = { outcome: "found" | "already" | "out_of_place"; assetId: string; assetNumber: string; name: string; fromLocationName: string | null };

export type SupplierOption = { id: string; name: string; active: boolean };
export type SupplierListItem = SupplierOption & { contact: string };

export type TeamOption = { id: string; name: string; active: boolean };
export type TeamListItem = TeamOption & { members: Person[]; assetCount: number };

/** Um equipamento em "Meus equipamentos": o essencial, sem valores. `term` só existe se o setor usa o termo. */
export type MyAsset = {
  id: string;
  assetNumber: string;
  labelCode: string | null;
  name: string;
  serial: string;
  locationName: string;
  status: AssetStatus;
  sectorSlug: string;
  sectorName: string;
  /** Responsável pela equipe (nome dela), não em nome próprio. */
  viaTeamName: string | null;
  /** Desde quando responde (ISO). */
  since: string | null;
  term: { text: string; acceptedAt: string | null } | null;
};

/** Prévia da importação por planilha: o que entra e o que impede cada linha (`errors` vazio = entra). */
export type ImportPreviewRow = { line: number; assetNumber: string; name: string; locationLabel: string; errors: string[] };
export type ImportPreview = { total: number; valid: number; unknownHeaders: string[]; missingHeaders: string[]; rows: ImportPreviewRow[] };

/** Um campo a mais já preenchido, como a ficha mostra (o rótulo vem da categoria; o que saiu da categoria some). */
export type CustomFieldValue = { key: string; label: string; value: string };

// ---------------------------------------------------------------------------------------------------------------
// O que a tela recebe (já filtrado pelo que a pessoa pode ver)

export type AssetSummary = {
  id: string;
  assetNumber: string;
  /** Código da etiqueta QR (o que o atendimento usa), ou null. */
  labelCode: string | null;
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
  responsibleEmail: string | null;
  responsibleName: string;
  teamId: string | null;
  teamName: string | null;
  /** Valores gravados, por chave (o formulário de correção usa). */
  customValues: Record<string, string>;
  /** Os campos a mais da categoria com valor, para mostrar. */
  customFields: CustomFieldValue[];
  /** Aceite do termo pelo responsável atual: ISO, ou null (sem aceite, ou o setor não usa termo). */
  acceptedAt: string | null;
  /** Compra: fornecedor e nota fiscal. */
  purchaseSupplierId: string | null;
  purchaseSupplierName: string | null;
  invoiceNumber: string;
  /** Manutenção em aberto (só em "em manutenção" ou "aguardando peça"); null fora disso. */
  maintenance: { dueOn: string | null; supplierId: string | null; supplierName: string | null; note: string } | null;
  acquiredOn: string | null;
  warrantyUntil: string | null;
  status: AssetStatus;
  lampHours: number | null;
  lampLifeHours: number | null;
  loanedTo: string | null;
  loanDueOn: string | null;
  notes: string;
  labelCode: string | null;
  legacyTag: string | null;
  warnings: string[];
  /** null para quem não vê valores. */
  purchasePriceCents: number | null;
  costs: AssetCosts | null;
  events: AssetEventView[];
};

export type ActivityItem = { eventId: string; assetId: string; assetNumber: string; labelCode: string | null; assetName: string; title: string; actorName: string; at: string };

/** Início de um setor. Cada bloco é null quando o setor não tem o recurso. */
export type HomeData = {
  assets: { total: number; attention: AssetSummary[]; attentionCount: number; activity: ActivityItem[] } | null;
  stock: { total: number; low: StockItemSummary[]; lowCount: number } | null;
};

/** `categoryName`: null nos lotes de antes da 0.7 (códigos sorteados). `range`: "PRJ AAA a PRJ AAZ". */
export type LabelBatchSummary = { id: number; createdAt: string; createdByName: string; total: number; free: number; categoryName: string | null; range: string | null };
/** `assetNumber`: o patrimônio (já formatado) do equipamento que usa a etiqueta, para a folha imprimir. */
export type LabelView = { code: string; targetLabel: string | null; assetNumber: string | null };
export type LabelBatchDetail = { id: number; sectorId: string; categoryName: string | null; createdAt: string; createdByName: string; labels: LabelView[] };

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
