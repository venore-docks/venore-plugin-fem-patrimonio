import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelBatchDetail, LabelBatchSummary } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { findBatch, findBatchCategoryName, listBatchLabels, listBatches } from "../../shared/stores/label-store";
import { formatLabelCode } from "../../shared/rules/labels";
import { formatAssetNumber } from "../../shared/rules/asset-number";

export async function listLabelBatches(access: SectorAccess): Promise<OperationResult<LabelBatchSummary[]>> {
  const batches = await listBatches(access.sector.id);
  return ok(
    batches.map((batch) => ({
      id: batch.id,
      createdAt: batch.createdAt.toISOString(),
      createdByName: batch.createdByName,
      total: batch.total,
      free: batch.free,
      categoryName: batch.categoryName,
      // A faixa só faz sentido no lote em sequência (o de categoria).
      range: batch.categoryId && batch.firstCode && batch.lastCode ? (batch.firstCode === batch.lastCode ? formatLabelCode(batch.firstCode) : `${formatLabelCode(batch.firstCode)} a ${formatLabelCode(batch.lastCode)}`) : null,
    })),
  );
}

// As etiquetas de um lote do setor, para a folha de impressão. Quem imprime etiquetas vê só a que item cada uma já
// foi ligada (o patrimônio), nada mais do item.
export async function getLabelBatch(access: SectorAccess, batchId: number): Promise<OperationResult<LabelBatchDetail>> {
  const batch = Number.isInteger(batchId) && batchId > 0 ? await findBatch(batchId) : null;
  if (!batch || batch.sectorId !== access.sector.id) return failure("NOT_FOUND", "Lote não encontrado.");
  const [labels, categoryName] = await Promise.all([listBatchLabels(batch.id), findBatchCategoryName(batch)]);
  return ok({
    id: batch.id,
    sectorId: batch.sectorId,
    categoryName,
    createdAt: batch.createdAt.toISOString(),
    createdByName: batch.createdByName,
    labels: labels.map((label) => {
      const assetNumber = label.targetType && label.assetNumber ? formatAssetNumber(label.assetNumber) : null;
      return { code: label.code, targetLabel: label.targetType ? (assetNumber ?? "Em uso") : null, assetNumber };
    }),
  });
}
