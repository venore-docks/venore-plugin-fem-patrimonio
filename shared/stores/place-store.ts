import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assets, locationAdmins, locationAreas, locationMerges, locations, stockItems, units } from "../../database/schema";

// Locais da instituição (FEM > Unidade > Bloco > Sala), quem os administra e as mesclas (schema `patrimonio`). Só
// leituras e a configuração de quem administra; as mudanças em unidades, blocos, locais e mesclas ficam em
// unit-of-work.ts, em transação. Sem regra de negócio: quem decide é o service.

export type UnitRow = typeof units.$inferSelect;
export type AreaRow = typeof locationAreas.$inferSelect;
export type LocationRow = typeof locations.$inferSelect;
export type LocationAdminRow = typeof locationAdmins.$inferSelect;
export type MergeRow = typeof locationMerges.$inferSelect;

/** "Unidade · Bloco · Sala" em SQL (precisa dos joins de `withPlaceNames`). A raiz (FEM) não aparece. */
export const locationLabelSql = sql<string>`concat_ws(' · ', ${units.name}, ${locationAreas.name}, ${locations.name})`;

export type LocationPlace = LocationRow & { unitName: string | null; areaName: string | null; label: string };

function locationPlaces() {
  return db
    .select({ location: locations, unitName: units.name, areaName: locationAreas.name, label: locationLabelSql })
    .from(locations)
    .leftJoin(units, eq(locations.unitId, units.id))
    .leftJoin(locationAreas, eq(locations.areaId, locationAreas.id));
}

function toPlace(row: { location: LocationRow; unitName: string | null; areaName: string | null; label: string }): LocationPlace {
  return { ...row.location, unitName: row.unitName, areaName: row.areaName, label: row.label };
}

export async function listUnits(): Promise<UnitRow[]> {
  return db.select().from(units).orderBy(asc(units.name));
}

export async function listAreas(): Promise<(AreaRow & { unitName: string | null })[]> {
  const rows = await db.select({ area: locationAreas, unitName: units.name }).from(locationAreas).leftJoin(units, eq(locationAreas.unitId, units.id)).orderBy(asc(units.name), asc(locationAreas.name));
  return rows.map((row) => ({ ...row.area, unitName: row.unitName }));
}

/** Todos os locais, com os nomes da unidade e do bloco, em ordem de "Unidade · Bloco · Sala". */
export async function listLocationPlaces(): Promise<LocationPlace[]> {
  const rows = await locationPlaces().orderBy(asc(locationLabelSql));
  return rows.map(toPlace);
}

export async function findLocationPlace(id: string): Promise<LocationPlace | null> {
  const [row] = await locationPlaces().where(eq(locations.id, id)).limit(1);
  return row ? toPlace(row) : null;
}

/** Quantos equipamentos e itens de estoque (de todos os setores) estão em cada local. */
export async function countByLocation(): Promise<Map<string, { assets: number; stock: number }>> {
  const [assetRows, stockRows] = await Promise.all([
    db
      .select({ locationId: assets.locationId, count: sql<number>`count(*)::int` })
      .from(assets)
      .groupBy(assets.locationId),
    db
      .select({ locationId: stockItems.locationId, count: sql<number>`count(*)::int` })
      .from(stockItems)
      .groupBy(stockItems.locationId),
  ]);
  const counts = new Map<string, { assets: number; stock: number }>();
  for (const row of assetRows) counts.set(row.locationId, { assets: row.count, stock: 0 });
  for (const row of stockRows) {
    if (!row.locationId) continue;
    const current = counts.get(row.locationId) ?? { assets: 0, stock: 0 };
    counts.set(row.locationId, { ...current, stock: row.count });
  }
  return counts;
}

export async function listMerges(limit: number): Promise<MergeRow[]> {
  return db.select().from(locationMerges).orderBy(desc(locationMerges.seq)).limit(limit);
}

export async function listLocationAdmins(): Promise<LocationAdminRow[]> {
  return db.select().from(locationAdmins).orderBy(asc(locationAdmins.name));
}

export async function isLocationAdmin(email: string): Promise<boolean> {
  const [row] = await db.select({ email: locationAdmins.email }).from(locationAdmins).where(eq(locationAdmins.email, email)).limit(1);
  return Boolean(row);
}

export async function upsertLocationAdmin(values: { email: string; name: string; addedByName: string }): Promise<void> {
  await db.insert(locationAdmins).values(values).onConflictDoUpdate({ target: locationAdmins.email, set: { name: values.name } });
}

export async function deleteLocationAdmin(email: string): Promise<void> {
  await db.delete(locationAdmins).where(eq(locationAdmins.email, email));
}
