import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Person, SectorAdminView } from "../../contracts/types";
import { normalizeFeatures, sectorSlug } from "../../shared/features";
import { RESERVED_SECTOR_SLUGS } from "../../shared/links";
import type { FindPerson } from "../../shared/people";
import { failure, ok } from "../../shared/results";
import { cleanText, isEmail, normalizeEmail, normalizeForSearch } from "../../shared/rules/text";
import { deleteMember, findMember, findSector, insertSector, listAllMembers, listSectors, updateSector, upsertMember } from "../../shared/stores/sector-store";

// Administração dos setores (/admin/patrimonio): criar o setor, escolher os recursos dele e definir quem o administra.
// O resto (agentes, categorias, locais, relatórios) é do administrador do setor, em /patrimonio.

export async function listSectorsForAdmin(): Promise<OperationResult<SectorAdminView[]>> {
  const [rows, members] = await Promise.all([listSectors(), listAllMembers()]);
  return ok(
    rows.map((row) => {
      const mine = members.filter((member) => member.sectorId === row.id);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        features: normalizeFeatures(row.features),
        active: row.active,
        admins: mine.filter((member) => member.role === "admin").map((member) => ({ email: member.email, name: member.name, role: member.role, grants: [] })),
        agentCount: mine.filter((member) => member.role === "agent").length,
      };
    }),
  );
}

export type SaveSectorInput = { id?: string | null; name: unknown; description?: unknown; features: unknown; active?: unknown };

export async function saveSector(input: SaveSectorInput): Promise<OperationResult<{ id: string; slug: string }>> {
  const name = cleanText(input.name, 60);
  if (name.length < 2) return failure("VALIDATION", "Informe o nome do setor.");
  const description = cleanText(input.description, 200);
  const features = normalizeFeatures(input.features);
  if (features.length === 0) return failure("VALIDATION", "Escolha ao menos um recurso para o setor.");

  const others = (await listSectors()).filter((row) => row.id !== input.id);
  if (others.some((row) => normalizeForSearch(row.name) === normalizeForSearch(name))) return failure("DUPLICATE", `Já existe o setor "${name}".`);

  if (input.id) {
    const current = await findSector(input.id);
    if (!current) return failure("NOT_FOUND", "Setor não encontrado.");
    // O endereço (slug) não muda com o nome: os links guardados continuam valendo.
    await updateSector(current.id, { name, description, features, active: input.active === undefined ? current.active : Boolean(input.active) });
    return ok({ id: current.id, slug: current.slug });
  }

  const base = sectorSlug(name);
  if (!base) return failure("VALIDATION", "O nome do setor precisa de letras ou números.");
  const taken = new Set([...others.map((row) => row.slug), ...RESERVED_SECTOR_SLUGS]);
  let slug = base;
  for (let suffix = 2; taken.has(slug); suffix += 1) slug = `${base}-${suffix}`;
  const created = await insertSector({ slug, name, description, features });
  return ok({ id: created.id, slug: created.slug });
}

/** Um setor pode ter vários administradores. Quem já era agente do setor passa a administrador. */
export async function addSectorAdmin(actor: Person, input: { sectorId: string; email: unknown }, findPerson: FindPerson): Promise<OperationResult<{ email: string }>> {
  const sector = await findSector(input.sectorId);
  if (!sector) return failure("NOT_FOUND", "Setor não encontrado.");
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  const person = await findPerson(email);
  if (!person) return failure("NO_ACCOUNT", `Não há conta no portal com o e-mail ${email}.`);
  await upsertMember({ sectorId: sector.id, email: person.email, name: person.name, role: "admin", grants: [], addedByName: actor.name });
  return ok({ email: person.email });
}

export async function removeSectorAdmin(input: { sectorId: string; email: unknown }): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  const member = await findMember(input.sectorId, email);
  if (!member || member.role !== "admin") return failure("NOT_FOUND", "Esta pessoa não administra o setor.");
  await deleteMember(input.sectorId, email);
  return ok({ email });
}
