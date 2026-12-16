import { INTERVENTION_LABEL, STATUS_LABEL, type AssetCosts, type AssetEventData, type AssetEventState, type FieldChange } from "../../contracts/types";
import { formatDay, formatWhen } from "../dates";
import { formatLabelCode } from "./labels";
import { formatCents } from "./money";

// Como cada registro do histórico aparece na tela. Puro. O texto é montado no servidor, já sem o que a pessoa não
// pode ver (valores), para nada disso chegar ao navegador.

export type EventDescription = { title: string; lines: string[] };

const FIELD_LABEL: Record<string, string> = {
  assetNumber: "Patrimônio",
  legacyTag: "Etiqueta patrimonial antiga",
  category: "Categoria",
  brand: "Marca",
  model: "Modelo",
  serial: "Número de série",
  custodianName: "Quem usa",
  responsible: "Responsável",
  team: "Equipe responsável",
  acquiredOn: "Aquisição",
  purchasePriceCents: "Valor pago",
  purchaseSupplier: "Fornecedor",
  invoiceNumber: "Nota fiscal",
  maintenanceDueOn: "Retorno previsto",
  maintenanceSupplier: "Assistência",
  maintenanceNote: "Aguardando",
  warrantyUntil: "Garantia até",
  lampHours: "Horas de lâmpada",
  lampLifeHours: "Vida útil da lâmpada",
  notes: "Observações",
  labelCode: "Etiqueta",
};

function changeLine(change: FieldChange, canSeeCosts: boolean): string {
  const label = change.label ?? FIELD_LABEL[change.field] ?? change.field;
  if (change.field === "purchasePriceCents") {
    if (!canSeeCosts) return `${label}: alterado`;
    return `${label}: ${formatCents(change.from as number | null)} → ${formatCents(change.to as number | null)}`;
  }
  const show = (value: string | number | null): string => {
    if (value === null || value === "") return "—";
    if (change.field === "acquiredOn" || change.field === "warrantyUntil" || change.field === "maintenanceDueOn") return formatDay(String(value));
    if (change.field === "labelCode") return formatLabelCode(String(value));
    return String(value);
  };
  return `${label}: ${show(change.from)} → ${show(change.to)}`;
}

/** "Retorno previsto para 20/03/2026 · Assistência TecnoFix · aguardando placa". */
export function maintenanceLine(maintenance: { dueOn: string | null; supplierName: string | null; note: string }): string {
  return [maintenance.dueOn ? `Retorno previsto para ${formatDay(maintenance.dueOn)}` : null, maintenance.supplierName ? `Assistência ${maintenance.supplierName}` : null, maintenance.note].filter(Boolean).join(" · ");
}

export function describeEvent(data: AssetEventData, laborCents: number | null, viewer: { canSeeCosts: boolean }, now: Date = new Date()): EventDescription {
  switch (data.kind) {
    case "registered":
      return {
        title: "Cadastrado",
        lines: [`${data.locationName} · ${STATUS_LABEL[data.status]}${data.labelCode ? ` · etiqueta ${formatLabelCode(data.labelCode)}` : ""}`],
      };
    case "intervention": {
      const lines = [data.description];
      if (data.statusBefore !== data.statusAfter) lines.push(`Situação: ${STATUS_LABEL[data.statusBefore]} → ${STATUS_LABEL[data.statusAfter]}`);
      if (data.lampHoursAfter !== null) lines.push(`Lâmpada: ${data.lampHoursBefore ?? "?"} → ${data.lampHoursAfter} h`);
      if (viewer.canSeeCosts && laborCents) lines.push(`Mão de obra: ${formatCents(laborCents)}`);
      return { title: `Intervenção: ${INTERVENTION_LABEL[data.interventionType]}`, lines };
    }
    case "moved":
      return { title: "Mudou de local", lines: [`${data.fromLocationName} → ${data.toLocationName}`, data.reason].filter(Boolean) };
    case "status_changed":
      return { title: `Situação: ${STATUS_LABEL[data.from]} → ${STATUS_LABEL[data.to]}`, lines: [data.reason, ...(data.maintenance ? [maintenanceLine(data.maintenance)] : [])].filter(Boolean) };
    case "edited":
      return { title: "Cadastro corrigido", lines: data.changes.map((change) => changeLine(change, viewer.canSeeCosts)) };
    case "lent":
      return { title: `Emprestado para ${data.borrower}`, lines: [data.dueOn ? `Devolução combinada para ${formatDay(data.dueOn)}` : "Sem data de devolução", data.note].filter(Boolean) };
    case "returned":
      return { title: `Devolvido por ${data.borrower}`, lines: [data.note].filter(Boolean) };
    case "reversal":
      return { title: "Estorno", lines: [`Desfez: ${data.reversedTitle}, de ${formatWhen(data.reversedAt, now)}`, data.reason].filter(Boolean) };
  }
}

/** Compra + mão de obra das intervenções que não foram estornadas. */
export function assetCosts(purchaseCents: number | null, events: Pick<AssetEventState, "type" | "laborCents" | "reversedByEventId">[]): AssetCosts {
  let laborCents = 0;
  for (const event of events) {
    if (event.type === "intervention" && !event.reversedByEventId) laborCents += event.laborCents ?? 0;
  }
  return { purchaseCents, laborCents, totalCents: (purchaseCents ?? 0) + laborCents };
}
