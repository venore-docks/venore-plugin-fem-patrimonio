import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories } from "../../database/schema";

// Categorias (de cada setor), no schema `patrimonio`. Os locais são da instituição toda e ficam em place-store.ts.
// Sem regra de negócio.

export type { LocationRow } from "./place-store";
export type CategoryRow = typeof assetCategories.$inferSelect;

export async function listCategories(sectorId: string): Promise<CategoryRow[]> {
  return db.select().from(assetCategories).where(eq(assetCategories.sectorId, sectorId)).orderBy(asc(assetCategories.name));
}

export async function findCategory(id: string): Promise<CategoryRow | null> {
  const [row] = await db.select().from(assetCategories).where(eq(assetCategories.id, id)).limit(1);
  return row ?? null;
}

export async function insertCategory(values: { sectorId: string; name: string; tracksLampHours: boolean }): Promise<CategoryRow> {
  const [row] = await db.insert(assetCategories).values(values).returning();
  return row;
}

export async function updateCategory(id: string, values: { name: string; tracksLampHours: boolean; active: boolean; customFields?: CategoryRow["customFields"] }): Promise<void> {
  await db.update(assetCategories).set(values).where(eq(assetCategories.id, id));
}
