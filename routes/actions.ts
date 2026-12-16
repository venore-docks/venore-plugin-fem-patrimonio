"use server";

import { isPluginActive, type OperationResult } from "@venore/plugin-sdk";
import type { ImportPreview, InventoryScan, Person } from "../contracts/types";
import { closeInventoryHandler, scanInventoryHandler, startInventoryHandler, unmarkInventoryItemHandler } from "../features/inventory/handler";
import { addAssetLinkHandler, removeAssetLinkHandler } from "../features/link-assets/handler";
import { changeAssetStatusHandler } from "../features/change-asset-status/handler";
import { editAssetHandler, type EditAssetForm } from "../features/edit-asset/handler";
import { generateLabelsHandler } from "../features/generate-labels/handler";
import { lendAssetHandler, returnAssetHandler } from "../features/lend-asset/handler";
import { confirmImportHandler, previewImportHandler } from "../features/import-assets/handler";
import { linkLabelHandler } from "../features/link-label/handler";
import { saveCategoryFieldsHandler, saveCategoryHandler } from "../features/manage-catalog/handler";
import {
  addPlaceAdminHandler,
  mergeLocationsHandler,
  removePlaceAdminHandler,
  reverseMergeHandler,
  saveAreaHandler,
  saveLocationHandler,
  saveUnitHandler,
} from "../features/manage-places/handler";
import { removeAgentHandler, saveAgentHandler } from "../features/manage-members/handler";
import { searchPeopleHandler } from "../features/search-people/handler";
import { saveSupplierHandler } from "../features/manage-suppliers/handler";
import { saveBadgeSettingsHandler, saveLabelLogoHandler, saveLabelLogoMediaHandler } from "../features/manage-display/handler";
import { addTeamMemberHandler, removeTeamMemberHandler, saveTeamHandler } from "../features/manage-teams/handler";
import { updateMaintenanceHandler } from "../features/update-maintenance/handler";
import { acceptTermHandler } from "../features/my-assets/handler";
import { addSectorAdminHandler, removeSectorAdminHandler, saveSectorHandler } from "../features/manage-sectors/handler";
import { moveAssetHandler } from "../features/move-asset/handler";
import { moveStockHandler, type StockMovementForm } from "../features/move-stock/handler";
import { registerAssetHandler, type RegisterAssetForm } from "../features/register-asset/handler";
import { registerInterventionHandler, type InterventionForm } from "../features/register-intervention/handler";
import { reverseAssetEventHandler } from "../features/reverse-asset-event/handler";
import { reverseStockMovementHandler } from "../features/reverse-stock-movement/handler";
import { deleteAssetHandler } from "../features/delete-asset/handler";
import { deleteCategoryHandler, deletePlaceHandler } from "../features/delete-records/handler";
import { deleteFreeLabelsHandler } from "../features/delete-labels/handler";
import { editStockItemHandler, registerStockItemHandler, type EditStockItemForm, type RegisterStockItemForm } from "../features/save-stock-item/handler";

// Ações das telas do Patrimônio. Toda regra e autorização ficam no handler (requireSector / requirePlatformAdmin);
// aqui só o formato para o navegador. A tela chama router.refresh() depois.
export type PatrimonioActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(work: () => Promise<OperationResult<T>>): Promise<PatrimonioActionResult<T>> {
  if (!(await isPluginActive("patrimonio"))) return { ok: false, error: "O plugin Patrimônio está desabilitado." };
  const result = await work();
  return result.success ? { ok: true, data: result.data } : { ok: false, error: result.error.message };
}

type Changed = PatrimonioActionResult<{ assetId: string; eventId: string }>;

// Equipamentos
export async function registerAssetAction(input: RegisterAssetForm): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => registerAssetHandler(input));
}

export async function editAssetAction(input: EditAssetForm): Promise<PatrimonioActionResult<{ assetId: string; changes: number }>> {
  return run(() => editAssetHandler(input));
}

export async function linkLabelAction(input: { assetId: string; labelCode: string }): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => linkLabelHandler(input));
}

export async function registerInterventionAction(input: InterventionForm): Promise<Changed> {
  return run(() => registerInterventionHandler(input));
}

