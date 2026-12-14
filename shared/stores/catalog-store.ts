import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories, locations } from "../../database/schema";

// Locais e categorias (schema `patrimonio`). Sem regra de negócio: quem decide é o service.

export type LocationRow = typeof locations.$inferSelect;
export type CategoryRow = typeof assetCategories.$inferSelect;

export async function listLocations(): Promise<LocationRow[]> {
  return db.select().from(locations).orderBy(asc(locations.area), asc(locations.name));
}

export async function findLocation(id: string): Promise<LocationRow | null> {
  const [row] = await db.select().from(locations).where(eq(locations.id, id)).limit(1);
  return row ?? null;
}

export async function insertLocation(values: { name: string; area: string }): Promise<LocationRow> {
  const [row] = await db.insert(locations).values(values).returning();
  return row;
}

export async function updateLocation(id: string, values: { name: string; area: string; active: boolean }): Promise<void> {
  await db.update(locations).set(values).where(eq(locations.id, id));
}

export async function listCategories(): Promise<CategoryRow[]> {
  return db.select().from(assetCategories).orderBy(asc(assetCategories.name));
}

export async function findCategory(id: string): Promise<CategoryRow | null> {
  const [row] = await db.select().from(assetCategories).where(eq(assetCategories.id, id)).limit(1);
  return row ?? null;
}

export async function insertCategory(values: { name: string; tracksLampHours: boolean }): Promise<CategoryRow> {
  const [row] = await db.insert(assetCategories).values(values).returning();
  return row;
}

export async function updateCategory(id: string, values: { name: string; tracksLampHours: boolean; active: boolean }): Promise<void> {
  await db.update(assetCategories).set(values).where(eq(assetCategories.id, id));
}
