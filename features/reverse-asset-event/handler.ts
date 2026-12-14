import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { reverseAssetEvent, type ReverseAssetEventResult } from "./service";

// Qualquer uma das duas permissões entra; o service confere a que o tipo do registro exige.
export async function reverseAssetEventHandler(input: { eventId?: unknown; reason?: unknown }): Promise<ReverseAssetEventResult> {
  const access = await requireAccess([PATRIMONIO_PERMISSIONS.assetsIntervene, PATRIMONIO_PERMISSIONS.assetsMove]);
  if (!access.success) return access;
  return reverseAssetEvent(access.data, { eventId: String(input.eventId ?? ""), reason: input.reason });
}
