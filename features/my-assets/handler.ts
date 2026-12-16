import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { MyAsset } from "../../contracts/types";
import { requireMyAssets } from "../../shared/access";
import { acceptTerm, listMyAssets } from "./service";

export async function listMyAssetsHandler(): Promise<OperationResult<MyAsset[]>> {
  const viewer = await requireMyAssets();
  if (!viewer.success) return viewer;
  return listMyAssets(viewer.data);
}

export async function acceptTermHandler(input: { assetId?: unknown }): Promise<OperationResult<{ assetId: string }>> {
  const viewer = await requireMyAssets();
  if (!viewer.success) return viewer;
  return acceptTerm(viewer.data, { assetId: input.assetId });
}
