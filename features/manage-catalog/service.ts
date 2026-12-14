import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { CategoryOption, LocationOption } from "../../contracts/types";
import { failure, ok } from "../../shared/results";
import { cleanText, normalizeForSearch } from "../../shared/rules/text";
import { findCategory, findLocation, insertCategory, insertLocation, listCategories, listLocations, updateCategory, updateLocation } from "../../shared/stores/catalog-store";

export type Catalog = { locations: LocationOption[]; categories: CategoryOption[] };

// Locais e categorias: os cadastros de apoio dos equipamentos. Nenhum é apagado (o histórico aponta para eles):
// o que saiu de uso é desativado e deixa de aparecer nas escolhas.
export async function getCatalog(): Promise<OperationResult<Catalog>> {
  const [locations, categories] = await Promise.all([listLocations(), listCategories()]);
  return ok({
    locations: locations.map((row) => ({ id: row.id, name: row.name, area: row.area, active: row.active })),
    categories: categories.map((row) => ({ id: row.id, name: row.name, tracksLampHours: row.tracksLampHours, active: row.active })),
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

export async function saveCategory(input: SaveCategoryInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanText(input.name, 60);
  if (!name) return failure("VALIDATION", "Informe o nome da categoria.");
  const others = (await listCategories()).filter((row) => row.id !== input.id);
  if (others.some((row) => sameName(row.name, name))) return failure("DUPLICATE", `Já existe a categoria "${name}".`);

  if (!input.id) return ok({ id: (await insertCategory({ name, tracksLampHours: Boolean(input.tracksLampHours) })).id });
  const current = await findCategory(input.id);
  if (!current) return failure("NOT_FOUND", "Categoria não encontrada.");
  await updateCategory(current.id, {
    name,
    tracksLampHours: input.tracksLampHours === undefined ? current.tracksLampHours : Boolean(input.tracksLampHours),
    active: input.active === undefined ? current.active : Boolean(input.active),
  });
  return ok({ id: current.id });
}
