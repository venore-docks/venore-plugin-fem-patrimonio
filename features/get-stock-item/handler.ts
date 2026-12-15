import "server-only";
import { cache } from "react";
import { requireStockItemSector } from "../../shared/asset-access";
import { getStockItem, type GetStockItemResult } from "./service";

// `cache`: a tela do item e a trilha pedem o mesmo item no mesmo request.
export const getStockItemHandler = cache(async (itemId: string): Promise<GetStockItemResult> => {
  const access = await requireStockItemSector(itemId, "viewStock");
  if (!access.success) return access;
  return getStockItem(access.data, itemId);
});
