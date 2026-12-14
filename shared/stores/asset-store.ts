import "server-only";
import { asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories, assetEvents, assets, locations } from "../../database/schema";

// Leituras de equipamentos e histórico (schema `patrimonio`). As escritas ficam em unit-of-work.ts, em transação.
// Sem regra de negócio: quem decide é o service.

export type AssetRow = typeof assets.$inferSelect;
export type EventRow = typeof assetEvents.$inferSelect;

/** O equipamento com os nomes da categoria e do local. */
export type AssetRecord = AssetRow & { categoryName: string; tracksLampHours: boolean; locationName: string };

const recordColumns = { asset: assets, categoryName: assetCategories.name, tracksLampHours: assetCategories.tracksLampHours, locationName: locations.name };

function toRecord(row: { asset: AssetRow; categoryName: string; tracksLampHours: boolean; locationName: string }): AssetRecord {
  return { ...row.asset, categoryName: row.categoryName, tracksLampHours: row.tracksLampHours, locationName: row.locationName };
}

function assetRecords() {
  return db.select(recordColumns).from(assets).innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id)).innerJoin(locations, eq(assets.locationId, locations.id));
}

export async function listAssetRecords(): Promise<AssetRecord[]> {
  const rows = await assetRecords().orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

export async function findAssetRecord(assetId: string): Promise<AssetRecord | null> {
  const [row] = await assetRecords().where(eq(assets.id, assetId)).limit(1);
  return row ? toRecord(row) : null;
}

/** Equipamentos cadastrados que ainda não têm etiqueta. */
export async function listUnlabeledAssetRecords(): Promise<AssetRecord[]> {
  const rows = await assetRecords().where(isNull(assets.labelCode)).orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

/** Histórico de um equipamento, do mais recente para o mais antigo. */
export async function listAssetEvents(assetId: string): Promise<EventRow[]> {
  return db.select().from(assetEvents).where(eq(assetEvents.assetId, assetId)).orderBy(desc(assetEvents.seq));
}

export type RecentEvent = { event: EventRow; assetNumber: string; categoryName: string; brand: string; model: string };

/** Últimos registros de qualquer equipamento. */
export async function listRecentEvents(limit: number): Promise<RecentEvent[]> {
  return db
    .select({ event: assetEvents, assetNumber: assets.assetNumber, categoryName: assetCategories.name, brand: assets.brand, model: assets.model })
    .from(assetEvents)
    .innerJoin(assets, eq(assetEvents.assetId, assets.id))
    .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
    .orderBy(desc(assetEvents.seq))
    .limit(limit);
}
