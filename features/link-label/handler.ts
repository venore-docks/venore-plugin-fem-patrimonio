import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { linkLabel, type LinkLabelResult } from "./service";

export async function linkLabelHandler(input: { assetId?: unknown; labelCode?: unknown }): Promise<LinkLabelResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsRegister);
  if (!access.success) return access;
  return linkLabel(access.data, { assetId: String(input.assetId ?? ""), labelCode: input.labelCode });
}
