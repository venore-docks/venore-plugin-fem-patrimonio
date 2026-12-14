import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { RETIRED, type HomeData } from "../../contracts/types";
import type { Access } from "../../shared/access";
import { todayIso } from "../../shared/dates";
import { ok } from "../../shared/results";
import { assetDisplayName, needsAttention } from "../../shared/rules/assets";
import { describeEvent } from "../../shared/rules/events";
import { listAssetRecords, listRecentEvents } from "../../shared/stores/asset-store";
import { toSummary } from "../../shared/views";

export type GetHomeResult = OperationResult<HomeData>;

const ATTENTION_SHOWN = 6;
const ACTIVITY_SHOWN = 8;

// Resumo de entrada. Quem não vê equipamentos (só gera etiquetas, por exemplo) não recebe nada deles.
export async function getHome(access: Access, now: Date = new Date()): Promise<GetHomeResult> {
  if (!access.capabilities.viewAssets) return ok({ canViewAssets: false, total: 0, attention: [], attentionCount: 0, activity: [] });

  const [records, recent] = await Promise.all([listAssetRecords(), listRecentEvents(ACTIVITY_SHOWN)]);
  const today = todayIso(now);
  const attention = records.filter((record) => needsAttention(record, today));
  return ok({
    canViewAssets: true,
    total: records.filter((record) => record.status !== RETIRED).length,
    attention: attention.slice(0, ATTENTION_SHOWN).map((record) => toSummary(record, today)),
    attentionCount: attention.length,
    activity: recent.map((row) => ({
      eventId: row.event.id,
      assetId: row.event.assetId,
      assetNumber: row.assetNumber,
      assetName: assetDisplayName(row),
      // Só o título: os detalhes (e os valores) ficam na ficha.
      title: describeEvent(row.event.data, null, { canSeeCosts: false }, now).title,
      actorName: row.event.actorName,
      at: row.event.occurredAt.toISOString(),
    })),
  });
}
