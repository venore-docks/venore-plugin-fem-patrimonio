import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { requireSector } from "../../shared/access";
import { getCatalog, saveCategory, saveCategoryFields, type Catalog, type SaveCategoryInput } from "./service";

// Ler os cadastros de apoio: todo mundo do setor precisa deles nos formulários e filtros.
export async function getCatalogHandler(sector: string): Promise<OperationResult<Catalog>> {
  const access = await requireSector({ slug: sector });
  if (!access.success) return access;
  return getCatalog(access.data);
}

export async function saveCategoryHandler(input: SaveCategoryInput & { sector?: unknown }): Promise<OperationResult<{ id: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return saveCategory(access.data, { ...input, id: input.id ? String(input.id) : null });
}

export async function saveCategoryFieldsHandler(input: { sector?: unknown; categoryId?: unknown; fields?: unknown }): Promise<OperationResult<{ id: string; fields: number }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return saveCategoryFields(access.data, { categoryId: String(input.categoryId ?? ""), fields: input.fields });
}
