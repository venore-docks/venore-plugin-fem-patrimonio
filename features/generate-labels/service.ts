import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { MAX_LABELS_PER_BATCH, drawLabelCodes } from "../../shared/rules/labels";
import { parseInteger } from "../../shared/rules/text";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type GenerateLabelsResult = OperationResult<{ batchId: number; codes: string[] }>;

const MAX_DRAWS = 10;

// Um lote de etiquetas livres do setor, para imprimir e colar. Cada código é sorteado e conferido contra os que já
// existem (em qualquer setor: o código é único no portal).
export async function generateLabels(access: SectorAccess, rawQuantity: unknown, randomIndex: (exclusiveMax: number) => number): Promise<GenerateLabelsResult> {
  const quantity = parseInteger(rawQuantity, 1, MAX_LABELS_PER_BATCH);
  if (quantity === null || Number.isNaN(quantity)) return failure("VALIDATION", `Entre 1 e ${MAX_LABELS_PER_BATCH} etiquetas por lote.`);

  return inTransaction(async (unit) => {
    const taken = new Set<string>();
    for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
      const codes = drawLabelCodes(quantity, taken, randomIndex);
      const existing = await unit.takenLabelCodes(codes);
      if (existing.length === 0) return ok({ batchId: await unit.insertLabelBatch(access.sector.id, access.viewer, codes), codes });
      for (const code of existing) taken.add(code);
    }
    return failure("RETRY", "Não foi possível sortear códigos novos. Tente de novo.");
  });
}
