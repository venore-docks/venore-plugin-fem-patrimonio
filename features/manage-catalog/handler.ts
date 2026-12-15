import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { requireSector } from "../../shared/access";
import { getCatalog, saveCategory, saveLocation, type Catalog, type SaveCategoryInput, type SaveLocationInput } from "./service";

// Ler os cadastros de apoio: todo mundo do setor precisa deles nos formulários e filtros.
export async function getCatalogHandler(sector: string): Promise<OperationResult<Catalog>> {
  const access = await requireSector({ slug: sector });
  if (!access.success) return access;
  return getCatalog(access.data);
}

// Os locais são da instituição toda: qualquer administrador de setor os cadastra e corrige.
export async function saveLocationHandler(input: SaveLocationInput & { sector?: unknown }): Promise<OperationResult<{ id: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return saveLocation({ ...input, id: input.id ? String(input.id) : null });
}

export async function saveCategoryHandler(input: SaveCategoryInput & { sector?: unknown }): Promise<OperationResult<{ id: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return saveCategory(access.data, { ...input, id: input.id ? String(input.id) : null });
}
