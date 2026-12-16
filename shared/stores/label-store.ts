import "server-only";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetCategories, assets, labelBatches, labels } from "../../database/schema";

// Leituras de etiquetas e lotes (schema `patrimonio`). As escritas ficam em unit-of-work.ts, em transação.

export type LabelRow = typeof labels.$inferSelect;
export type LabelBatchRow = typeof labelBatches.$inferSelect;
/** A etiqueta com o setor e a categoria do lote que a gerou (lote de antes da 0.7: sem categoria). */
export type SectorLabel = LabelRow & { sectorId: string; categoryId: string | null; categoryName: string | null };

export async function findLabel(code: string): Promise<SectorLabel | null> {
  const [row] = await db
    .select({ label: labels, sectorId: labelBatches.sectorId, categoryId: labelBatches.categoryId, categoryName: assetCategories.name })
    .from(labels)
    .innerJoin(labelBatches, eq(labels.batchId, labelBatches.id))
    .leftJoin(assetCategories, eq(assetCategories.id, labelBatches.categoryId))
    .where(eq(labels.code, code))
    .limit(1);
  return row ? { ...row.label, sectorId: row.sectorId, categoryId: row.categoryId, categoryName: row.categoryName } : null;
}

export type BatchWithCounts = LabelBatchRow & { total: number; free: number; categoryName: string | null; firstCode: string | null; lastCode: string | null };

/** Lotes do setor, do mais recente para o mais antigo, com quantas etiquetas ainda estão livres. */
export async function listBatches(sectorId: string): Promise<BatchWithCounts[]> {
  const rows = await db
    .select({
      batch: labelBatches,
      categoryName: assetCategories.name,
      total: count(labels.code),
      free: sql<number>`count(*) filter (where ${labels.code} is not null and ${labels.targetType} is null)`.mapWith(Number),
      firstCode: sql<string | null>`min(${labels.code})`,
      lastCode: sql<string | null>`max(${labels.code})`,
    })
    .from(labelBatches)
    .leftJoin(labels, eq(labels.batchId, labelBatches.id))
    .leftJoin(assetCategories, eq(assetCategories.id, labelBatches.categoryId))
    .where(eq(labelBatches.sectorId, sectorId))
    .groupBy(labelBatches.id, assetCategories.name)
    .orderBy(desc(labelBatches.id));
  return rows.map((row) => ({ ...row.batch, categoryName: row.categoryName, total: row.total, free: row.free, firstCode: row.firstCode, lastCode: row.lastCode }));
}

/** A categoria já gerou algum lote (o prefixo dela já está impresso). */
export async function categoryHasBatches(categoryId: string): Promise<boolean> {
  const [row] = await db.select({ id: labelBatches.id }).from(labelBatches).where(eq(labelBatches.categoryId, categoryId)).limit(1);
  return Boolean(row);
}

export async function findBatch(batchId: number): Promise<LabelBatchRow | null> {
  const [row] = await db.select().from(labelBatches).where(eq(labelBatches.id, batchId)).limit(1);
  return row ?? null;
}

export type BatchLabel = { code: string; targetType: string | null; assetNumber: string | null };

/** O nome da categoria do lote, ou null (lote de antes da 0.7). */
export async function findBatchCategoryName(batch: LabelBatchRow): Promise<string | null> {
  if (!batch.categoryId) return null;
  const [row] = await db.select({ name: assetCategories.name }).from(assetCategories).where(eq(assetCategories.id, batch.categoryId)).limit(1);
  return row?.name ?? null;
}

/** Etiquetas de um lote, com o patrimônio do equipamento quando já estão em uso. */
export async function listBatchLabels(batchId: number): Promise<BatchLabel[]> {
  return db
    .select({ code: labels.code, targetType: labels.targetType, assetNumber: assets.assetNumber })
    .from(labels)
    .leftJoin(assets, eq(assets.labelCode, labels.code))
    .where(eq(labels.batchId, batchId))
    .orderBy(asc(labels.code));
}
