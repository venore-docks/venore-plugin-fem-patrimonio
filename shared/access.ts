import "server-only";
import { cache } from "react";
import type { OperationResult } from "@venore/plugin-sdk";
import { getCurrentUser } from "@venore/plugin-sdk/auth";
import { authorizeActor, getUserContext } from "@venore/plugin-sdk/rbac";
import type { Capabilities, Person } from "../contracts/types";
import { ALL_PATRIMONIO_PERMISSIONS, PATRIMONIO_PERMISSIONS, type PatrimonioPermission } from "./permissions";
import { failure, ok } from "./results";
import { normalizeEmail } from "./rules/text";

// Quem está usando e o que pode fazer. A separação por setor vale AQUI, no servidor: cada handler exige a permissão
// do seu caso de uso (requireAccess) e cada leitura devolve só o que a pessoa pode ver. A tela usa `capabilities`
// apenas para esconder o que não é da pessoa.

export type Access = {
  viewer: Person;
  can: (permission: PatrimonioPermission) => boolean;
  capabilities: Capabilities;
  /** Tem alguma permissão do plugin. Sem isso, as telas respondem "não encontrado". */
  hasAny: boolean;
};

/** A pessoa logada no portal e as permissões dela. Uma leitura por requisição. */
export const getAccess = cache(async (): Promise<OperationResult<Access>> => {
  const user = await getCurrentUser();
  if (!user.success || !user.data) return failure("UNAUTHENTICATED", "Entre na sua conta para usar o Patrimônio.");
  const email = normalizeEmail(user.data.email);
  if (!email) return failure("NO_EMAIL", "Sua conta não tem e-mail. O Patrimônio identifica as pessoas pelo e-mail.");
  const context = await getUserContext({ userId: user.data.id });
  if (!context.success) return context;

  const granted = new Set<string>(context.data.permissions);
  const superadmin = context.data.isSuperadmin;
  const can = (permission: PatrimonioPermission) => superadmin || granted.has(permission);
  return ok({
    viewer: { email, name: user.data.name?.trim() || email },
    can,
    hasAny: ALL_PATRIMONIO_PERMISSIONS.some(can),
    capabilities: {
      viewAssets: can(PATRIMONIO_PERMISSIONS.assetsView),
      registerAssets: can(PATRIMONIO_PERMISSIONS.assetsRegister),
      intervene: can(PATRIMONIO_PERMISSIONS.assetsIntervene),
      move: can(PATRIMONIO_PERMISSIONS.assetsMove),
      viewCosts: can(PATRIMONIO_PERMISSIONS.costsView),
      generateLabels: can(PATRIMONIO_PERMISSIONS.labelsGenerate),
      manageSettings: can(PATRIMONIO_PERMISSIONS.settingsManage),
    },
  });
});

/** Porta de entrada de todo handler: exige a permissão (qualquer uma da lista) e devolve quem está usando. */
export async function requireAccess(permission: PatrimonioPermission | PatrimonioPermission[]): Promise<OperationResult<Access>> {
  const authz = await authorizeActor(permission);
  if (!authz.authorized) return { success: false, error: authz.error };
  return getAccess();
}
