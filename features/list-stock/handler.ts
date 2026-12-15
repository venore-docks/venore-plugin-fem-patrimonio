import "server-only";
import { requireSector } from "../../shared/access";
import { cleanText } from "../../shared/rules/text";
import { listStock, type ListStockResult } from "./service";

export async function listStockHandler(input: { sector: string; search?: string; filter?: string }): Promise<ListStockResult> {
  const access = await requireSector({ slug: input.sector }, "viewStock");
  if (!access.success) return access;
  return listStock(access.data, { search: cleanText(input.search, 80), filter: input.filter === "baixo" || input.filter === "desativados" ? input.filter : "todos" });
}
