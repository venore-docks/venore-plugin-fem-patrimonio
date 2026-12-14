import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelBatchDetail, LabelBatchSummary } from "../../contracts/types";
import { failure, ok } from "../../shared/results";
import { findBatch, listBatchLabels, listBatches } from "../../shared/stores/label-store";

export async function listLabelBatches(): Promise<OperationResult<LabelBatchSummary[]>> {
  const batches = await listBatches();
  return ok(batches.map((batch) => ({ id: batch.id, createdAt: batch.createdAt.toISOString(), createdByName: batch.createdByName, total: batch.total, free: batch.free })));
}

// As etiquetas de um lote, para a folha de impressão. Quem imprime etiquetas vê só a que item cada uma já foi ligada
// (o patrimônio), nada mais do item.
export async function getLabelBatch(batchId: number): Promise<OperationResult<LabelBatchDetail>> {
  const batch = Number.isInteger(batchId) && batchId > 0 ? await findBatch(batchId) : null;
  if (!batch) return failure("NOT_FOUND", "Lote não encontrado.");
  const labels = await listBatchLabels(batch.id);
  return ok({
    id: batch.id,
    createdAt: batch.createdAt.toISOString(),
    createdByName: batch.createdByName,
    labels: labels.map((label) => ({ code: label.code, targetLabel: label.targetType ? (label.assetNumber ?? "Em uso") : null })),
  });
}
