import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories, assetEvents, assets, locationAreas, locations, teams, units } from "../../database/schema";
import { locationLabelSql } from "./place-store";

// Leituras de equipamentos e histórico (schema `patrimonio`), sempre de UM setor. As escritas ficam em
// unit-of-work.ts, em transação. Sem regra de negócio: quem decide é o service.

export type AssetRow = typeof assets.$inferSelect;
export type EventRow = typeof assetEvents.$inferSelect;

/** O equipamento com os nomes da categoria, do local ("Unidade · Bloco · Sala") e da equipe, e os campos a mais da categoria. */
export type AssetRecord = AssetRow & { categoryName: string; tracksLampHours: boolean; locationName: string; teamName: string | null; categoryFields: unknown };

const recordColumns = {
  asset: assets,
  categoryName: assetCategories.name,
  tracksLampHours: assetCategories.tracksLampHours,
  categoryFields: assetCategories.customFields,
  locationName: locationLabelSql,
  teamName: teams.name,
};

function toRecord(row: { asset: AssetRow; categoryName: string; tracksLampHours: boolean; categoryFields: unknown; locationName: string; teamName: string | null }): AssetRecord {
  return { ...row.asset, categoryName: row.categoryName, tracksLampHours: row.tracksLampHours, categoryFields: row.categoryFields, locationName: row.locationName, teamName: row.teamName };
}

function assetRecords() {
  return db
    .select(recordColumns)
    .from(assets)
    .innerJoin(assetCategories, eq(assets.categoryId, assetCategories.id))
    .innerJoin(locations, eq(assets.locationId, locations.id))
    .leftJoin(units, eq(locations.unitId, units.id))
    .leftJoin(locationAreas, eq(locations.areaId, locationAreas.id))
    .leftJoin(teams, eq(assets.teamId, teams.id));
}

export async function listAssetRecords(sectorId: string): Promise<AssetRecord[]> {
  const rows = await assetRecords().where(eq(assets.sectorId, sectorId)).orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

/** Equipamentos de que a pessoa é responsável, ou de uma das equipes dela, de todos os setores. */
export async function listResponsibleAssetRecords(email: string, teamIds: string[]): Promise<AssetRecord[]> {
  const mine = eq(assets.responsibleEmail, email);
  const rows = await assetRecords()
    .where(teamIds.length ? or(mine, inArray(assets.teamId, teamIds)) : mine)
    .orderBy(asc(assets.assetNumber));
  return rows.map(toRecord);
}

export async function findAssetRecord(assetId: string): Promise<AssetRecord | null> {
  const [row] = await assetRecords().where(eq(assets.id, assetId)).limit(1);
  return row ? toRecord(row) : null;
}

/** De que setor é o equipamento (o handler usa para exigir o acesso antes de qualquer outra leitura). */
/** Todos os números de patrimônio e etiquetas antigas em uso, de qualquer setor (a importação confere de uma vez). */
export async function listAssetKeys(): Promise<{ assetNumber: string; legacyTag: string | null }[]> {
  return db.select({ assetNumber: assets.assetNumber, legacyTag: assets.legacyTag }).from(assets);
}

export async function findAssetSectorId(assetId: string): Promise<string | null> {
  const [row] = await db.select({ sectorId: assets.sectorId }).from(assets).where(eq(assets.id, assetId)).limit(1);
  return row?.sectorId ?? null;
}

/** O equipamento com esta etiqueta patrimonial antiga (já normalizada), de qualquer setor. */
export async function findAssetByLegacyTag(tag: string): Promise<{ id: string; sectorId: string } | null> {
  const [row] = await db.select({ id: assets.id, sectorId: assets.sectorId }).from(assets).where(eq(assets.legacyTag, tag)).limit(1);
  return row ?? null;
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
