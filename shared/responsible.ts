import type { OperationResult } from "@venore/plugin-sdk";
import type { Person } from "../contracts/types";
import type { FindPerson } from "./people";
import { failure, ok } from "./results";
import { isEmail, normalizeEmail } from "./rules/text";
import type { Unit } from "./stores/unit-of-work";

// Responsável por um equipamento: uma pessoa com conta no portal (pelo e-mail) e/ou uma equipe ativa da instituição.
// Conferido no service, dentro da transação, antes das regras de campo. Quem já era responsável continua valendo
// mesmo que a conta suma; a equipe atual continua valendo mesmo desativada (só não se escolhe uma desativada).

export type Responsible = { person: Person | null; team: { id: string; name: string } | null };

/** Sem busca de conta (testes e telas que não mexem no responsável): todo e-mail novo é recusado. */
export const noPersonLookup: FindPerson = async () => null;

export async function resolveResponsible(
  unit: Unit,
  input: { responsibleEmail?: unknown; teamId?: unknown },
  findPerson: FindPerson,
  current: { email: string | null; name: string; teamId: string | null } = { email: null, name: "", teamId: null },
): Promise<OperationResult<Responsible>> {
  let person: Person | null = null;
  const email = normalizeEmail(input.responsibleEmail);
  if (email) {
    if (email === current.email) person = { email, name: current.name || email };
    else {
      if (!isEmail(email)) return failure("VALIDATION", "E-mail do responsável inválido.");
      person = await findPerson(email);
      if (!person) return failure("NO_ACCOUNT", `Não há conta no portal com o e-mail ${email}.`);
    }
  }

  let team: Responsible["team"] = null;
  const teamId = String(input.teamId ?? "");
  if (teamId) {
    const found = await unit.findTeam(teamId);
    if (!found || (!found.active && found.id !== current.teamId)) return failure("VALIDATION", "Equipe não encontrada.");
    team = { id: found.id, name: found.name };
  }
  return ok({ person, team });
}
