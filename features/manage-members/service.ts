import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { MemberView } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { grantsFor, normalizeGrants } from "../../shared/features";
import type { FindPerson } from "../../shared/people";
import { failure, ok } from "../../shared/results";
import { isEmail, normalizeEmail } from "../../shared/rules/text";
import { deleteMember, findMember, listMembers, upsertMember } from "../../shared/stores/sector-store";

// O administrador do setor cuida dos AGENTES: inclui, ajusta as liberações de cada um e tira. Os administradores do
// setor são definidos em /admin/patrimonio e aqui só aparecem na lista.

export async function listSectorMembers(access: SectorAccess): Promise<OperationResult<MemberView[]>> {
  const rows = await listMembers(access.sector.id);
  return ok(rows.map((row) => ({ email: row.email, name: row.name, role: row.role, grants: row.role === "admin" ? [] : normalizeGrants(row.grants) })));
}

/** Inclui um agente (precisa ter conta no portal) ou troca as liberações de quem já é agente do setor. */
export async function saveAgent(access: SectorAccess, input: { email: unknown; grants: unknown }, findPerson: FindPerson): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  // Só as liberações que existem neste setor (as de um recurso desligado não entram).
  const available = grantsFor(access.sector.features);
  const grants = normalizeGrants(input.grants).filter((grant) => available.includes(grant));

  const current = await findMember(access.sector.id, email);
  if (current?.role === "admin") return failure("IS_ADMIN", "Esta pessoa é administradora do setor e já pode tudo nele.");
  const person = current ? { email: current.email, name: current.name } : await findPerson(email);
  if (!person) return failure("NO_ACCOUNT", `Não há conta no portal com o e-mail ${email}.`);
  await upsertMember({ sectorId: access.sector.id, email: person.email, name: person.name, role: "agent", grants, addedByName: access.viewer.name });
  return ok({ email: person.email });
}

export async function removeAgent(access: SectorAccess, input: { email: unknown }): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  const member = await findMember(access.sector.id, email);
  if (!member || member.role !== "agent") return failure("NOT_FOUND", "Esta pessoa não é agente do setor.");
  await deleteMember(access.sector.id, email);
  return ok({ email });
}
