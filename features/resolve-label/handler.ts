import "server-only";
import { getAccess } from "../../shared/access";
import { failure } from "../../shared/results";
import { resolveLabel, type ResolveLabelResult } from "./service";

export async function resolveLabelHandler(code: unknown): Promise<ResolveLabelResult> {
  const access = await getAccess();
  if (!access.success) return access;
  if (!access.data.hasAny) return failure("FORBIDDEN", "Você não tem acesso ao Patrimônio.");
  return resolveLabel(access.data, code);
}
