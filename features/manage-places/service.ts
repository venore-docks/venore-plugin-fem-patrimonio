import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { DuplicateGroup, LocationAdminItem, LocationMergeView, LocationOption, Person, PlacesData } from "../../contracts/types";
import type { FindPerson } from "../../shared/people";
import { failure, ok } from "../../shared/results";
import { mergeMoveData, mergeProblem, mergeReversalData } from "../../shared/rules/merges";
import { areaScope, cleanPlaceName, locationScope, placeKey } from "../../shared/rules/places";
import { cleanText, isEmail, normalizeEmail } from "../../shared/rules/text";
import {
  countByLocation,
  deleteLocationAdmin,
  listAreas,
  listLocationAdmins,
  listLocationPlaces,
  listMerges,
  listUnits,
  upsertLocationAdmin,
  type LocationPlace,
} from "../../shared/stores/place-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Locais da instituição: FEM > Unidade > Bloco/área > Sala. A lista é uma só para todos os setores. Quem administra os
// locais (definido em /admin/patrimonio) cria unidades e blocos e mescla locais duplicados; quem administra um setor
// cria e corrige locais escolhendo unidade e bloco das listas. Nada se apaga: o que sai de uso é desativado, e a mescla
// se desfaz com um estorno.

const MERGES_SHOWN = 30;

export function toLocationOption(place: LocationPlace): LocationOption {
  return { id: place.id, name: place.name, label: place.label, unitId: place.unitId, areaId: place.areaId, active: place.active };
}

/** Grupos de locais ativos com o mesmo nome comparável no mesmo lugar: sobraram de antes da chave e pedem mescla. */
export function findDuplicates(places: readonly LocationPlace[]): DuplicateGroup[] {
  const groups = new Map<string, LocationPlace[]>();
  for (const place of places) {
    if (!place.active) continue;
    const key = `${place.scope}|${placeKey(place.name)}`;
    groups.set(key, [...(groups.get(key) ?? []), place]);
  }
  return [...groups.values()].filter((group) => group.length > 1).map((group) => ({ label: group[0].label, locationIds: group.map((place) => place.id) }));
}

export async function getPlaces(canManage: boolean): Promise<OperationResult<PlacesData>> {
  const [units, areas, places, counts, merges] = await Promise.all([listUnits(), listAreas(), listLocationPlaces(), countByLocation(), listMerges(MERGES_SHOWN)]);
  const labelOf = new Map(places.map((place) => [place.id, place.label]));
  const locations: LocationAdminItem[] = places.map((place) => ({
    ...toLocationOption(place),
    unitName: place.unitName,
    areaName: place.areaName,
    assetCount: counts.get(place.id)?.assets ?? 0,
    stockCount: counts.get(place.id)?.stock ?? 0,
    mergedIntoLabel: place.mergedIntoId ? (labelOf.get(place.mergedIntoId) ?? null) : null,
  }));
  const mergeViews: LocationMergeView[] = merges.map((merge) => ({
    id: merge.id,
    at: merge.occurredAt.toISOString(),
    actorName: merge.actorName,
    fromLabel: merge.fromLabel,
    toLabel: merge.toLabel,
    assetCount: merge.assetCount,
    stockCount: merge.stockItemIds.length,
    reversed: Boolean(merge.reversedByMergeId),
    isReversal: Boolean(merge.reversesMergeId),
  }));
  return ok({
    units: units.map((unit) => ({ id: unit.id, name: unit.name, active: unit.active })),
    areas: areas.map((area) => ({ id: area.id, name: area.name, active: area.active, unitId: area.unitId, unitName: area.unitName })),
    locations,
    duplicates: findDuplicates(places),
    merges: mergeViews,
    canManagePlaces: canManage,
  });
}

function activeFlag(value: unknown, current: boolean): boolean {
  return value === undefined ? current : Boolean(value);
}

// ---------------------------------------------------------------------------------------------------------------
// Unidades e blocos (só quem administra os locais)

export type SaveUnitInput = { id?: string | null; name: unknown; active?: unknown };

export async function saveUnit(input: SaveUnitInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanPlaceName(input.name, 80);
  const nameKey = placeKey(name);
  if (!nameKey) return failure("VALIDATION", "Informe o nome da unidade.");
  return inTransaction(async (unit) => {
    const current = input.id ? await unit.findUnit(input.id) : null;
    if (input.id && !current) return failure("NOT_FOUND", "Unidade não encontrada.");
    const active = activeFlag(input.active, current?.active ?? true);
    if (active && (await unit.activeUnitWithKey(nameKey, current?.id ?? null))) return failure("DUPLICATE", `Já existe a unidade "${name}".`);
    if (!current) return ok({ id: (await unit.insertUnit({ name, nameKey })).id });
    await unit.updateUnit(current.id, { name, nameKey, active });
    return ok({ id: current.id });
  });
}

