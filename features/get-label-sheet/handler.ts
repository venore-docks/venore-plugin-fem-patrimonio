import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelBatchDetail, LabelBatchSummary } from "../../contracts/types";
import { requireSector, type SectorAccess } from "../../shared/access";
import { findBatch } from "../../shared/stores/label-store";
import { getLabelBatch, listLabelBatches } from "./service";

export async function listLabelBatchesHandler(sector: string): Promise<OperationResult<LabelBatchSummary[]>> {
  const access = await requireSector({ slug: sector }, "generateLabels");
  if (!access.success) return access;
  return listLabelBatches(access.data);
}

/** O número do lote é único no portal; o setor sai do próprio lote. Devolve também o setor, para a tela montar os endereços. */
export async function getLabelBatchHandler(batchId: unknown): Promise<OperationResult<{ batch: LabelBatchDetail; access: SectorAccess }>> {
  const id = Number(batchId);
  const batch = Number.isInteger(id) && id > 0 ? await findBatch(id) : null;
  const access = await requireSector({ id: batch?.sectorId ?? null }, "generateLabels", "Lote não encontrado.");
  if (!access.success) return access;
  const result = await getLabelBatch(access.data, id);
  return result.success ? { success: true, data: { batch: result.data, access: access.data } } : result;
}
