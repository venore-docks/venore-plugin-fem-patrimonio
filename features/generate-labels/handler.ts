import "server-only";
import { randomInt } from "node:crypto";
import { requireSector } from "../../shared/access";
import { generateLabels, type GenerateLabelsResult } from "./service";

export async function generateLabelsHandler(input: { sector?: unknown; quantity?: unknown }): Promise<GenerateLabelsResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "generateLabels");
  if (!access.success) return access;
  return generateLabels(access.data, input.quantity, (exclusiveMax) => randomInt(exclusiveMax));
}
