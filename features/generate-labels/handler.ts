import "server-only";
import { requireSector } from "../../shared/access";
import { generateLabels, type GenerateLabelsResult } from "./service";

export async function generateLabelsHandler(input: { sector?: unknown; categoryId?: unknown; quantity?: unknown }): Promise<GenerateLabelsResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "generateLabels");
  if (!access.success) return access;
  return generateLabels(access.data, { categoryId: input.categoryId, quantity: input.quantity });
}
