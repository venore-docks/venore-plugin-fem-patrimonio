import "server-only";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetLinks } from "../../database/schema";

// Vínculos entre equipamentos. As escritas ficam em unit-of-work.ts. Sem regra de negócio.

export type AssetLinkRow = typeof assetLinks.$inferSelect;

/** Vínculos ativos em que o equipamento aparece, de um lado ou do outro. */
export async function listActiveLinks(assetId: string): Promise<AssetLinkRow[]> {
  return db
    .select()
    .from(assetLinks)
    .where(and(isNull(assetLinks.removedAt), or(eq(assetLinks.assetId, assetId), eq(assetLinks.relatedAssetId, assetId))))
    .orderBy(assetLinks.createdAt);
}
