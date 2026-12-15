import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { StockItemSummary } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { ok } from "../../shared/results";
import { stockWarning } from "../../shared/rules/stock";
import { normalizeForSearch } from "../../shared/rules/text";
import { listStockItemRecords } from "../../shared/stores/stock-store";
import { toStockSummary } from "../../shared/views";

export const STOCK_LIST_LIMIT = 200;

export type StockFilter = "todos" | "baixo" | "desativados";
export type StockList = { items: StockItemSummary[]; matched: number; total: number; lowCount: number; inactiveCount: number };
export type ListStockResult = OperationResult<StockList>;

// Itens do estoque do setor, com busca sem acento por nome, código e local. "Todos" e "No mínimo" não incluem os
// desativados; eles têm filtro próprio.
export async function listStock(access: SectorAccess, input: { search: string; filter: StockFilter }): Promise<ListStockResult> {
  const records = await listStockItemRecords(access.sector.id);
  const search = normalizeForSearch(input.search);
  const active = records.filter((record) => record.active);

  const matched = records.filter((record) => {
    if (input.filter === "desativados" ? record.active : !record.active) return false;
    if (input.filter === "baixo" && stockWarning(record) === null) return false;
    if (!search) return true;
    const haystack = normalizeForSearch(`${record.name} ${record.code} ${record.locationName ?? ""}`);
    return search.split(/\s+/).every((word) => haystack.includes(word));
  });

  return ok({
    items: matched.slice(0, STOCK_LIST_LIMIT).map(toStockSummary),
    matched: matched.length,
    total: active.length,
    lowCount: active.filter((record) => stockWarning(record) !== null).length,
    inactiveCount: records.length - active.length,
  });
}
