import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { getCatalog, saveCategory, saveLocation, type Catalog, type SaveCategoryInput, type SaveLocationInput } from "./service";

// Ler os cadastros de apoio: quem vê ou cadastra equipamentos precisa deles nos formulários e filtros.
export async function getCatalogHandler(): Promise<OperationResult<Catalog>> {
  const access = await requireAccess([PATRIMONIO_PERMISSIONS.assetsView, PATRIMONIO_PERMISSIONS.assetsRegister, PATRIMONIO_PERMISSIONS.settingsManage]);
  if (!access.success) return access;
  return getCatalog();
}

export async function saveLocationHandler(input: SaveLocationInput): Promise<OperationResult<{ id: string }>> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.settingsManage);
  if (!access.success) return access;
  return saveLocation({ ...input, id: input.id ? String(input.id) : null });
}

export async function saveCategoryHandler(input: SaveCategoryInput): Promise<OperationResult<{ id: string }>> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.settingsManage);
  if (!access.success) return access;
  return saveCategory({ ...input, id: input.id ? String(input.id) : null });
}
