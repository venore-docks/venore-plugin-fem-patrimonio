import "server-only";
import { requireSector } from "../../shared/access";
import { deleteFreeLabels, type DeleteLabelsResult } from "./service";

export async function deleteFreeLabelsHandler(input: { sector?: unknown; batchId?: unknown }): Promise<DeleteLabelsResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return deleteFreeLabels(access.data, input.batchId);
}
