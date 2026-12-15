import "server-only";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assets, labelBatches, labels } from "../../database/schema";

// Leituras de etiquetas e lotes (schema `patrimonio`). As escritas ficam em unit-of-work.ts, em transação.

export type LabelRow = typeof labels.$inferSelect;
export type LabelBatchRow = typeof labelBatches.$inferSelect;
/** A etiqueta com o setor do lote que a gerou. */
export type SectorLabel = LabelRow & { sectorId: string };

export async function findLabel(code: string): Promise<SectorLabel | null> {
  const [row] = await db.select({ label: labels, sectorId: labelBatches.sectorId }).from(labels).innerJoin(labelBatches, eq(labels.batchId, labelBatches.id)).where(eq(labels.code, code)).limit(1);
  return row ? { ...row.label, sectorId: row.sectorId } : null;
}

export type BatchWithCounts = LabelBatchRow & { total: number; free: number };

/** Lotes do setor, do mais recente para o mais antigo, com quantas etiquetas ainda estão livres. */
export async function listBatches(sectorId: string): Promise<BatchWithCounts[]> {
  const rows = await db
    .select({ batch: labelBatches, total: count(labels.code), free: sql<number>`count(*) filter (where ${labels.code} is not null and ${labels.targetType} is null)`.mapWith(Number) })
    .from(labelBatches)
    .leftJoin(labels, eq(labels.batchId, labelBatches.id))
    .where(eq(labelBatches.sectorId, sectorId))
    .groupBy(labelBatches.id)
    .orderBy(desc(labelBatches.id));
  return rows.map((row) => ({ ...row.batch, total: row.total, free: row.free }));
}

export async function findBatch(batchId: number): Promise<LabelBatchRow | null> {
  const [row] = await db.select().from(labelBatches).where(eq(labelBatches.id, batchId)).limit(1);
  return row ?? null;
}

export type BatchLabel = { code: string; targetType: string | null; assetNumber: string | null };

/** Etiquetas de um lote, com o patrimônio do equipamento quando já estão em uso. */
export async function listBatchLabels(batchId: number): Promise<BatchLabel[]> {
  return db
    .select({ code: labels.code, targetType: labels.targetType, assetNumber: assets.assetNumber })
    .from(labels)
    .leftJoin(assets, eq(assets.labelCode, labels.code))
    .where(eq(labels.batchId, batchId))
    .orderBy(asc(labels.code));
}
