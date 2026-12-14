import "server-only";
import { getAccess } from "../../shared/access";
import { failure } from "../../shared/results";
import { getHome, type GetHomeResult } from "./service";

export async function getHomeHandler(): Promise<GetHomeResult> {
  const access = await getAccess();
  if (!access.success) return access;
  if (!access.data.hasAny) return failure("FORBIDDEN", "Você não tem acesso ao Patrimônio.");
  return getHome(access.data);
}
