import "server-only";
import { cache } from "react";
import type { OperationResult } from "@venore/plugin-sdk";
import { getCurrentUser } from "@venore/plugin-sdk/auth";
import { authorizeActor } from "@venore/plugin-sdk/rbac";
import type { Person } from "../contracts/types";
import { normalizeFeatures, type Capability } from "./features";
import { PATRIMONIO_PERMISSIONS } from "./permissions";
import { failure, ok } from "./results";
import { normalizeEmail } from "./rules/text";
import { sectorAccessFor, type Access, type SectorAccess } from "./sector-access";
import { listMembershipsByEmail } from "./stores/sector-store";

// Quem está usando e o que pode fazer. O acesso a /patrimonio NÃO vem do RBAC do core: vem do vínculo da pessoa com
// um setor (administrador ou agente). A separação vale AQUI, no servidor: cada handler pede o setor e a capacidade do
// seu caso de uso (requireSector) e cada leitura devolve só o que é do setor. A tela usa `capabilities` apenas para
// esconder o que não é da pessoa.

export type { Access, SectorAccess } from "./sector-access";

/** A pessoa logada no portal (e-mail em minúsculas e nome). */
export const getViewer = cache(async (): Promise<OperationResult<Person>> => {
  const user = await getCurrentUser();
  if (!user.success || !user.data) return failure("UNAUTHENTICATED", "Entre na sua conta para usar o Patrimônio.");
  const email = normalizeEmail(user.data.email);
  if (!email) return failure("NO_EMAIL", "Sua conta não tem e-mail. O Patrimônio identifica as pessoas pelo e-mail.");
  return ok({ email, name: user.data.name?.trim() || email });
});

/** A pessoa logada e os setores dela. Uma leitura por requisição. */
export const getAccess = cache(async (): Promise<OperationResult<Access>> => {
  const viewer = await getViewer();
  if (!viewer.success) return viewer;
  const memberships = await listMembershipsByEmail(viewer.data.email);
  return ok({
    viewer: viewer.data,
    sectors: memberships.map(({ member, sector }) =>
      sectorAccessFor(viewer.data, { id: sector.id, slug: sector.slug, name: sector.name, description: sector.description, features: normalizeFeatures(sector.features) }, member.role, member.grants),
    ),
  });
});

const NO_SECTOR = "Você não atua neste setor do Patrimônio.";

/**
 * Porta de entrada de todo handler de /patrimonio: a pessoa precisa atuar no setor e, se pedida, ter a capacidade
 * (qualquer uma da lista). `ref` é o endereço do setor (`slug`, vindo da tela) ou o `id` (lido de um registro).
 * `notFound` troca a mensagem de quem não é do setor, para não revelar que o registro existe.
 */
export async function requireSector(ref: { slug: string } | { id: string | null }, capability?: Capability | Capability[], notFound?: string): Promise<OperationResult<SectorAccess>> {
  const access = await getAccess();
  if (!access.success) return access;
  const found = access.data.sectors.find((item) => ("slug" in ref ? item.sector.slug === ref.slug : item.sector.id === ref.id));
  if (!found) return notFound ? failure("NOT_FOUND", notFound) : failure("FORBIDDEN", NO_SECTOR);
  const wanted = capability === undefined ? [] : Array.isArray(capability) ? capability : [capability];
  if (wanted.length > 0 && !wanted.some((item) => found.can(item))) return failure("FORBIDDEN", "Você não tem liberação para isso neste setor.");
  return ok(found);
}

/** Porta de entrada de /admin/patrimonio: a permissão do RBAC do core que cria setores e define administradores. */
export async function requirePlatformAdmin(): Promise<OperationResult<Person>> {
  const authz = await authorizeActor(PATRIMONIO_PERMISSIONS.settingsManage);
  if (!authz.authorized) return { success: false, error: authz.error };
  return getViewer();
}
