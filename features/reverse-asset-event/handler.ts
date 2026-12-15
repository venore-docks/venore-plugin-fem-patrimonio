import "server-only";
import { requireSector } from "../../shared/access";
import { findEventSectorId } from "../../shared/stores/asset-store";
import { reverseAssetEvent, type ReverseAssetEventResult } from "./service";

// Qualquer uma das três capacidades entra; o service confere a que o tipo do registro exige.
export async function reverseAssetEventHandler(input: { eventId?: unknown; reason?: unknown }): Promise<ReverseAssetEventResult> {
  const eventId = String(input.eventId ?? "");
  const access = await requireSector({ id: await findEventSectorId(eventId) }, ["intervene", "move", "lend"], "Registro não encontrado.");
  if (!access.success) return access;
  return reverseAssetEvent(access.data, { eventId, reason: input.reason });
}
