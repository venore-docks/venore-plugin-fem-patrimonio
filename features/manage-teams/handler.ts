import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { TeamListItem } from "../../contracts/types";
import { requirePlaces } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import { addTeamMember, getTeams, removeTeamMember, saveTeam, type SaveTeamInput } from "./service";

// Tela de equipes (/patrimonio/equipes): a mesma porta dos locais (quem administra os locais ou algum setor), porque
// as duas são listas da instituição toda.

export async function getTeamsHandler(): Promise<OperationResult<TeamListItem[]>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return getTeams();
}

export async function saveTeamHandler(input: SaveTeamInput): Promise<OperationResult<{ id: string }>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return saveTeam({ ...input, id: input.id ? String(input.id) : null });
}

export async function addTeamMemberHandler(input: { teamId?: unknown; email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return addTeamMember({ teamId: input.teamId, email: input.email }, findPortalPerson);
}

export async function removeTeamMemberHandler(input: { teamId?: unknown; email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return removeTeamMember({ teamId: input.teamId, email: input.email });
}
