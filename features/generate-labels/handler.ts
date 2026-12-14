import "server-only";
import { randomInt } from "node:crypto";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { generateLabels, type GenerateLabelsResult } from "./service";

export async function generateLabelsHandler(input: { quantity?: unknown }): Promise<GenerateLabelsResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.labelsGenerate);
  if (!access.success) return access;
  return generateLabels(access.data.viewer, input.quantity, (exclusiveMax) => randomInt(exclusiveMax));
}
