import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { searchUsers } from "@venore/plugin-sdk/auth";
import { authorizeActor } from "@venore/plugin-sdk/rbac";
import type { Person } from "../../contracts/types";
import { getAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { failure } from "../../shared/results";
import { searchPeople, type SearchPortalUsers } from "./service";

const FORBIDDEN = "Você não pode escolher pessoas aqui.";

// Contas aprovadas do portal, por nome ou e-mail.
const searchPortalUsers: SearchPortalUsers = async (term, limit) => {
  const result = await searchUsers({ search: term, status: "approved", limit });
  return result.success ? result.data.entries.map((user) => ({ email: user.email, name: user.name })) : [];
};

// A lista de pessoas do portal não é para qualquer um: só quem administra o Patrimônio (RBAC), administra locais ou
// atua em algum setor, ou seja, quem chega a uma tela que escolhe pessoas.
export async function searchPeopleHandler(input: { query?: unknown }): Promise<OperationResult<Person[]>> {
  const access = await getAccess();
  if (!access.success) return access;
  const allowed = access.data.isLocationAdmin || access.data.sectors.length > 0 || (await authorizeActor(PATRIMONIO_PERMISSIONS.settingsManage)).authorized;
  if (!allowed) return failure("FORBIDDEN", FORBIDDEN);
  return searchPeople(input.query, searchPortalUsers);
}
