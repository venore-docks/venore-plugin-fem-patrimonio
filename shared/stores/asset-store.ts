import "server-only";
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories, assetEvents, assets, locations } from "../../database/schema";

// Leituras de equipamentos e histórico (schema `patrimonio`), sempre de UM setor. As escritas ficam em
// unit-of-work.ts, em transação. Sem regra de negócio: quem decide é o service.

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

export async function listAssetRecords(sectorId: string): Promise<AssetRecord[]> {
  const rows = await assetRecords().where(eq(assets.sectorId, sectorId)).orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

export async function findAssetRecord(assetId: string): Promise<AssetRecord | null> {
  const [row] = await assetRecords().where(eq(assets.id, assetId)).limit(1);
  return row ? toRecord(row) : null;
}

/** De que setor é o equipamento (o handler usa para exigir o acesso antes de qualquer outra leitura). */
export async function findAssetSectorId(assetId: string): Promise<string | null> {
  const [row] = await db.select({ sectorId: assets.sectorId }).from(assets).where(eq(assets.id, assetId)).limit(1);
  return row?.sectorId ?? null;
}

/** De que setor é o equipamento de um registro do histórico. */
export async function findEventSectorId(eventId: string): Promise<string | null> {
  const [row] = await db.select({ sectorId: assets.sectorId }).from(assetEvents).innerJoin(assets, eq(assetEvents.assetId, assets.id)).where(eq(assetEvents.id, eventId)).limit(1);
  return row?.sectorId ?? null;
}

/** Equipamentos do setor que ainda não têm etiqueta. */
export async function listUnlabeledAssetRecords(sectorId: string): Promise<AssetRecord[]> {
  const rows = await assetRecords()
    .where(and(eq(assets.sectorId, sectorId), isNull(assets.labelCode)))
    .orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

/** Histórico de um equipamento, do mais recente para o mais antigo. */
export async function listAssetEvents(assetId: string): Promise<EventRow[]> {
  return db.select().from(assetEvents).where(eq(assetEvents.assetId, assetId)).orderBy(desc(assetEvents.seq));
}

export type SectorEvent = { event: EventRow; assetNumber: string; categoryName: string; brand: string; model: string };

function sectorEvents() {
  return db
    .select({ event: assetEvents, assetNumber: assets.assetNumber, categoryName: assetCategories.name, brand: assets.brand, model: assets.model })
    .from(assetEvents)
    .innerJoin(assets, eq(assetEvents.assetId, assets.id))
    .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id));
}

/** Últimos registros dos equipamentos do setor. */
export async function listRecentEvents(sectorId: string, limit: number): Promise<SectorEvent[]> {
  return sectorEvents().where(eq(assets.sectorId, sectorId)).orderBy(desc(assetEvents.seq)).limit(limit);
}

/** Registros dos equipamentos do setor desde `since` (para o relatório). */
export async function listEventsSince(sectorId: string, since: Date): Promise<SectorEvent[]> {
  return sectorEvents()
    .where(and(eq(assets.sectorId, sectorId), gte(assetEvents.occurredAt, since)))
    .orderBy(desc(assetEvents.seq));
}
