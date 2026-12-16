import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assetTickets } from "../../database/schema";

// Equipamentos citados em chamados do Colabora. A escrita fica em unit-of-work.ts. Sem regra de negócio.

export type AssetTicketRow = typeof assetTickets.$inferSelect;

/** Chamados em que o equipamento foi citado, do mais recente para o mais antigo. */
export async function listAssetTickets(assetId: string): Promise<AssetTicketRow[]> {
  return db.select().from(assetTickets).where(eq(assetTickets.assetId, assetId)).orderBy(desc(assetTickets.createdAt));
}

/** Equipamentos citados num chamado. */
export async function listTicketLinks(ticketId: number): Promise<AssetTicketRow[]> {
  return db.select().from(assetTickets).where(eq(assetTickets.ticketId, ticketId)).orderBy(assetTickets.createdAt);
}
