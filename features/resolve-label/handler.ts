import "server-only";
import { getAccess } from "../../shared/access";
import { failure } from "../../shared/results";
import { resolveLabel, type ResolveLabelResult } from "./service";

// A leitura não diz de que setor é a etiqueta: entra quem atua em algum setor, e o service decide o que cada um vê.
export async function resolveLabelHandler(code: unknown): Promise<ResolveLabelResult> {
  const access = await getAccess();
  if (!access.success) return access;
  if (access.data.sectors.length === 0) return failure("FORBIDDEN", "Você não tem acesso ao Patrimônio.");
  return resolveLabel(access.data, code);
}
