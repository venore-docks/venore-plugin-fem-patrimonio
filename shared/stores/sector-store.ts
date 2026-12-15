import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { sectorMembers, sectors } from "../../database/schema";
import type { AgentGrant, MemberRole, SectorFeature } from "../features";

// Setores e as pessoas de cada um (schema `patrimonio`). Sem regra de negócio: quem decide é o service.

export type SectorRow = typeof sectors.$inferSelect;
export type MemberRow = typeof sectorMembers.$inferSelect;

export async function listSectors(): Promise<SectorRow[]> {
  return db.select().from(sectors).orderBy(asc(sectors.name));
}

export async function findSector(id: string): Promise<SectorRow | null> {
  const [row] = await db.select().from(sectors).where(eq(sectors.id, id)).limit(1);
  return row ?? null;
}

export async function insertSector(values: { slug: string; name: string; description: string; features: SectorFeature[] }): Promise<SectorRow> {
  const [row] = await db.insert(sectors).values(values).returning();
  return row;
}

export async function updateSector(id: string, values: { name: string; description: string; features: SectorFeature[]; active: boolean }): Promise<void> {
  await db.update(sectors).set(values).where(eq(sectors.id, id));
}

/** Os setores ATIVOS em que a pessoa atua, com o vínculo dela em cada um. */
export async function listMembershipsByEmail(email: string): Promise<{ member: MemberRow; sector: SectorRow }[]> {
  return db
    .select({ member: sectorMembers, sector: sectors })
    .from(sectorMembers)
    .innerJoin(sectors, eq(sectorMembers.sectorId, sectors.id))
    .where(and(eq(sectorMembers.email, email), eq(sectors.active, true)))
    .orderBy(asc(sectors.name));
}

export async function listAllMembers(): Promise<MemberRow[]> {
  return db.select().from(sectorMembers).orderBy(asc(sectorMembers.name));
}

export async function listMembers(sectorId: string): Promise<MemberRow[]> {
  return db.select().from(sectorMembers).where(eq(sectorMembers.sectorId, sectorId)).orderBy(asc(sectorMembers.name));
}

export async function findMember(sectorId: string, email: string): Promise<MemberRow | null> {
  const [row] = await db
    .select()
    .from(sectorMembers)
    .where(and(eq(sectorMembers.sectorId, sectorId), eq(sectorMembers.email, email)))
    .limit(1);
  return row ?? null;
}

export type MemberValues = { sectorId: string; email: string; name: string; role: MemberRole; grants: AgentGrant[]; addedByName: string };

/** Inclui a pessoa no setor ou troca o papel e as liberações de quem já está. */
export async function upsertMember(values: MemberValues): Promise<void> {
  await db
    .insert(sectorMembers)
    .values(values)
    .onConflictDoUpdate({ target: [sectorMembers.sectorId, sectorMembers.email], set: { name: values.name, role: values.role, grants: values.grants } });
}

export async function deleteMember(sectorId: string, email: string): Promise<void> {
  await db.delete(sectorMembers).where(and(eq(sectorMembers.sectorId, sectorId), eq(sectorMembers.email, email)));
}
