import "server-only";
import { asc } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { suppliers } from "../../database/schema";

// Fornecedores e assistências da instituição. As escritas ficam em unit-of-work.ts. Sem regra de negócio.

export type SupplierRow = typeof suppliers.$inferSelect;

export async function listSuppliers(): Promise<SupplierRow[]> {
  return db.select().from(suppliers).orderBy(asc(suppliers.name));
}
