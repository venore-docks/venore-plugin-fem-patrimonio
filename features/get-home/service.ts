import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { RETIRED, type HomeData } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import { ok } from "../../shared/results";
import { assetDisplayName, needsAttention } from "../../shared/rules/assets";
import { describeEvent } from "../../shared/rules/events";
import { stockWarning } from "../../shared/rules/stock";
import { listAssetRecords, listRecentEvents } from "../../shared/stores/asset-store";
import { listStockItemRecords } from "../../shared/stores/stock-store";
import { toStockSummary, toSummary } from "../../shared/views";

export type GetHomeResult = OperationResult<HomeData>;

const ATTENTION_SHOWN = 6;
const ACTIVITY_SHOWN = 8;

// Início do setor: o que pede atenção em cada recurso que ele usa e a atividade recente dos equipamentos.
export async function getHome(access: SectorAccess, now: Date = new Date()): Promise<GetHomeResult> {
  const sectorId = access.sector.id;
  const [assets, stock] = await Promise.all([access.can("viewAssets") ? assetsBlock(sectorId, now) : null, access.can("viewStock") ? stockBlock(sectorId) : null]);
  return ok({ assets, stock });
}

async function assetsBlock(sectorId: string, now: Date): Promise<HomeData["assets"]> {
  const [records, recent] = await Promise.all([listAssetRecords(sectorId), listRecentEvents(sectorId, ACTIVITY_SHOWN)]);
  const today = todayIso(now);
  const attention = records.filter((record) => needsAttention(record, today));
  return {
    total: records.filter((record) => record.status !== RETIRED).length,
    attention: attention.slice(0, ATTENTION_SHOWN).map((record) => toSummary(record, today)),
    attentionCount: attention.length,
    activity: recent.map((row) => ({
      eventId: row.event.id,
      assetId: row.event.assetId,
      assetNumber: row.assetNumber,
      labelCode: row.labelCode,
      assetName: assetDisplayName(row),
      // Só o título: os detalhes (e os valores) ficam na ficha.
      title: describeEvent(row.event.data, null, { canSeeCosts: false }, now).title,
      actorName: row.event.actorName,
      at: row.event.occurredAt.toISOString(),
    })),
  };
}

async function stockBlock(sectorId: string): Promise<HomeData["stock"]> {
  const items = (await listStockItemRecords(sectorId)).filter((item) => item.active);
  const low = items.filter((item) => stockWarning(item) !== null);
  return { total: items.length, low: low.slice(0, ATTENTION_SHOWN).map(toStockSummary), lowCount: low.length };
}
