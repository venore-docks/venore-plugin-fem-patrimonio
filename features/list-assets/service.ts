import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { RETIRED, type AssetSummary } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { todayIso } from "../../shared/dates";
import type { AssetFilter } from "../../shared/links";
import { ok } from "../../shared/results";
import { assetDisplayName, needsAttention } from "../../shared/rules/assets";
import { normalizeForSearch } from "../../shared/rules/text";
import { listAssetRecords, type AssetRecord } from "../../shared/stores/asset-store";
import { toSummary } from "../../shared/views";

export const LIST_LIMIT = 200;

export type AssetList = {
  items: AssetSummary[];
  /** Quantos casam com o filtro (a lista mostra até LIST_LIMIT). */
  matched: number;
  /** Equipamentos no patrimônio (sem os baixados) e em quantos locais. */
  total: number;
  locationCount: number;
  /** Quantos foram baixados (fora da lista do dia a dia). */
  retiredCount: number;
};
export type ListAssetsResult = OperationResult<AssetList>;

function matchesSearch(record: AssetRecord, search: string): boolean {
  if (!search) return true;
  const haystack = normalizeForSearch(`${record.assetNumber} ${assetDisplayName(record)} ${record.serial} ${record.custodianName} ${record.locationName} ${record.labelCode ?? ""} ${record.legacyTag ?? ""} ${record.loanedTo ?? ""} ${record.responsibleName} ${record.teamName ?? ""}`);
  return search.split(/\s+/).every((word) => haystack.includes(word));
}

// Lista com busca (sem acento, por patrimônio, modelo, série, responsável, local e etiqueta), local e filtro.
// "Todos", "Pedem atenção" e "Emprestados" não incluem os baixados; eles têm filtro próprio.
export async function listAssets(access: SectorAccess, input: { search: string; locationId: string; filter: AssetFilter }, now: Date = new Date()): Promise<ListAssetsResult> {
  const records = await listAssetRecords(access.sector.id);
  const today = todayIso(now);
  const search = normalizeForSearch(input.search);
  const inService = records.filter((record) => record.status !== RETIRED);

  const matched = records.filter((record) => {
    if (input.filter.status ? record.status !== input.filter.status : record.status === RETIRED) return false;
    if (input.filter.attention && !needsAttention(record, today)) return false;
    if (input.filter.loaned && !record.loanedTo) return false;
    if (input.locationId && record.locationId !== input.locationId) return false;
    return matchesSearch(record, search);
  });

  return ok({
    items: matched.slice(0, LIST_LIMIT).map((record) => toSummary(record, today)),
    matched: matched.length,
    total: inService.length,
    locationCount: new Set(inService.map((record) => record.locationId)).size,
    retiredCount: records.length - inService.length,
  });
}
