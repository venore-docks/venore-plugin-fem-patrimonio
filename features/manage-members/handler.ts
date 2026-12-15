import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { MemberView } from "../../contracts/types";
import { requireSector } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import { listSectorMembers, removeAgent, saveAgent } from "./service";

// Pessoas do setor: só o administrador do setor.

export async function listSectorMembersHandler(sector: string): Promise<OperationResult<MemberView[]>> {
  const access = await requireSector({ slug: sector }, "manageSector");
  if (!access.success) return access;
  return listSectorMembers(access.data);
}

export async function saveAgentHandler(input: { sector?: unknown; email?: unknown; grants?: unknown }): Promise<OperationResult<{ email: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return saveAgent(access.data, { email: input.email, grants: input.grants }, findPortalPerson);
}

export async function removeAgentHandler(input: { sector?: unknown; email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return removeAgent(access.data, { email: input.email });
}
