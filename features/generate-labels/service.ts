import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { MAX_LABELS_PER_BATCH, isLabelPrefix, nextSequenceCodes } from "../../shared/rules/labels";
import { parseInteger } from "../../shared/rules/text";
import { inTransaction } from "../../shared/stores/unit-of-work";

export type GenerateLabelsResult = OperationResult<{ batchId: number; codes: string[] }>;

// Um lote de etiquetas livres de uma categoria do setor, para imprimir e colar. O código é o prefixo da categoria
// (definido pelo administrador do setor) e a sequência: o lote continua de onde o anterior parou. A categoria fica
// travada enquanto o lote é gravado, para dois lotes não tirarem a mesma faixa.
export async function generateLabels(access: SectorAccess, input: { categoryId: unknown; quantity: unknown }): Promise<GenerateLabelsResult> {
  const quantity = parseInteger(input.quantity, 1, MAX_LABELS_PER_BATCH);
  if (quantity === null || Number.isNaN(quantity)) return failure("VALIDATION", `Entre 1 e ${MAX_LABELS_PER_BATCH} etiquetas por lote.`);

  return inTransaction(async (unit) => {
    const category = await unit.lockCategory(String(input.categoryId ?? ""));
    if (!category || category.sectorId !== access.sector.id || !category.active) return failure("VALIDATION", "Escolha a categoria das etiquetas.");
    const prefix = category.labelPrefix ?? "";
    if (!isLabelPrefix(prefix)) return failure("NO_PREFIX", `A categoria ${category.name} ainda não tem prefixo de etiqueta. O administrador do setor define em Gestão.`);

    const codes = nextSequenceCodes(prefix, await unit.labelCodesWithPrefix(prefix), quantity);
    if (!codes) return failure("SEQUENCE_END", `A sequência ${prefix} não tem mais ${quantity} códigos livres.`);
    return ok({ batchId: await unit.insertLabelBatch(access.sector.id, category.id, access.viewer, codes), codes });
  });
}