export type SaveAreaInput = { id?: string | null; name: unknown; unitId?: unknown; active?: unknown };

export async function saveArea(input: SaveAreaInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanPlaceName(input.name, 60);
  const nameKey = placeKey(name);
  if (!nameKey) return failure("VALIDATION", "Informe o nome do bloco ou área.");
  return inTransaction(async (unit) => {
    const current = input.id ? await unit.findArea(input.id) : null;
    if (input.id && !current) return failure("NOT_FOUND", "Bloco não encontrado.");
    // A unidade de um bloco não muda depois de criado (os locais dele iriam junto sem registro).
    let unitId = current ? current.unitId : String(input.unitId ?? "") || null;
    if (!current && unitId) {
      const found = await unit.findUnit(unitId);
      if (!found || !found.active) return failure("VALIDATION", "Unidade não encontrada.");
      unitId = found.id;
    }
    const scope = areaScope(unitId);
    const active = activeFlag(input.active, current?.active ?? true);
    if (active && (await unit.activeAreaWithKey(scope, nameKey, current?.id ?? null))) return failure("DUPLICATE", `Já existe o bloco "${name}" neste lugar.`);
    if (!current) return ok({ id: (await unit.insertArea({ name, nameKey, unitId, scope })).id });
    await unit.updateArea(current.id, { name, nameKey, active });
    return ok({ id: current.id });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Locais (quem administra os locais ou algum setor)

export type SaveLocationInput = { id?: string | null; name: unknown; unitId?: unknown; areaId?: unknown; active?: unknown };

export async function saveLocation(input: SaveLocationInput): Promise<OperationResult<{ id: string }>> {
  const name = cleanPlaceName(input.name, 80);
  const nameKey = placeKey(name);
  if (!nameKey) return failure("VALIDATION", "Informe o nome do local.");
  return inTransaction(async (unit) => {
    const current = input.id ? await unit.findLocation(input.id) : null;
    if (input.id && !current) return failure("NOT_FOUND", "Local não encontrado.");

    // O bloco diz a unidade; sem bloco, vale a unidade escolhida (ou nenhuma: direto em FEM). Lista desativada só
    // continua valendo para quem já estava nela.
    const areaId = String(input.areaId ?? "") || null;
    let unitId = String(input.unitId ?? "") || null;
    if (areaId) {
      const area = await unit.findArea(areaId);
      if (!area || (!area.active && area.id !== current?.areaId)) return failure("VALIDATION", "Bloco não encontrado.");
      unitId = area.unitId;
    } else if (unitId) {
      const found = await unit.findUnit(unitId);
      if (!found || (!found.active && found.id !== current?.unitId)) return failure("VALIDATION", "Unidade não encontrada.");
    }
    const scope = locationScope(unitId, areaId);
    const active = activeFlag(input.active, current?.active ?? true);
    if (active && current?.mergedIntoId) return failure("MERGED", "Este local foi mesclado em outro. Para usá-lo de novo, desfaça a mescla.");
    if (active) {
      const same = await unit.activeLocationWithKey(scope, nameKey, current?.id ?? null);
      if (same) {
        const label = (await unit.findLocationLabel(same.id)) ?? same.name;
        return failure("DUPLICATE", `Já existe: ${label}. Use este local.`);
      }
    }
    if (!current) return ok({ id: (await unit.insertLocation({ name, nameKey, unitId, areaId, scope })).id });
    await unit.updateLocation(current.id, { name, nameKey, unitId, areaId, scope, active });
    return ok({ id: current.id });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Mescla (só quem administra os locais)

export type MergeResult = OperationResult<{ mergeId: string; assets: number; stockItems: number }>;

export async function mergeLocations(actor: Person, input: { fromId: unknown; toId: unknown }): Promise<MergeResult> {
  const fromId = String(input.fromId ?? "");
  const toId = String(input.toId ?? "");
  return inTransaction(async (unit) => {
    // Sempre na mesma ordem (id), para duas mesclas ao mesmo tempo não se travarem uma à outra.
    const [firstId, secondId] = [fromId, toId].sort();
    const first = firstId ? await unit.lockLocation(firstId) : null;
    const second = secondId && secondId !== firstId ? await unit.lockLocation(secondId) : first;
    const from = [first, second].find((row) => row?.id === fromId) ?? null;
    const to = [first, second].find((row) => row?.id === toId) ?? null;
    const problem = mergeProblem(from, to);
    if (!problem.success) return problem;
    if (!from || !to) return failure("NOT_FOUND", "Local não encontrado.");
    if (from.mergedIntoId) return failure("MERGED", "Este local já foi mesclado em outro.");

    const fromLabel = (await unit.findLocationLabel(from.id)) ?? from.name;
    const toLabel = (await unit.findLocationLabel(to.id)) ?? to.name;
    const assetIds = await unit.moveAllAssets(from.id, to.id);
    const stockItemIds = await unit.moveStockItems(from.id, to.id);
    const merge = await unit.insertMerge({ fromLocationId: from.id, toLocationId: to.id, fromLabel, toLabel, assetCount: assetIds.length, stockItemIds, actor });
    for (const assetId of assetIds) {
      await unit.insertEvent({ assetId, type: "moved", data: mergeMoveData({ id: from.id, label: fromLabel }, { id: to.id, label: toLabel }, merge.id), laborCents: null, actor });
    }
    await unit.updateLocation(from.id, { active: false, mergedIntoId: to.id });
    return ok({ mergeId: merge.id, assets: assetIds.length, stockItems: stockItemIds.length });
  });
}

export type ReverseMergeResult = OperationResult<{ mergeId: string; assets: number; stockItems: number; skipped: number }>;

/**
 * Estorno da mescla: o local de origem volta a valer e cada equipamento que ainda está onde a mescla deixou volta para
 * ele (com um estorno no histórico). Quem já mudou de lugar depois fica onde está. Os itens de estoque também voltam.
 */
export async function reverseMerge(actor: Person, input: { mergeId: unknown; reason: unknown }): Promise<ReverseMergeResult> {
  const mergeId = String(input.mergeId ?? "");
  const reason = cleanText(input.reason, 200);
  return inTransaction(async (unit) => {
    const merge = mergeId ? await unit.lockMerge(mergeId) : null;
    if (!merge) return failure("NOT_FOUND", "Mescla não encontrada.");
    if (merge.reversesMergeId) return failure("NOT_REVERSIBLE", "Um estorno não se estorna.");
    if (merge.reversedByMergeId) return failure("ALREADY_REVERSED", "Esta mescla já foi desfeita.");

    const [firstId, secondId] = [merge.fromLocationId, merge.toLocationId].sort();
    await unit.lockLocation(firstId);
    await unit.lockLocation(secondId);
    const from = await unit.findLocation(merge.fromLocationId);
    if (!from) return failure("NOT_FOUND", "Local de origem não encontrado.");
    // Mesclar dois duplicados e desfazer volta a ter os dois, como antes: se o nome comparável da origem já está em uso
    // (quase sempre pelo próprio destino), ela volta com a chave marcada, como a migração fez com os duplicados antigos,
    // e reaparece em "Possíveis duplicados".
    const baseKey = from.nameKey.split(" ~")[0];
    const clash = await unit.activeLocationWithKey(from.scope, baseKey, from.id);
    const nameKey = clash ? `${baseKey} ~${from.id}` : baseKey;

    let back = 0;
    let skipped = 0;
    for (const event of await unit.listMergeEvents(merge.id)) {
      if (!(await unit.moveAssetBack(event.assetId, merge.fromLocationId, merge.toLocationId))) {
        skipped += 1;
        continue;
      }
      const reversal = await unit.insertEvent({
        assetId: event.assetId,
        type: "reversal",
        data: mergeReversalData({ occurredAt: event.occurredAt.toISOString() }, merge.fromLabel, merge.toLabel, reason),
        laborCents: null,
        actor,
        reversesEventId: event.id,
      });
      await unit.markReversed(event.id, reversal.id);
      back += 1;
    }
    const stockBack = await unit.moveStockItems(merge.toLocationId, merge.fromLocationId, merge.stockItemIds);
    await unit.updateLocation(from.id, { active: true, mergedIntoId: null, nameKey });
    const reversal = await unit.insertMerge({
      fromLocationId: merge.toLocationId,
      toLocationId: merge.fromLocationId,
      fromLabel: merge.toLabel,
      toLabel: merge.fromLabel,
      assetCount: back,
      stockItemIds: stockBack,
      actor,
      reversesMergeId: merge.id,
    });
    await unit.markMergeReversed(merge.id, reversal.id);
    return ok({ mergeId: reversal.id, assets: back, stockItems: stockBack.length, skipped });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Quem administra os locais (em /admin/patrimonio)

export async function listPlaceAdmins(): Promise<OperationResult<Person[]>> {
  const rows = await listLocationAdmins();
  return ok(rows.map((row) => ({ email: row.email, name: row.name })));
}

export async function addPlaceAdmin(actor: Person, input: { email: unknown }, findPerson: FindPerson): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  const person = await findPerson(email);
  if (!person) return failure("NO_ACCOUNT", `Não há conta no portal com o e-mail ${email}.`);
  await upsertLocationAdmin({ email: person.email, name: person.name, addedByName: actor.name });
  return ok({ email: person.email });
}

export async function removePlaceAdmin(input: { email: unknown }): Promise<OperationResult<{ email: string }>> {
  const email = normalizeEmail(input.email);
  if (!email) return failure("VALIDATION", "Informe o e-mail da pessoa.");
  await deleteLocationAdmin(email);
  return ok({ email });
}
