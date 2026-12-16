import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { inventories, inventoryItems } from "../../database/schema";

// Conferências de local. As escritas ficam em unit-of-work.ts. Sem regra de negócio.

export type InventoryRow = typeof inventories.$inferSelect;
export type InventoryItemRow = typeof inventoryItems.$inferSelect;

/** Conferências do setor, da mais recente para a mais antiga. */
export async function listInventories(sectorId: string, limit: number): Promise<InventoryRow[]> {
  return db.select().from(inventories).where(eq(inventories.sectorId, sectorId)).orderBy(desc(inventories.startedAt)).limit(limit);
}

export async function findInventory(inventoryId: string): Promise<InventoryRow | null> {
  const [row] = await db.select().from(inventories).where(eq(inventories.id, inventoryId)).limit(1);
  return row ?? null;
}

export async function listInventoryItems(inventoryIds: string[]): Promise<InventoryItemRow[]> {
  if (inventoryIds.length === 0) return [];
  return db.select().from(inventoryItems).where(inArray(inventoryItems.inventoryId, inventoryIds));
}
