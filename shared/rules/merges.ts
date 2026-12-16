import type { AssetEventData } from "../../contracts/types";
import { failure, ok } from "../results";
import type { OperationResult } from "@venore/plugin-sdk";

// Mescla de locais: o local de origem (um duplicado, como "Sala 01" ao lado de "Sala 1") deixa de existir nas escolhas
// e tudo o que estava nele vai para o destino. Puro. Cada equipamento movido ganha um registro "moved" com o `mergeId`,
// que só se desfaz desfazendo a mescla inteira (o equipamento não pode voltar sozinho para um local inativo).

export const MERGE_REASON = "Mescla de locais";

type MergeSide = { id: string; active: boolean };

/** A mescla pode ser feita? A origem pode já estar inativa (para levar o que ainda sobrou nela). */
export function mergeProblem(from: MergeSide | null, to: MergeSide | null): OperationResult<null> {
  if (!from) return failure("NOT_FOUND", "Local de origem não encontrado.");
  if (!to) return failure("NOT_FOUND", "Local de destino não encontrado.");
  if (from.id === to.id) return failure("VALIDATION", "Escolha dois locais diferentes.");
  if (!to.active) return failure("VALIDATION", "O local de destino está desativado. Reative-o ou escolha outro.");
  return ok(null);
}

/** O registro que entra no histórico de cada equipamento movido pela mescla. */
export function mergeMoveData(from: { id: string; label: string }, to: { id: string; label: string }, mergeId: string): AssetEventData {
  return { kind: "moved", fromLocationId: from.id, fromLocationName: from.label, toLocationId: to.id, toLocationName: to.label, reason: MERGE_REASON, mergeId };
}

/** O estorno de um registro da mescla, no histórico do equipamento. */
export function mergeReversalData(original: { occurredAt: string }, from: string, to: string, reason: string): AssetEventData {
  return { kind: "reversal", reversedType: "moved", reversedTitle: `Mudou de local (${MERGE_REASON.toLowerCase()}): ${from} → ${to}`, reversedAt: original.occurredAt, reason };
}