export async function moveAssetAction(input: { assetId: string; locationId: string; reason: string }): Promise<Changed> {
  return run(() => moveAssetHandler(input));
}

export async function updateMaintenanceAction(input: { assetId: string; dueOn: string; supplierId: string; note: string }): Promise<Changed> {
  return run(() => updateMaintenanceHandler(input));
}

export async function changeAssetStatusAction(input: { assetId: string; status: string; reason: string; maintenanceDueOn?: string; maintenanceSupplierId?: string; maintenanceNote?: string }): Promise<Changed> {
  return run(() => changeAssetStatusHandler(input));
}

export async function deleteAssetAction(input: { assetId: string; confirmation: string }): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => deleteAssetHandler(input));
}

export async function lendAssetAction(input: { assetId: string; borrower: string; dueOn: string; note: string }): Promise<Changed> {
  return run(() => lendAssetHandler(input));
}

export async function returnAssetAction(input: { assetId: string; note: string }): Promise<Changed> {
  return run(() => returnAssetHandler(input));
}

export async function reverseAssetEventAction(input: { eventId: string; reason?: string }): Promise<Changed> {
  return run(() => reverseAssetEventHandler(input));
}

export async function generateLabelsAction(input: { sector: string; categoryId: string; quantity: string }): Promise<PatrimonioActionResult<{ batchId: number; codes: string[] }>> {
  return run(() => generateLabelsHandler(input));
}

// Estoque
export async function registerStockItemAction(input: RegisterStockItemForm): Promise<PatrimonioActionResult<{ itemId: string }>> {
  return run(() => registerStockItemHandler(input));
}

export async function editStockItemAction(input: EditStockItemForm): Promise<PatrimonioActionResult<{ itemId: string }>> {
  return run(() => editStockItemHandler(input));
}

export async function moveStockAction(input: StockMovementForm): Promise<PatrimonioActionResult<{ itemId: string; movementId: string; balance: number }>> {
  return run(() => moveStockHandler(input));
}

export async function reverseStockMovementAction(input: { movementId: string; reason?: string }): Promise<PatrimonioActionResult<{ itemId: string; movementId: string }>> {
  return run(() => reverseStockMovementHandler(input));
}

// Locais da instituição (/patrimonio/locais)
export async function saveLocationAction(input: { id?: string; name: string; unitId?: string; areaId?: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveLocationHandler(input));
}

/** Apaga local, unidade, bloco ou fornecedor que nunca foi usado. */
export async function deletePlaceAction(input: { kind: "unit" | "area" | "location" | "supplier"; id: string }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => deletePlaceHandler(input));
}

export async function deleteCategoryAction(input: { sector: string; categoryId: string }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => deleteCategoryHandler(input));
}

export async function deleteFreeLabelsAction(input: { sector: string; batchId: number }): Promise<PatrimonioActionResult<{ deleted: number; batchDeleted: boolean }>> {
  return run(() => deleteFreeLabelsHandler(input));
}

export async function saveUnitAction(input: { id?: string; name: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveUnitHandler(input));
}

export async function saveAreaAction(input: { id?: string; name: string; unitId?: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveAreaHandler(input));
}

export async function mergeLocationsAction(input: { fromId: string; toId: string }): Promise<PatrimonioActionResult<{ mergeId: string; assets: number; stockItems: number }>> {
  return run(() => mergeLocationsHandler(input));
}

export async function reverseMergeAction(input: { mergeId: string; reason?: string }): Promise<PatrimonioActionResult<{ mergeId: string; assets: number; stockItems: number; skipped: number }>> {
  return run(() => reverseMergeHandler(input));
}

// Gestão do setor (administrador do setor)

export async function saveCategoryAction(input: { sector: string; id?: string; name: string; labelPrefix?: string; tracksLampHours?: boolean; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveCategoryHandler(input));
}

export async function saveCategoryFieldsAction(input: { sector: string; categoryId: string; fields: { key?: string; label: string; type: string; required: boolean; options: string[] }[] }): Promise<PatrimonioActionResult<{ id: string; fields: number }>> {
  return run(() => saveCategoryFieldsHandler(input));
}

export async function saveAgentAction(input: { sector: string; email: string; grants: string[] }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => saveAgentHandler(input));
}

