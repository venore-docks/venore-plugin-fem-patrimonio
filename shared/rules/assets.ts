import type { OperationResult } from "@venore/plugin-sdk";
import {
  ACTIVE_STATUSES,
  RETIRED,
  STATUS_LABEL,
  isAssetStatus,
  isInterventionType,
  type AssetEventData,
  type AssetEventState,
  type AssetFields,
  type AssetPlan,
  type AssetState,
  type AssetStatus,
  type CustomFieldDef,
  type FieldChange,
  type MaintenanceSnapshot,
  type Person,
} from "../../contracts/types";
import { daysBetween, formatDay } from "../dates";
import { normalizeAssetNumber } from "./asset-number";
import type { Capability } from "../features";
import { failure, ok } from "../results";
import { customChanges, parseCustomValues } from "./custom-fields";
import { describeEvent } from "./events";
import { normalizeLegacyTag } from "./labels";
import { cleanLongText, cleanText, parseInteger, parseIsoDay } from "./text";

// Regras dos equipamentos. Puras: sem banco, sem relógio próprio e sem sessão. Cada mudança é decidida aqui a partir
// do estado atual (lido com a linha travada, ver shared/stores/asset-store.ts) e vira um AssetPlan: o que muda no
// equipamento e o registro que entra no histórico. Nada se apaga: o que saiu errado se desfaz com um estorno, que é
// outro registro.

export function assetDisplayName(asset: { categoryName: string; brand: string; model: string }): string {
  return `${asset.categoryName} ${asset.brand} ${asset.model}`.replace(/\s+/g, " ").trim();
}

type Watched = Pick<AssetState, "lampHours" | "lampLifeHours" | "warrantyUntil" | "status" | "loanedTo" | "loanDueOn"> & { maintenanceDueOn?: string | null };

/** Em manutenção ou aguardando peça: as situações em que o equipamento tem retorno previsto. */
export function inMaintenance(status: AssetStatus): boolean {
  return status === "maintenance" || status === "waiting_part";
}

/** Avisos que pedem ação: empréstimo atrasado, lâmpada perto do fim e garantia vencendo. `today` = AAAA-MM-DD. */
export function assetWarnings(asset: Watched, today: string): string[] {
  if (asset.status === RETIRED) return [];
  const warnings: string[] = [];
  if (asset.loanedTo && asset.loanDueOn) {
    const late = daysBetween(asset.loanDueOn, today);
    if (late > 0) warnings.push(`Devolução atrasada há ${late} ${late === 1 ? "dia" : "dias"} (${asset.loanedTo})`);
    else if (late === 0) warnings.push(`Devolução combinada para hoje (${asset.loanedTo})`);
  }
  if (asset.maintenanceDueOn && inMaintenance(asset.status)) {
    const late = daysBetween(asset.maintenanceDueOn, today);
    if (late > 0) warnings.push(`Retorno da manutenção atrasado há ${late} ${late === 1 ? "dia" : "dias"}`);
    else if (late === 0) warnings.push("Retorno da manutenção previsto para hoje");
  }
  if (asset.lampHours !== null && asset.lampLifeHours !== null && asset.lampLifeHours > 0) {
    const percent = Math.round((asset.lampHours / asset.lampLifeHours) * 100);
    if (percent >= 90) warnings.push(`Lâmpada em ${percent}% da vida útil (${asset.lampHours} de ${asset.lampLifeHours} h)`);
  }
  if (asset.warrantyUntil) {
    const days = daysBetween(today, asset.warrantyUntil);
    if (days >= 0 && days <= 30) warnings.push(days === 0 ? "Garantia vence hoje" : `Garantia vence em ${days} ${days === 1 ? "dia" : "dias"}`);
  }
  return warnings;
}

