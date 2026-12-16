import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { assets, responsibilityAcceptances, teamMembers, teams } from "../../database/schema";

// Equipes da instituição, os membros de cada uma e os aceites do termo de responsabilidade. As escritas de equipe
// (nome, ativa) ficam em unit-of-work.ts; membros são configuração e se gravam aqui. Sem regra de negócio.

export type TeamRow = typeof teams.$inferSelect;
export type TeamMemberRow = typeof teamMembers.$inferSelect;
export type AcceptanceRow = typeof responsibilityAcceptances.$inferSelect;

export async function listTeams(): Promise<TeamRow[]> {
  return db.select().from(teams).orderBy(asc(teams.name));
}

export async function listTeamMembers(): Promise<TeamMemberRow[]> {
  return db.select().from(teamMembers).orderBy(asc(teamMembers.name));
}

/** Quantos equipamentos (de todos os setores) cada equipe responde. */
export async function countAssetsByTeam(): Promise<Map<string, number>> {
  const rows = await db
    .select({ teamId: assets.teamId, count: sql<number>`count(*)::int` })
    .from(assets)
    .where(isNotNull(assets.teamId))
    .groupBy(assets.teamId);
  return new Map(rows.map((row) => [row.teamId as string, row.count]));
}

/** As equipes ativas de que a pessoa faz parte. */
export async function listTeamsOf(email: string): Promise<TeamRow[]> {
  const rows = await db
    .select({ team: teams })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamId, teams.id))
    .where(and(eq(teamMembers.email, email), eq(teams.active, true)))
    .orderBy(asc(teams.name));
  return rows.map((row) => row.team);
}

export async function upsertTeamMember(values: { teamId: string; email: string; name: string }): Promise<void> {
  await db.insert(teamMembers).values(values).onConflictDoUpdate({ target: [teamMembers.teamId, teamMembers.email], set: { name: values.name } });
}

export async function deleteTeamMember(teamId: string, email: string): Promise<void> {
  await db.delete(teamMembers).where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.email, email)));
}

/** O aceite mais recente de cada equipamento pela pessoa. */
export async function latestAcceptances(assetIds: string[], email: string): Promise<Map<string, Date>> {
  if (assetIds.length === 0) return new Map();
  const rows = await db
    .select({ assetId: responsibilityAcceptances.assetId, acceptedAt: responsibilityAcceptances.acceptedAt })
    .from(responsibilityAcceptances)
    .where(and(inArray(responsibilityAcceptances.assetId, assetIds), eq(responsibilityAcceptances.email, email)))
    .orderBy(desc(responsibilityAcceptances.acceptedAt));
  const latest = new Map<string, Date>();
  for (const row of rows) if (!latest.has(row.assetId)) latest.set(row.assetId, row.acceptedAt);
  return latest;
}
