import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelBatchDetail, LabelBatchSummary } from "../../contracts/types";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { getLabelBatch, listLabelBatches } from "./service";

export async function listLabelBatchesHandler(): Promise<OperationResult<LabelBatchSummary[]>> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.labelsGenerate);
  if (!access.success) return access;
  return listLabelBatches();
}

export async function getLabelBatchHandler(batchId: unknown): Promise<OperationResult<LabelBatchDetail>> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.labelsGenerate);
  if (!access.success) return access;
  return getLabelBatch(Number(batchId));
}
