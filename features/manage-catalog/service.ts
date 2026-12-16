import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { CategoryOption, LocationOption, SupplierOption, TeamOption } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { normalizeCustomDefs, parseCustomFieldDefs } from "../../shared/rules/custom-fields";
import { cleanText, normalizeForSearch } from "../../shared/rules/text";
import { findCategory, insertCategory, listCategories, updateCategory } from "../../shared/stores/catalog-store";
import { listLocationPlaces } from "../../shared/stores/place-store";
import { listSuppliers } from "../../shared/stores/supplier-store";
import { listTeams } from "../../shared/stores/team-store";
import { toLocationOption } from "../manage-places/service";

export type Catalog = { locations: LocationOption[]; categories: CategoryOption[]; teams: TeamOption[]; suppliers: SupplierOption[] };

// Locais (da instituição toda, cuidados em /patrimonio/locais: features/manage-places) e categorias (do setor): os
// cadastros de apoio. Nenhum é apagado (o histórico aponta para eles): o que saiu de uso é desativado e deixa de
// aparecer nas escolhas.
export async function getCatalog(access: SectorAccess): Promise<OperationResult<Catalog>> {
  const lamp = access.hasFeature("lamp_hours");
  const [locations, categories, teams, suppliers] = await Promise.all([listLocationPlaces(), access.hasFeature("assets") ? listCategories(access.sector.id) : [], listTeams(), listSuppliers()]);
  return ok({
    locations: locations.map(toLocationOption),
    categories: categories.map((row) => ({ id: row.id, name: row.name, tracksLampHours: row.tracksLampHours && lamp, active: row.active, customFields: normalizeCustomDefs(row.customFields) })),
    teams: teams.map((row) => ({ id: row.id, name: row.name, active: row.active })),
    suppliers: suppliers.map((row) => ({ id: row.id, name: row.name, active: row.active })),
  });
}

function sameName(a: string, b: string): boolean {
  return normalizeForSearch(a) === normalizeForSearch(b);
}

export type SaveCategoryInput = { id?: string | null; name: unknown; tracksLampHours?: unknown; active?: unknown };

export async function saveCategory(access: SectorAccess, input: SaveCategoryInput): Promise<OperationResult<{ id: string }>> {
  if (!access.hasFeature("assets")) return failure("FEATURE_OFF", "Este setor não usa equipamentos.");
  const name = cleanText(input.name, 60);
  if (!name) return failure("VALIDATION", "Informe o nome da categoria.");
  const sectorId = access.sector.id;
  const others = (await listCategories(sectorId)).filter((row) => row.id !== input.id);
  if (others.some((row) => sameName(row.name, name))) return failure("DUPLICATE", `Já existe a categoria "${name}".`);
  // Sem o recurso no setor, a marcação de lâmpada que vier é ignorada.
  const lamp = (value: unknown, fallback: boolean) => access.hasFeature("lamp_hours") && (value === undefined ? fallback : Boolean(value));

  if (!input.id) return ok({ id: (await insertCategory({ sectorId, name, tracksLampHours: lamp(input.tracksLampHours, false) })).id });
  const current = await findCategory(input.id);
  if (!current || current.sectorId !== sectorId) return failure("NOT_FOUND", "Categoria não encontrada.");
  await updateCategory(current.id, {
    name,
    tracksLampHours: access.hasFeature("lamp_hours") ? lamp(input.tracksLampHours, current.tracksLampHours) : current.tracksLampHours,
    active: input.active === undefined ? current.active : Boolean(input.active),
  });
  return ok({ id: current.id });
}

/** Os campos a mais que a categoria pede no cadastro. Tirar um campo não apaga o que já foi gravado nos equipamentos. */
export async function saveCategoryFields(access: SectorAccess, input: { categoryId: string; fields: unknown }): Promise<OperationResult<{ id: string; fields: number }>> {
  if (!access.hasFeature("assets")) return failure("FEATURE_OFF", "Este setor não usa equipamentos.");
  const current = await findCategory(input.categoryId);
  if (!current || current.sectorId !== access.sector.id) return failure("NOT_FOUND", "Categoria não encontrada.");
  const defs = parseCustomFieldDefs(input.fields, normalizeCustomDefs(current.customFields));
  if (!defs.success) return defs;
  await updateCategory(current.id, { name: current.name, tracksLampHours: current.tracksLampHours, active: current.active, customFields: defs.data });
  return ok({ id: current.id, fields: defs.data.length });
}