/** Parado, em conserto ou com aviso. Equipamento baixado não pede atenção. */
export function needsAttention(asset: Watched, today: string): boolean {
  if (asset.status === RETIRED) return false;
  return asset.status !== "in_use" || assetWarnings(asset, today).length > 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Campos cadastrais

export type AssetFieldsInput = {
  assetNumber?: unknown;
  legacyTag?: unknown;
  categoryId?: unknown;
  brand?: unknown;
  model?: unknown;
  serial?: unknown;
  custodianName?: unknown;
  /** Valores dos campos a mais da categoria, por chave. */
  customValues?: unknown;
  /** E-mail da conta do responsável e equipe: conferidos pelo service (`resolveResponsible`). */
  responsibleEmail?: unknown;
  teamId?: unknown;
  /** Compra: fornecedor (conferido pelo service) e nota fiscal. */
  purchaseSupplierId?: unknown;
  invoiceNumber?: unknown;
  acquiredOn?: unknown;
  /** Já em centavos (o handler lê o texto digitado); NaN = inválido. */
  purchasePriceCents?: number | null;
  warrantyUntil?: unknown;
  lampHours?: unknown;
  lampLifeHours?: unknown;
  notes?: unknown;
};

export type FieldsContext = {
  /** A categoria escolhida, se existe e pode ser usada. */
  category: { id: string; tracksLampHours: boolean } | null;
  /** Quem não vê valores não informa nem altera o valor pago. */
  canSeeCosts: boolean;
  /** Valor pago já gravado (correção por quem não vê valores mantém este). */
  currentPriceCents: number | null;
  /** Campos a mais da categoria escolhida e os valores já gravados (os de campos que saíram ficam). */
  customFields?: readonly CustomFieldDef[];
  currentCustomValues?: Readonly<Record<string, string>>;
  /** Responsável e equipe já conferidos pelo service (conta no portal, equipe ativa). */
  responsible?: Person | null;
  team?: { id: string } | null;
  /** Fornecedor da compra já conferido pelo service. */
  purchaseSupplier?: { id: string } | null;
};

/** Lê e valida os campos cadastrais. Cadastro e correção usam a mesma regra. */
export function parseAssetFields(input: AssetFieldsInput, context: FieldsContext): OperationResult<AssetFields> {
  const assetNumber = normalizeAssetNumber(cleanText(input.assetNumber, 40));
  if (!assetNumber) return failure("VALIDATION", "Informe o número de patrimônio.");
  if (!context.category) return failure("VALIDATION", "Escolha a categoria.");
  const brand = cleanText(input.brand, 60);
  const model = cleanText(input.model, 80);
  if (!brand || !model) return failure("VALIDATION", "Informe marca e modelo.");
  const acquiredOn = parseIsoDay(input.acquiredOn);
  if (acquiredOn === undefined) return failure("VALIDATION", "Data de aquisição inválida.");
  const warrantyUntil = parseIsoDay(input.warrantyUntil);
  if (warrantyUntil === undefined) return failure("VALIDATION", "Data de garantia inválida.");

  let purchasePriceCents = context.currentPriceCents;
  if (context.canSeeCosts) {
    purchasePriceCents = input.purchasePriceCents ?? null;
    if (purchasePriceCents !== null && (!Number.isInteger(purchasePriceCents) || purchasePriceCents < 0)) return failure("VALIDATION", "Valor pago inválido.");
  }

  let lampHours: number | null = null;
  let lampLifeHours: number | null = null;
  if (context.category.tracksLampHours) {
    lampHours = parseInteger(input.lampHours, 0, 100_000);
    lampLifeHours = parseInteger(input.lampLifeHours, 1, 100_000);
    if (Number.isNaN(lampHours) || Number.isNaN(lampLifeHours)) return failure("VALIDATION", "Horas de lâmpada inválidas.");
  }

  const customValues = parseCustomValues(context.customFields ?? [], input.customValues, context.currentCustomValues ?? {});
  if (!customValues.success) return customValues;

  return ok({
    assetNumber,
    legacyTag: normalizeLegacyTag(input.legacyTag) || null,
    categoryId: context.category.id,
    brand,
    model,
    serial: cleanText(input.serial, 80),
    custodianName: cleanText(input.custodianName, 80),
    responsibleEmail: context.responsible?.email ?? null,
    responsibleName: context.responsible?.name ?? "",
    teamId: context.team?.id ?? null,
    customValues: customValues.data,
    acquiredOn,
    purchasePriceCents,
    purchaseSupplierId: context.purchaseSupplier?.id ?? null,
    invoiceNumber: cleanText(input.invoiceNumber, 40),
    warrantyUntil,
    lampHours,
    lampLifeHours,
    notes: cleanLongText(input.notes, 1000),
  });
}

/** Situação inicial de um cadastro: qualquer uma, menos "Baixado". */
export function parseInitialStatus(value: unknown): AssetStatus | null {
  if (value === undefined || value === null || value === "") return "in_use";
  return isAssetStatus(value) && value !== RETIRED ? value : null;
}

const EDITABLE_FIELDS = ["assetNumber", "legacyTag", "brand", "model", "serial", "custodianName", "acquiredOn", "purchasePriceCents", "invoiceNumber", "warrantyUntil", "lampHours", "lampLifeHours", "notes"] as const;

/** Correção do cadastro: só o que mudou vai para o histórico, com o valor antigo e o novo. */
export function planEdit(
  asset: AssetState,
  fields: AssetFields,
  names: {
    currentCategoryName: string;
    newCategoryName: string;
    /** Etiqueta nova (já conferida), quando a correção põe ou troca a etiqueta. */
    newLabelCode: string | null;
    /** Nomes das equipes (atual e nova), para o histórico. */
    currentTeamName?: string | null;
    newTeamName?: string | null;
    /** Campos a mais das duas categorias (para os rótulos no histórico). */
    customFields?: readonly CustomFieldDef[];
    /** Nomes dos fornecedores da compra (atual e novo). */
    currentSupplierName?: string | null;
    newSupplierName?: string | null;
  },
): OperationResult<AssetPlan> {
  const changes: FieldChange[] = [];
  if (asset.categoryId !== fields.categoryId) changes.push({ field: "category", from: names.currentCategoryName, to: names.newCategoryName });
  if ((asset.responsibleEmail ?? null) !== (fields.responsibleEmail ?? null)) changes.push({ field: "responsible", from: asset.responsibleName || null, to: fields.responsibleName || null });
  if ((asset.teamId ?? null) !== (fields.teamId ?? null)) changes.push({ field: "team", from: names.currentTeamName ?? null, to: names.newTeamName ?? null });
  if ((asset.purchaseSupplierId ?? null) !== (fields.purchaseSupplierId ?? null)) changes.push({ field: "purchaseSupplier", from: names.currentSupplierName ?? null, to: names.newSupplierName ?? null });
  for (const field of EDITABLE_FIELDS) {
    const from = asset[field] ?? null;
    const to = fields[field] ?? null;
    if ((from === "" ? null : from) !== (to === "" ? null : to)) changes.push({ field, from: from === "" ? null : from, to: to === "" ? null : to });
  }
  changes.push(...customChanges(names.customFields ?? [], asset.customValues ?? {}, fields.customValues ?? {}));
  if (names.newLabelCode && names.newLabelCode !== asset.labelCode) changes.push({ field: "labelCode", from: asset.labelCode ?? null, to: names.newLabelCode });
  if (changes.length === 0) return failure("NOTHING_CHANGED", "Nada mudou.");
  const patch = { ...fields, ...(names.newLabelCode && names.newLabelCode !== asset.labelCode ? { labelCode: names.newLabelCode } : {}) };
  return ok({ patch, event: { type: "edited", data: { kind: "edited", changes }, laborCents: null } });
}

// ---------------------------------------------------------------------------------------------------------------
// Intervenção, local e situação

export type InterventionInput = {
  type?: unknown;
  description?: unknown;
  statusAfter?: unknown;
  /** Só para categoria que controla lâmpada. Vazio = não mexeu. */
  lampHours?: unknown;
  /** Já em centavos; NaN = inválido. Ignorado para quem não vê valores. */
  laborCents?: number | null;
};

const NO_MAINTENANCE = { maintenanceDueOn: null, maintenanceSupplierId: null, maintenanceNote: "" } as const;

/** O que está anotado da manutenção em aberto, ou null se não há nada. */
function maintenanceOf(asset: AssetState, supplierName: string | null): MaintenanceSnapshot | null {
  if (!asset.maintenanceDueOn && !asset.maintenanceSupplierId && !asset.maintenanceNote) return null;
  return { dueOn: asset.maintenanceDueOn, supplierId: asset.maintenanceSupplierId, supplierName, note: asset.maintenanceNote };
}

export type MaintenanceInput = { dueOn?: unknown; note?: unknown; supplier?: { id: string; name: string } | null };

function readMaintenance(input: MaintenanceInput | undefined): OperationResult<MaintenanceSnapshot> {
  const dueOn = parseIsoDay(input?.dueOn);
  if (dueOn === undefined) return failure("VALIDATION", "Data de retorno inválida.");
  return ok({ dueOn, supplierId: input?.supplier?.id ?? null, supplierName: input?.supplier?.name ?? null, note: cleanText(input?.note, 200) });
}

const sameMaintenance = (a: MaintenanceSnapshot | null, b: MaintenanceSnapshot): boolean => (a?.dueOn ?? null) === b.dueOn && (a?.supplierId ?? null) === b.supplierId && (a?.note ?? "") === b.note;

/**
 * Corrige os dados da manutenção em aberto (a peça atrasou, mudou a assistência) sem mudar a situação. Entra no
 * histórico como correção, com o antes e o depois.
 */
export function planMaintenanceUpdate(asset: AssetState, input: MaintenanceInput, currentSupplierName: string | null): OperationResult<AssetPlan> {
  if (!inMaintenance(asset.status)) return failure("NOT_IN_MAINTENANCE", "O equipamento não está em manutenção.");
  const next = readMaintenance(input);
  if (!next.success) return next;
  const before = maintenanceOf(asset, currentSupplierName);
  if (sameMaintenance(before, next.data)) return failure("NOTHING_CHANGED", "Nenhuma alteração para salvar.");
  const changes: FieldChange[] = [];
  if ((before?.dueOn ?? null) !== next.data.dueOn) changes.push({ field: "maintenanceDueOn", from: before?.dueOn ?? null, to: next.data.dueOn });
  if ((before?.supplierId ?? null) !== next.data.supplierId) changes.push({ field: "maintenanceSupplier", from: before?.supplierName ?? null, to: next.data.supplierName });
  if ((before?.note ?? "") !== next.data.note) changes.push({ field: "maintenanceNote", from: before?.note || null, to: next.data.note || null });
  return ok({
    patch: { maintenanceDueOn: next.data.dueOn, maintenanceSupplierId: next.data.supplierId, maintenanceNote: next.data.note },
    event: { type: "edited", laborCents: null, data: { kind: "edited", changes } },
  });
}

export function planIntervention(asset: AssetState, input: InterventionInput, context: { tracksLampHours: boolean; canSeeCosts: boolean; maintenanceSupplierName?: string | null }): OperationResult<AssetPlan> {
  if (asset.status === RETIRED) return failure("RETIRED", "Este equipamento foi baixado. Mude a situação antes de registrar uma intervenção.");
  if (!isInterventionType(input.type)) return failure("VALIDATION", "Escolha o tipo de intervenção.");
  const description = cleanLongText(input.description, 1000);
  if (description.length < 3) return failure("VALIDATION", "Conte em poucas palavras o que foi feito.");
  const statusAfter = input.statusAfter === undefined || input.statusAfter === null || input.statusAfter === "" ? asset.status : input.statusAfter;
  if (!isAssetStatus(statusAfter) || statusAfter === RETIRED) return failure("VALIDATION", "Situação inválida.");

  let laborCents: number | null = null;
  if (context.canSeeCosts) {
    laborCents = input.laborCents ?? null;
    if (laborCents !== null && (!Number.isInteger(laborCents) || laborCents < 0)) return failure("VALIDATION", "Valor da mão de obra inválido.");
  }

  let lampHoursAfter: number | null = null;
  if (context.tracksLampHours) {
    lampHoursAfter = parseInteger(input.lampHours, 0, 100_000);
    if (Number.isNaN(lampHoursAfter)) return failure("VALIDATION", "Horas de lâmpada inválidas.");
  }

  // Saiu da manutenção por aqui: o retorno previsto e a assistência deixam de valer (o estorno devolve).
  const before = !inMaintenance(statusAfter) ? maintenanceOf(asset, context.maintenanceSupplierName ?? null) : null;

  return ok({
    patch: { status: statusAfter, ...(lampHoursAfter !== null ? { lampHours: lampHoursAfter } : {}), ...(before ? NO_MAINTENANCE : {}) },
    event: {
      type: "intervention",
      laborCents,
      data: {
        kind: "intervention",
        interventionType: input.type,
        description,
        statusBefore: asset.status,
        statusAfter,
        lampHoursBefore: lampHoursAfter === null ? null : asset.lampHours,
        lampHoursAfter,
        ...(before ? { maintenanceBefore: before } : {}),
      },
    },
  });
}

export function planMove(asset: AssetState, from: { name: string }, to: { id: string; name: string } | null, reason: unknown): OperationResult<AssetPlan> {
  if (!to) return failure("VALIDATION", "Escolha o novo local.");
  if (to.id === asset.locationId) return failure("NOTHING_CHANGED", "O equipamento já está nesse local.");
  return ok({
    patch: { locationId: to.id },
    event: {
      type: "moved",
      laborCents: null,
      data: { kind: "moved", fromLocationId: asset.locationId, fromLocationName: from.name, toLocationId: to.id, toLocationName: to.name, reason: cleanText(reason, 200) },
    },
  });
}

/**
 * `maintenance`: retorno previsto, assistência e o que se aguarda, quando a nova situação é "em manutenção" ou
 * "aguardando peça" (em outra situação é ignorado, e o que estava anotado sai). `currentSupplierName`: o nome da
 * assistência anotada hoje, para o histórico.
 */
export function planStatusChange(asset: AssetState, status: unknown, reason: unknown, maintenance?: MaintenanceInput, currentSupplierName: string | null = null): OperationResult<AssetPlan> {
  if (!isAssetStatus(status)) return failure("VALIDATION", "Escolha a situação.");
  if (status === asset.status) return failure("NOTHING_CHANGED", `O equipamento já está "${STATUS_LABEL[asset.status]}".`);
  const cleanReason = cleanText(reason, 200);
  // Dar baixa tira o equipamento da lista do dia a dia: o motivo fica registrado.
  if (status === RETIRED && cleanReason.length < 3) return failure("VALIDATION", "Para dar baixa, informe o motivo.");
  const before = maintenanceOf(asset, currentSupplierName);
  const data: Extract<AssetEventData, { kind: "status_changed" }> = { kind: "status_changed", from: asset.status, to: status, reason: cleanReason };
  let patch: AssetPlan["patch"] = { status };
  if (inMaintenance(status)) {
    // Entre "em manutenção" e "aguardando peça" sem dados novos, o que estava anotado continua.
    const next = maintenance === undefined && inMaintenance(asset.status) ? ok(before ?? { dueOn: null, supplierId: null, supplierName: null, note: "" }) : readMaintenance(maintenance);
    if (!next.success) return next;
    if (!sameMaintenance(before, next.data)) {
      patch = { ...patch, maintenanceDueOn: next.data.dueOn, maintenanceSupplierId: next.data.supplierId, maintenanceNote: next.data.note };
      if (before) data.maintenanceBefore = before;
    }
    if (next.data.dueOn || next.data.supplierId || next.data.note) data.maintenance = next.data;
  } else if (before) {
    patch = { ...patch, ...NO_MAINTENANCE };
    data.maintenanceBefore = before;
  }
  return ok({ patch, event: { type: "status_changed", laborCents: null, data } });
}

// ---------------------------------------------------------------------------------------------------------------
// Empréstimo

export type LoanInput = { borrower?: unknown; dueOn?: unknown; note?: unknown };

/** Emprestar: com quem fica e, se combinado, até que dia. `today` = AAAA-MM-DD. */
export function planLoan(asset: AssetState, input: LoanInput, today: string): OperationResult<AssetPlan> {
  if (asset.status === RETIRED) return failure("RETIRED", "Este equipamento foi baixado e não pode ser emprestado.");
  if (asset.loanedTo) return failure("ALREADY_LENT", `Este equipamento já está emprestado para ${asset.loanedTo}. Registre a devolução antes.`);
  const borrower = cleanText(input.borrower, 80);
  if (borrower.length < 2) return failure("VALIDATION", "Informe para quem o equipamento foi emprestado.");
  const dueOn = parseIsoDay(input.dueOn);
  if (dueOn === undefined) return failure("VALIDATION", "Data de devolução inválida.");
  if (dueOn !== null && dueOn < today) return failure("VALIDATION", "A devolução não pode ser combinada para um dia que já passou.");
  return ok({
    patch: { loanedTo: borrower, loanDueOn: dueOn },
    event: { type: "lent", laborCents: null, data: { kind: "lent", borrower, dueOn, note: cleanText(input.note, 200) } },
  });
}

export function planReturn(asset: AssetState, note: unknown): OperationResult<AssetPlan> {
  if (!asset.loanedTo) return failure("NOT_LENT", "Este equipamento não está emprestado.");
  return ok({
    patch: { loanedTo: null, loanDueOn: null },
    event: { type: "returned", laborCents: null, data: { kind: "returned", borrower: asset.loanedTo, dueOn: asset.loanDueOn, note: cleanText(note, 200) } },
  });
}

/** "Emprestado para Ana até 10/12/2026". */
export function loanText(asset: Pick<AssetState, "loanedTo" | "loanDueOn">): string | null {
  if (!asset.loanedTo) return null;
  return asset.loanDueOn ? `${asset.loanedTo}, até ${formatDay(asset.loanDueOn)}` : `${asset.loanedTo}, sem data de devolução`;
}

// ---------------------------------------------------------------------------------------------------------------
// Estorno

/** Capacidade que desfaz o registro; null = este tipo não se estorna (ou já foi estornado). */
export function reversalCapability(event: Pick<AssetEventState, "type" | "reversedByEventId"> & { data?: AssetEventState["data"] }): Capability | null {
  // Veio de uma mescla de locais: só se desfaz desfazendo a mescla (o local de antes está desativado).
  if (event.data?.kind === "moved" && event.data.mergeId) return null;
  if (event.reversedByEventId) return null;
  if (event.type === "intervention") return "intervene";
  if (event.type === "moved" || event.type === "status_changed") return "move";
  if (event.type === "lent" || event.type === "returned") return "lend";
  return null;
}

/**
 * Desfaz um registro com outro registro. Local, situação e empréstimo só voltam se nada mudou depois; numa
 * intervenção, cada efeito (situação, horas de lâmpada) volta se ainda está como ela deixou.
 */
export function planReversal(asset: AssetState, event: AssetEventState, reason: unknown, can: (capability: Capability) => boolean): OperationResult<AssetPlan> {
  if (event.assetId !== asset.id) return failure("NOT_FOUND", "Registro não encontrado.");
  if (event.reversedByEventId) return failure("ALREADY_REVERSED", "Este registro já foi estornado.");
  if (event.data.kind === "moved" && event.data.mergeId) return failure("NOT_REVERSIBLE", "Esta mudança veio de uma mescla de locais. Para desfazer, desfaça a mescla na tela de locais.");
  const capability = reversalCapability(event);
  if (!capability) return failure("NOT_REVERSIBLE", "Este tipo de registro não se estorna.");
  if (!can(capability)) return failure("FORBIDDEN", "Você não tem liberação para estornar este registro.");

  const data = event.data;
  const patch: AssetPlan["patch"] = {};
  if (data.kind === "moved") {
    if (asset.locationId !== data.toLocationId) return failure("CHANGED_SINCE", "O equipamento já mudou de local depois disso. Registre uma nova movimentação.");
    patch.locationId = data.fromLocationId;
  } else if (data.kind === "status_changed") {
    if (asset.status !== data.to) return failure("CHANGED_SINCE", "A situação já mudou depois disso. Registre uma nova mudança.");
    patch.status = data.from;
    // A manutenção volta ao que era antes desta mudança (anotada, ou nada).
    if (data.maintenance || data.maintenanceBefore) Object.assign(patch, restoreMaintenance(data.maintenanceBefore));
  } else if (data.kind === "intervention") {
    if (asset.status === data.statusAfter) {
      patch.status = data.statusBefore;
      if (data.maintenanceBefore) Object.assign(patch, restoreMaintenance(data.maintenanceBefore));
    }
    if (data.lampHoursAfter !== null && asset.lampHours === data.lampHoursAfter) patch.lampHours = data.lampHoursBefore;
  } else if (data.kind === "lent") {
    if (asset.loanedTo !== data.borrower) return failure("CHANGED_SINCE", "Este empréstimo já foi devolvido. O estorno não se aplica mais.");
    patch.loanedTo = null;
    patch.loanDueOn = null;
  } else if (data.kind === "returned") {
    if (asset.loanedTo) return failure("CHANGED_SINCE", "O equipamento já foi emprestado de novo depois disso.");
    patch.loanedTo = data.borrower;
    patch.loanDueOn = data.dueOn;
  }

  return ok({
    patch,
    event: {
      type: "reversal",
      laborCents: null,
      data: { kind: "reversal", reversedType: event.type, reversedTitle: describeEvent(event.data, null, { canSeeCosts: false }).title, reversedAt: event.occurredAt, reason: cleanText(reason, 200) },
    },
  });
}

function restoreMaintenance(before: MaintenanceSnapshot | undefined): AssetPlan["patch"] {
  return before ? { maintenanceDueOn: before.dueOn, maintenanceSupplierId: before.supplierId, maintenanceNote: before.note } : { ...NO_MAINTENANCE };
}

export function isActiveStatus(status: AssetStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

/** Para apagar um equipamento, digita-se o número de patrimônio dele (com ou sem a pontuação). */
export function deleteConfirmationMatches(assetNumber: string, typed: unknown): boolean {
  const wanted = normalizeAssetNumber(assetNumber);
  return wanted.length > 0 && normalizeAssetNumber(typed) === wanted;
}
