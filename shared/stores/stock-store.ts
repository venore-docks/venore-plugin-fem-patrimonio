import "server-only";
import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { locationAreas, locations, stockItems, stockMovements, units } from "../../database/schema";
import { locationLabelSql } from "./place-store";

// Leituras do estoque (schema `patrimonio`), sempre de UM setor. As escritas ficam em unit-of-work.ts, em transação.

export type StockItemRow = typeof stockItems.$inferSelect;
export type StockMovementRow = typeof stockMovements.$inferSelect;
export type StockItemRecord = StockItemRow & { locationName: string | null };

function itemRecords() {
  // Sem local, o concat_ws devolve "" (não null): a tela trata os dois como "sem local".
  return db
    .select({ item: stockItems, locationName: sql<string | null>`nullif(${locationLabelSql}, '')` })
    .from(stockItems)
    .leftJoin(locations, eq(stockItems.locationId, locations.id))
    .leftJoin(units, eq(locations.unitId, units.id))
    .leftJoin(locationAreas, eq(locations.areaId, locationAreas.id));
}

export async function listStockItemRecords(sectorId: string): Promise<StockItemRecord[]> {
  const rows = await itemRecords().where(eq(stockItems.sectorId, sectorId)).orderBy(asc(stockItems.name));
  return rows.map((row) => ({ ...row.item, locationName: row.locationName }));
}

export async function findStockItemRecord(itemId: string): Promise<StockItemRecord | null> {
  const [row] = await itemRecords().where(eq(stockItems.id, itemId)).limit(1);
  return row ? { ...row.item, locationName: row.locationName } : null;
}

export async function findStockItemSectorId(itemId: string): Promise<string | null> {
  const [row] = await db.select({ sectorId: stockItems.sectorId }).from(stockItems).where(eq(stockItems.id, itemId)).limit(1);
  return row?.sectorId ?? null;
}

/** De que setor é o item de uma movimentação. */
export async function findMovementSectorId(movementId: string): Promise<string | null> {
  const [row] = await db.select({ sectorId: stockItems.sectorId }).from(stockMovements).innerJoin(stockItems, eq(stockMovements.itemId, stockItems.id)).where(eq(stockMovements.id, movementId)).limit(1);
  return row?.sectorId ?? null;
}

/** Movimentações de um item, da mais recente para a mais antiga. */
export async function listStockMovements(itemId: string): Promise<StockMovementRow[]> {
  return db.select().from(stockMovements).where(eq(stockMovements.itemId, itemId)).orderBy(desc(stockMovements.seq));
}

export type SectorMovement = { movement: StockMovementRow; itemName: string; unit: string };

/** Movimentações dos itens do setor desde `since` (para o relatório). */
export async function listStockMovementsSince(sectorId: string, since: Date): Promise<SectorMovement[]> {
  return db
    .select({ movement: stockMovements, itemName: stockItems.name, unit: stockItems.unit })
    .from(stockMovements)
    .innerJoin(stockItems, eq(stockMovements.itemId, stockItems.id))
    .where(and(eq(stockItems.sectorId, sectorId), gte(stockMovements.occurredAt, since)))
    .orderBy(desc(stockMovements.seq));
}