export async function removeAgentAction(input: { sector: string; email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => removeAgentHandler(input));
}

// Pessoas do portal por nome ou e-mail (o campo de escolher pessoa das telas de administração e o responsável)
export async function searchPeopleAction(input: { query: string }): Promise<PatrimonioActionResult<Person[]>> {
  return run(() => searchPeopleHandler(input));
}

// Administração do portal (/admin/patrimonio)
export async function addPlaceAdminAction(input: { email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => addPlaceAdminHandler(input));
}

export async function removePlaceAdminAction(input: { email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => removePlaceAdminHandler(input));
}

export async function saveSectorAction(input: { id?: string; name: string; description: string; features: string[]; active?: boolean }): Promise<PatrimonioActionResult<{ id: string; slug: string }>> {
  return run(() => saveSectorHandler(input));
}

export async function addSectorAdminAction(input: { sectorId: string; email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => addSectorAdminHandler(input));
}

export async function removeSectorAdminAction(input: { sectorId: string; email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => removeSectorAdminHandler(input));
}

// Equipes da instituição
export async function saveTeamAction(input: { id?: string | null; name: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveTeamHandler(input));
}

export async function addTeamMemberAction(input: { teamId: string; email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => addTeamMemberHandler(input));
}

export async function removeTeamMemberAction(input: { teamId: string; email: string }): Promise<PatrimonioActionResult<{ email: string }>> {
  return run(() => removeTeamMemberHandler(input));
}

// Meus equipamentos
export async function acceptTermAction(input: { assetId: string }): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => acceptTermHandler(input));
}

// Importação de equipamentos por planilha (a tela lê o arquivo e manda a tabela: 1ª linha = cabeçalho)
export async function previewImportAction(input: { sector: string; table: string[][] }): Promise<PatrimonioActionResult<ImportPreview>> {
  return run(() => previewImportHandler(input));
}

export async function confirmImportAction(input: { sector: string; table: string[][] }): Promise<PatrimonioActionResult<{ imported: number; skipped: number }>> {
  return run(() => confirmImportHandler(input));
}

// Fornecedores e assistências da instituição
export async function saveBadgeSettingsAction(input: { labelTone: string; assetNumberTone: string }): Promise<PatrimonioActionResult<{ labelTone: string; assetNumberTone: string }>> {
  return run(() => saveBadgeSettingsHandler(input));
}

export async function saveLabelLogoAction(input: { labelLogo: boolean }): Promise<PatrimonioActionResult<{ labelLogo: boolean }>> {
  return run(() => saveLabelLogoHandler(input));
}

export async function saveLabelLogoMediaAction(input: { mediaId: string | null }): Promise<PatrimonioActionResult<{ mediaId: string | null }>> {
  return run(() => saveLabelLogoMediaHandler(input));
}

export async function saveSupplierAction(input: { id?: string | null; name: string; contact?: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveSupplierHandler(input));
}

// Vínculos entre equipamentos
export async function addAssetLinkAction(input: { assetId: string; otherCode: string; kind: string; note?: string }): Promise<PatrimonioActionResult<{ linkId: string }>> {
  return run(() => addAssetLinkHandler(input));
}

export async function removeAssetLinkAction(input: { sector: string; linkId: string }): Promise<PatrimonioActionResult<{ linkId: string }>> {
  return run(() => removeAssetLinkHandler(input));
}

// Conferência de local
export async function startInventoryAction(input: { sector: string; locationId: string }): Promise<PatrimonioActionResult<{ inventoryId: string; resumed: boolean }>> {
  return run(() => startInventoryHandler(input));
}

export async function scanInventoryAction(input: { sector: string; inventoryId: string; code?: string; assetId?: string }): Promise<PatrimonioActionResult<InventoryScan>> {
  return run(() => scanInventoryHandler(input));
}

export async function unmarkInventoryItemAction(input: { sector: string; inventoryId: string; assetId: string }): Promise<PatrimonioActionResult<{ inventoryId: string }>> {
  return run(() => unmarkInventoryItemHandler(input));
}

export async function closeInventoryAction(input: { sector: string; inventoryId: string }): Promise<PatrimonioActionResult<{ inventoryId: string }>> {
  return run(() => closeInventoryHandler(input));
}
