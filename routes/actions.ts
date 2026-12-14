"use server";

import { isPluginActive, type OperationResult } from "@venore/plugin-sdk";
import { changeAssetStatusHandler } from "../features/change-asset-status/handler";
import { editAssetHandler, type EditAssetForm } from "../features/edit-asset/handler";
import { generateLabelsHandler } from "../features/generate-labels/handler";
import { linkLabelHandler } from "../features/link-label/handler";
import { saveCategoryHandler, saveLocationHandler } from "../features/manage-catalog/handler";
import { moveAssetHandler } from "../features/move-asset/handler";
import { registerAssetHandler, type RegisterAssetForm } from "../features/register-asset/handler";
import { registerInterventionHandler, type InterventionForm } from "../features/register-intervention/handler";
import { reverseAssetEventHandler } from "../features/reverse-asset-event/handler";

// Ações das telas do Patrimônio. Toda regra e autorização ficam no handler (requireAccess → authorizeActor); aqui só
// o formato para o navegador. A tela chama router.refresh() depois.
export type PatrimonioActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(work: () => Promise<OperationResult<T>>): Promise<PatrimonioActionResult<T>> {
  if (!(await isPluginActive("patrimonio"))) return { ok: false, error: "O plugin Patrimônio está desabilitado." };
  const result = await work();
  return result.success ? { ok: true, data: result.data } : { ok: false, error: result.error.message };
}

export async function registerAssetAction(input: RegisterAssetForm): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => registerAssetHandler(input));
}

export async function editAssetAction(input: EditAssetForm): Promise<PatrimonioActionResult<{ assetId: string; changes: number }>> {
  return run(() => editAssetHandler(input));
}

export async function linkLabelAction(input: { assetId: string; labelCode: string }): Promise<PatrimonioActionResult<{ assetId: string }>> {
  return run(() => linkLabelHandler(input));
}

export async function registerInterventionAction(input: InterventionForm): Promise<PatrimonioActionResult<{ assetId: string; eventId: string }>> {
  return run(() => registerInterventionHandler(input));
}

export async function moveAssetAction(input: { assetId: string; locationId: string; reason: string }): Promise<PatrimonioActionResult<{ assetId: string; eventId: string }>> {
  return run(() => moveAssetHandler(input));
}

export async function changeAssetStatusAction(input: { assetId: string; status: string; reason: string }): Promise<PatrimonioActionResult<{ assetId: string; eventId: string }>> {
  return run(() => changeAssetStatusHandler(input));
}

export async function reverseAssetEventAction(input: { eventId: string; reason?: string }): Promise<PatrimonioActionResult<{ assetId: string; eventId: string }>> {
  return run(() => reverseAssetEventHandler(input));
}

export async function generateLabelsAction(input: { quantity: string }): Promise<PatrimonioActionResult<{ batchId: number; codes: string[] }>> {
  return run(() => generateLabelsHandler(input));
}

export async function saveLocationAction(input: { id?: string; name: string; area: string; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveLocationHandler(input));
}

export async function saveCategoryAction(input: { id?: string; name: string; tracksLampHours?: boolean; active?: boolean }): Promise<PatrimonioActionResult<{ id: string }>> {
  return run(() => saveCategoryHandler(input));
}
