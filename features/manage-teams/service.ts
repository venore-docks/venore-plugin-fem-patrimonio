import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { TeamListItem } from "../../contracts/types";
import type { FindPerson } from "../../shared/people";
import { failure, ok } from "../../shared/results";
import { cleanText, isEmail, normalizeEmail, normalizeForSearch } from "../../shared/rules/text";
import { countAssetsByTeam, deleteTeamMember, listTeamMembers, listTeams, upsertTeamMember } from "../../shared/stores/team-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Equipes da instituição (uma lista para todos os setores, como os locais): quem responde junto por equipamentos.
// Uma equipe não se apaga (equipamentos e histórico apontam para ela): desativada, deixa de aparecer nas escolhas.
// Os membros são configuração: tirar uma pessoa apaga o vínculo.

export async function getTeams(): Promise<OperationResult<TeamListItem[]>> {
  const [teams, members, counts] = await Promise.all([listTeams(), listTeamMembers(), countAssetsByTeam()]);
  return ok(
    teams.map((team) => ({
      id: team.id,
      name: team.name,
      active: team.active,
      members: members.filter((member) => member.teamId === team.id).map((member) => ({ email: member.email, name: member.name })),
      assetCount: counts.get(team.id) ?? 0,
    })),
  );
}

export type SaveTeamInput = { id?: string | null; name: unknown; active?: unknown };

export async function saveTeam(input: SaveTeamInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanText(input.name, 60);
  const nameKey = normalizeForSearch(name);
  if (!nameKey) return failure("VALIDATION", "Informe o nome da equipe.");
  return inTransaction(async (unit) => {
    const current = input.id ? await unit.findTeam(input.id) : null;
    if (input.id && !current) return failure("NOT_FOUND", "Equipe não encontrada.");
    const active = input.active === undefined ? (current?.active ?? true) : Boolean(input.active);
    if (active && (await unit.activeTeamWithKey(nameKey, current?.id ?? null))) return failure("DUPLICATE", `Já existe a equipe "${name}".`);
    if (!current) return ok({ id: (await unit.insertTeam({ name, nameKey })).id });
    await unit.updateTeam(current.id, { name, nameKey, active });
    return ok({ id: current.id });
  });
}

export async function addTeamMember(input: { teamId: unknown; email: unknown }, findPerson: FindPerson): Promise<OperationResult<{ email: string }>> {
  const teamId = String(input.teamId ?? "");
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  const team = (await listTeams()).find((row) => row.id === teamId);
  if (!team) return failure("NOT_FOUND", "Equipe não encontrada.");
  const person = await findPerson(email);
  if (!person) return failure("NO_ACCOUNT", `Não há conta no portal com o e-mail ${email}.`);
  await upsertTeamMember({ teamId: team.id, email: person.email, name: person.name });
  return ok({ email: person.email });
}

export async function removeTeamMember(input: { teamId: unknown; email: unknown }): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  if (!email) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  await deleteTeamMember(String(input.teamId ?? ""), email);
  return ok({ email });
}
