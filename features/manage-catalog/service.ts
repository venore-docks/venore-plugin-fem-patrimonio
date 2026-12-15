import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { CategoryOption, LocationOption } from "../../contracts/types";
import type { SectorAccess } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { cleanText, normalizeForSearch } from "../../shared/rules/text";
import { findCategory, findLocation, insertCategory, insertLocation, listCategories, listLocations, updateCategory, updateLocation } from "../../shared/stores/catalog-store";

export type Catalog = { locations: LocationOption[]; categories: CategoryOption[] };

// Locais (da instituição toda) e categorias (do setor): os cadastros de apoio. Nenhum é apagado (o histórico aponta
// para eles): o que saiu de uso é desativado e deixa de aparecer nas escolhas.
export async function getCatalog(access: SectorAccess): Promise<OperationResult<Catalog>> {
  const lamp = access.hasFeature("lamp_hours");
  const [locations, categories] = await Promise.all([listLocations(), access.hasFeature("assets") ? listCategories(access.sector.id) : []]);
  return ok({
    locations: locations.map((row) => ({ id: row.id, name: row.name, area: row.area, active: row.active })),
    categories: categories.map((row) => ({ id: row.id, name: row.name, tracksLampHours: row.tracksLampHours && lamp, active: row.active })),
  });
}

function sameName(a: string, b: string): boolean {
  return normalizeForSearch(a) === normalizeForSearch(b);
}

export type SaveLocationInput = { id?: string | null; name: unknown; area: unknown; active?: unknown };

export async function saveLocation(input: SaveLocationInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanText(input.name, 80);
  const area = cleanText(input.area, 60);
  if (!name) return failure("VALIDATION", "Informe o nome do local.");
  const others = (await listLocations()).filter((row) => row.id !== input.id);
  if (others.some((row) => sameName(row.name, name))) return failure("DUPLICATE", `Já existe o local "${name}".`);

  if (!input.id) return ok({ id: (await insertLocation({ name, area })).id });
  const current = await findLocation(input.id);
  if (!current) return failure("NOT_FOUND", "Local não encontrado.");
  await updateLocation(current.id, { name, area, active: input.active === undefined ? current.active : Boolean(input.active) });
  return ok({ id: current.id });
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
