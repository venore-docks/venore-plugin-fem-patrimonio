import type { OperationResult } from "@venore/plugin-sdk";
import type { StockItemFields, StockItemState, StockMovementState, StockMovementType, StockPlan } from "../../contracts/types";
import { failure, ok } from "../results";
import { formatCents } from "./money";
import { cleanLongText, cleanText, parseInteger } from "./text";

// Regras do estoque. Puras: sem banco e sem sessão. O item tem um saldo; cada entrada, saída ou ajuste é decidido aqui
// a partir do saldo atual (lido com a linha travada) e vira um StockPlan: o registro que entra no histórico e o saldo
// que fica. Nada se apaga: o que saiu errado se desfaz com um estorno, que é outro registro.

export const MAX_STOCK_QUANTITY = 1_000_000;

export type StockItemInput = { code?: unknown; name?: unknown; unit?: unknown; minQuantity?: unknown; notes?: unknown };

/** Lê e valida o cadastro de um item. O local (opcional) é conferido pelo service, que conhece os locais. */
export function parseStockItemFields(input: StockItemInput, locationId: string | null): OperationResult<StockItemFields> {
  const name = cleanText(input.name, 120);
  if (name.length < 2) return failure("VALIDATION", "Informe o nome do item.");
  const unit = cleanText(input.unit, 12) || "un";
  const minQuantity = parseInteger(input.minQuantity, 0, MAX_STOCK_QUANTITY) ?? 0;
  if (Number.isNaN(minQuantity)) return failure("VALIDATION", "Estoque mínimo inválido.");
  return ok({ code: cleanText(input.code, 40), name, unit, locationId, minQuantity, notes: cleanLongText(input.notes, 1000) });
}

/** O que pede ação num item: acabou ou está no mínimo. null = em dia. */
export function stockWarning(item: { quantity: number; minQuantity: number; active: boolean }): string | null {
  if (!item.active) return null;
  if (item.quantity === 0) return "Sem estoque";
  if (item.minQuantity > 0 && item.quantity <= item.minQuantity) return `No mínimo (${item.quantity} de ${item.minQuantity})`;
  return null;
}

export type StockMovementInput = {
  type?: unknown;
  /** Entrada e saída: quanto entrou ou saiu. Ajuste: quanto foi CONTADO na prateleira. */
  quantity?: unknown;
  /** Só na entrada, de quem vê valores. Já em centavos; NaN = inválido. */
  unitCostCents?: number | null;
  /** Entrada: de onde veio (fornecedor, gráfica). Saída: quem retirou ou para onde foi. */
  counterpart?: unknown;
  note?: unknown;
};

export function planStockMovement(item: StockItemState, input: StockMovementInput, context: { canSeeCosts: boolean }): OperationResult<StockPlan> {
  if (!item.active) return failure("INACTIVE", "Este item está desativado. Reative antes de movimentar.");
  if (input.type !== "in" && input.type !== "out" && input.type !== "adjust") return failure("VALIDATION", "Escolha entrada, saída ou ajuste.");
  const counterpart = cleanText(input.counterpart, 120);
  const note = cleanText(input.note, 200);

  if (input.type === "adjust") {
    const counted = parseInteger(input.quantity, 0, MAX_STOCK_QUANTITY);
    if (counted === null || Number.isNaN(counted)) return failure("VALIDATION", "Informe a quantidade contada.");
    if (counted === item.quantity) return failure("NOTHING_CHANGED", "A contagem bate com o estoque. Nada a ajustar.");
    if (note.length < 3) return failure("VALIDATION", "Informe o motivo do ajuste.");
    return ok({ type: "adjust", delta: counted - item.quantity, balanceAfter: counted, unitCostCents: null, counterpart: "", note });
  }

  const quantity = parseInteger(input.quantity, 1, MAX_STOCK_QUANTITY);
  if (quantity === null || Number.isNaN(quantity)) return failure("VALIDATION", "Informe a quantidade.");

  if (input.type === "out") {
    if (quantity > item.quantity) return failure("INSUFFICIENT", item.quantity === 0 ? "Não há estoque deste item." : `Só há ${item.quantity} em estoque.`);
    if (counterpart.length < 2) return failure("VALIDATION", "Informe quem retirou ou para onde foi.");
    return ok({ type: "out", delta: -quantity, balanceAfter: item.quantity - quantity, unitCostCents: null, counterpart, note });
  }

  if (item.quantity + quantity > MAX_STOCK_QUANTITY) return failure("VALIDATION", "Quantidade acima do limite.");
  let unitCostCents: number | null = null;
  if (context.canSeeCosts) {
    unitCostCents = input.unitCostCents ?? null;
    if (unitCostCents !== null && (!Number.isInteger(unitCostCents) || unitCostCents < 0)) return failure("VALIDATION", "Custo unitário inválido.");
  }
  return ok({ type: "in", delta: quantity, balanceAfter: item.quantity + quantity, unitCostCents, counterpart, note });
}

/** Desfaz uma movimentação com outra. Não desfaz se o saldo ficaria negativo (o que entrou já saiu). */
export function planStockReversal(item: StockItemState, movement: StockMovementState, reason: unknown): OperationResult<StockPlan> {
  if (movement.itemId !== item.id) return failure("NOT_FOUND", "Registro não encontrado.");
  if (movement.reversedByMovementId) return failure("ALREADY_REVERSED", "Este registro já foi estornado.");
  if (movement.type === "reversal") return failure("NOT_REVERSIBLE", "Um estorno não se estorna.");
  const balanceAfter = item.quantity - movement.delta;
  if (balanceAfter < 0) return failure("CHANGED_SINCE", "Parte desta entrada já saiu do estoque. Registre um ajuste em vez de estornar.");
  return ok({ type: "reversal", delta: -movement.delta, balanceAfter, unitCostCents: null, counterpart: "", note: cleanText(reason, 200) });
}

const TITLE: Record<StockMovementType, string> = { in: "Entrada", out: "Saída", adjust: "Ajuste de contagem", reversal: "Estorno" };

type Described = { type: StockMovementType; delta: number; unitCostCents: number | null; counterpart: string; note: string };

/** Como uma movimentação aparece na tela, já sem o custo para quem não vê valores. */
export function describeMovement(movement: Described, unit: string, viewer: { canSeeCosts: boolean }): { title: string; lines: string[] } {
  const amount = `${Math.abs(movement.delta)} ${unit}`;
  const sign = movement.delta >= 0 ? "+" : "−";
  const lines: string[] = [];
  if (movement.counterpart) lines.push(movement.type === "in" ? `Origem: ${movement.counterpart}` : `Para: ${movement.counterpart}`);
  if (viewer.canSeeCosts && movement.type === "in" && movement.unitCostCents !== null) {
    lines.push(`Custo: ${formatCents(movement.unitCostCents)} por ${unit} · total ${formatCents(movement.unitCostCents * movement.delta)}`);
  }
  if (movement.note) lines.push(movement.note);
  return { title: `${TITLE[movement.type]}: ${sign}${amount}`, lines };
}
