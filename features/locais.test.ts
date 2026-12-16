import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Person } from "../contracts/types";
import { canEditPlaces, type SectorAccess } from "../shared/sector-access";
import { STOCK_FEATURES, TECH_FEATURES, createWorld, type World } from "../tests/support/fake-world";
import { editAsset } from "./edit-asset/service";
import { getAsset } from "./get-asset/service";
import { addPlaceAdmin, getPlaces, listPlaceAdmins, mergeLocations, removePlaceAdmin, reverseMerge, saveArea, saveLocation, saveUnit } from "./manage-places/service";
import { moveAsset } from "./move-asset/service";
import { registerAsset } from "./register-asset/service";
import { resolveLabel } from "./resolve-label/service";
import { reverseAssetEvent } from "./reverse-asset-event/service";
import { registerStockItem } from "./save-stock-item/service";

// Locais da instituição (FEM > Unidade > Bloco > Sala), a mescla de duplicados e a etiqueta patrimonial antiga. Casos
// de uso de verdade sobre um banco em memória.

const current = vi.hoisted(() => ({ world: null as unknown }));
const world = () => current.world as World;

vi.mock("../shared/stores/unit-of-work", () => ({
  inTransaction: (work: Parameters<World["run"]>[0]) => world().run(work),
}));
vi.mock("../shared/stores/asset-store", () => ({
  findAssetRecord: (assetId: string) => world().findAssetRecord(assetId),
  listAssetEvents: (assetId: string) => world().listAssetEvents(assetId),
  listUnlabeledAssetRecords: (sectorId: string) => world().listUnlabeledAssetRecords(sectorId),
  findAssetByLegacyTag: (tag: string) => world().findAssetByLegacyTag(tag),
}));
vi.mock("../shared/stores/sector-store", () => ({
  findSector: (id: string) => world().findSector(id),
}));
vi.mock("../shared/stores/team-store", () => ({
  listTeams: () => world().listTeams(),
  listTeamMembers: () => world().listTeamMembers(),
  countAssetsByTeam: () => world().countAssetsByTeam(),
  listTeamsOf: (email: string) => world().listTeamsOf(email),
  upsertTeamMember: (values: Parameters<World["upsertTeamMember"]>[0]) => world().upsertTeamMember(values),
  deleteTeamMember: (teamId: string, email: string) => world().deleteTeamMember(teamId, email),
  latestAcceptances: (assetIds: string[], email: string) => world().latestAcceptances(assetIds, email),
}));
vi.mock("../shared/stores/label-store", () => ({
  findLabel: (code: string) => world().findLabel(code),
}));
vi.mock("../shared/stores/place-store", () => ({
  listUnits: () => world().listUnits(),
  listAreas: () => world().listAreas(),
  listLocationPlaces: () => world().listLocationPlaces(),
  countByLocation: () => world().countByLocation(),
  listMerges: (limit: number) => world().listMerges(limit),
  listLocationAdmins: () => world().listLocationAdmins(),
  upsertLocationAdmin: (values: Parameters<World["upsertLocationAdmin"]>[0]) => world().upsertLocationAdmin(values),
  deleteLocationAdmin: (email: string) => world().deleteLocationAdmin(email),
}));

function unwrap<T>(result: OperationResult<T>): T {
  if (!result.success) throw new Error(`Esperava sucesso, veio: ${result.error.code} ${result.error.message}`);
  return result.data;
}

function failureOf(result: OperationResult<unknown>): { code: string; message: string } {
  if (result.success) throw new Error("Esperava falha, veio sucesso.");
  return { code: result.error.code, message: result.error.message };
}

const ANA: Person = { email: "ana@escola.test", name: "Ana" };
const LOCAIS: Person = { email: "locais@escola.test", name: "Cuida dos Locais" };

let tiAdmin: SectorAccess;
let almoxAdmin: SectorAccess;
let notebooks: { id: string };

beforeEach(() => {
  current.world = createWorld();
  const ti = world().addSector("Tecnologia", TECH_FEATURES, "tecnologia");
  const almox = world().addSector("Almoxarifado", STOCK_FEATURES, "almoxarifado");
  tiAdmin = world().access(ti, "admin", [], ANA);
  almoxAdmin = world().access(almox, "admin", [], { email: "bia@escola.test", name: "Bia" });
  notebooks = world().addCategory("Notebook");
});

async function registerNotebook(assetNumber: string, locationId: string, extra: Record<string, unknown> = {}): Promise<string> {
  return unwrap(await registerAsset(tiAdmin, { assetNumber, categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId, ...extra })).assetId;
}

describe("quem cuida dos locais", () => {
  it("entra na tela quem administra os locais ou algum setor; agente não", () => {
    const agent = world().access(world().sectors[0], "agent", ["register"]);
    expect(canEditPlaces({ viewer: ANA, sectors: [tiAdmin], isLocationAdmin: false })).toBe(true);
    expect(canEditPlaces({ viewer: LOCAIS, sectors: [], isLocationAdmin: true })).toBe(true);
    expect(canEditPlaces({ viewer: ANA, sectors: [agent], isLocationAdmin: false })).toBe(false);
  });

  it("o admin do portal inclui e tira quem administra os locais (precisa de conta no portal)", async () => {
    const findPerson = async (email: string) => (email === LOCAIS.email ? LOCAIS : null);
    unwrap(await addPlaceAdmin(ANA, { email: " LOCAIS@escola.test " }, findPerson));
    expect(unwrap(await listPlaceAdmins())).toEqual([LOCAIS]);
    expect(failureOf(await addPlaceAdmin(ANA, { email: "ninguem@escola.test" }, findPerson)).code).toBe("NO_ACCOUNT");
    unwrap(await removePlaceAdmin({ email: LOCAIS.email }));
    expect(unwrap(await listPlaceAdmins())).toEqual([]);
  });
});

describe("unidades, blocos e locais", () => {
  it("o bloco diz a unidade; o rótulo é Unidade · Bloco · Sala, sem a raiz FEM", async () => {
    const colegio = unwrap(await saveUnit({ name: "Colégio Erasto Gaertner" }));
    const blocoB = unwrap(await saveArea({ name: "Bloco B", unitId: colegio.id }));
    const sala = unwrap(await saveLocation({ name: "  Sala   204 ", areaId: blocoB.id, unitId: "ignorado" }));
    expect(world().location(sala.id)).toMatchObject({ name: "Sala 204", unitId: colegio.id, areaId: blocoB.id, nameKey: "sala 204" });
    const places = unwrap(await getPlaces(true));
    expect(places.locations.find((location) => location.id === sala.id)?.label).toBe("Colégio Erasto Gaertner · Bloco B · Sala 204");
  });

  it("não deixa repetir o mesmo nome no mesmo lugar (acento, zero à esquerda e abreviação não contam)", async () => {
    const blocoA = unwrap(await saveArea({ name: "Bloco A" }));
    unwrap(await saveLocation({ name: "Laboratório de Informática 1", areaId: blocoA.id }));
    expect(failureOf(await saveLocation({ name: "Lab. de Informatica 01", areaId: blocoA.id }))).toEqual({
      code: "DUPLICATE",
      message: "Já existe: Bloco A · Laboratório de Informática 1. Use este local.",
    });
    // Em outro bloco, ou direto em FEM, o mesmo nome pode existir.
    const blocoC = unwrap(await saveArea({ name: "Bloco C" }));
    unwrap(await saveLocation({ name: "Laboratório de Informática 1", areaId: blocoC.id }));
    unwrap(await saveLocation({ name: "Laboratório de Informática 1" }));
    expect(failureOf(await saveArea({ name: "bl. a" })).code).toBe("DUPLICATE");
    expect(failureOf(await saveUnit({ name: "" })).code).toBe("VALIDATION");
  });

  it("desativar libera o nome; reativar confere de novo", async () => {
    const first = unwrap(await saveLocation({ name: "Sala 1" }));
    unwrap(await saveLocation({ id: first.id, name: "Sala 1", active: false }));
    const second = unwrap(await saveLocation({ name: "Sala 01" }));
    expect(second.id).not.toBe(first.id);
    expect(failureOf(await saveLocation({ id: first.id, name: "Sala 1", active: true })).code).toBe("DUPLICATE");
  });

  it("aponta os duplicados que vieram de antes (mesmo lugar, mesma chave)", async () => {
    const one = world().addLocation("Sala 01");
    const two = world().addLocation("Sl. 1");
    world().addLocation("Sala 10");
    expect(unwrap(await getPlaces(false)).duplicates).toEqual([{ label: "Sala 01", locationIds: [one.id, two.id] }]);
  });
});

describe("mescla de locais", () => {
  it("leva equipamentos e itens de estoque para o destino, registra no histórico e desativa a origem", async () => {
    const origem = world().addLocation("Sala 01");
    const destino = world().addLocation("Sala 1");
    const a = await registerNotebook("PAT-1001", origem.id);
    const b = await registerNotebook("PAT-1002", origem.id);
    const c = await registerNotebook("PAT-1003", destino.id);
    const paper = unwrap(await registerStockItem(almoxAdmin, { name: "Papel A4", unit: "resma", minQuantity: "0", initialQuantity: "5", locationId: origem.id })).itemId;

    const merged = unwrap(await mergeLocations(LOCAIS, { fromId: origem.id, toId: destino.id }));
    expect(merged).toMatchObject({ assets: 2, stockItems: 1 });
    expect([a, b, c].map((id) => world().asset(id).locationId)).toEqual([destino.id, destino.id, destino.id]);
    expect(world().stockItem(paper).locationId).toBe(destino.id);
    expect(world().location(origem.id)).toMatchObject({ active: false, mergedIntoId: destino.id });
    expect(world().eventsOf(a)[0]).toMatchObject({
      type: "moved",
      actorName: "Cuida dos Locais",
      data: { kind: "moved", fromLocationName: "Sala 01", toLocationName: "Sala 1", reason: "Mescla de locais", mergeId: merged.mergeId },
    });
    expect(world().eventsOf(c).map((event) => event.type)).toEqual(["registered"]);
    expect(world().merges[0]).toMatchObject({ fromLabel: "Sala 01", toLabel: "Sala 1", assetCount: 2, stockItemIds: [paper] });

    // O equipamento não volta sozinho: a mudança da mescla só se desfaz desfazendo a mescla.
    const detail = unwrap(await getAsset(tiAdmin, a));
    expect(detail.events[0]).toMatchObject({ canReverse: false });
    expect(failureOf(await reverseAssetEvent(tiAdmin, { eventId: world().eventsOf(a)[0].id, reason: "Errado" })).message).toContain("desfaça a mescla");
  });

  it("recusa mesclar no mesmo local, em local desativado ou um local já mesclado", async () => {
    const one = world().addLocation("Sala 01");
    const two = world().addLocation("Sala 1");
    const closed = world().addLocation("Sala antiga", false);
    expect(failureOf(await mergeLocations(LOCAIS, { fromId: one.id, toId: one.id })).code).toBe("VALIDATION");
    expect(failureOf(await mergeLocations(LOCAIS, { fromId: one.id, toId: closed.id })).code).toBe("VALIDATION");
    unwrap(await mergeLocations(LOCAIS, { fromId: one.id, toId: two.id }));
    const three = world().addLocation("Sala um");
    expect(failureOf(await mergeLocations(LOCAIS, { fromId: one.id, toId: three.id })).code).toBe("MERGED");
    expect(failureOf(await saveLocation({ id: one.id, name: "Sala 01", active: true })).code).toBe("MERGED");
  });

  it("desfazer devolve o que ainda está onde a mescla deixou; quem mudou depois fica onde está", async () => {
    const origem = world().addLocation("Sala 01");
    const destino = world().addLocation("Sala 1");
    const oficina = world().addLocation("Oficina");
    const a = await registerNotebook("PAT-1001", origem.id);
    const b = await registerNotebook("PAT-1002", origem.id);
    const merge = unwrap(await mergeLocations(LOCAIS, { fromId: origem.id, toId: destino.id }));
    unwrap(await moveAsset(tiAdmin, { assetId: b, locationId: oficina.id, reason: "" }));

    const back = unwrap(await reverseMerge(LOCAIS, { mergeId: merge.mergeId, reason: "Não eram a mesma sala" }));
    expect(back).toMatchObject({ assets: 1, skipped: 1, stockItems: 0 });
    expect(world().asset(a).locationId).toBe(origem.id);
    expect(world().asset(b).locationId).toBe(oficina.id);
    expect(world().location(origem.id)).toMatchObject({ active: true, mergedIntoId: null });
    expect(world().eventsOf(a)[0]).toMatchObject({ type: "reversal", data: { kind: "reversal", reversedType: "moved", reason: "Não eram a mesma sala" } });
    expect(world().eventsOf(a)[1]).toMatchObject({ type: "moved", reversedByEventId: world().eventsOf(a)[0].id });
    // O estorno é outro registro de mescla e não se estorna; a mescla não se desfaz duas vezes.
    expect(world().merges.map((item) => [item.reversesMergeId, item.reversedByMergeId])).toEqual([
      [null, world().merges[1].id],
      [merge.mergeId, null],
    ]);
    expect(failureOf(await reverseMerge(LOCAIS, { mergeId: merge.mergeId, reason: "" })).code).toBe("ALREADY_REVERSED");
    expect(failureOf(await reverseMerge(LOCAIS, { mergeId: back.mergeId, reason: "" })).code).toBe("NOT_REVERSIBLE");
  });

  it("desfazer a mescla de dois duplicados volta a ter os dois, e o duplicado volta a ser apontado", async () => {
    const origem = world().addLocation("Sala 01");
    const destino = world().addLocation("Sala 1");
    const merge = unwrap(await mergeLocations(LOCAIS, { fromId: origem.id, toId: destino.id }));
    expect(unwrap(await getPlaces(true)).duplicates).toEqual([]);
    unwrap(await reverseMerge(LOCAIS, { mergeId: merge.mergeId, reason: "" }));
    expect(world().location(origem.id)).toMatchObject({ active: true, nameKey: `sala 1 ~${origem.id}` });
    expect(unwrap(await getPlaces(true)).duplicates).toEqual([{ label: "Sala 01", locationIds: [origem.id, destino.id] }]);
  });
});

describe("etiqueta patrimonial antiga", () => {
  it("é um campo próprio, único e buscável pela leitura de etiqueta", async () => {
    const sala = world().addLocation("Sala 101");
    const assetId = await registerNotebook("PAT-1001", sala.id, { legacyTag: " 004.512 " });
    expect(world().asset(assetId).legacyTag).toBe("004512");
    expect(failureOf(await registerAsset(tiAdmin, { assetNumber: "PAT-1002", categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: sala.id, legacyTag: "004512" }))).toEqual({
      code: "DUPLICATE",
      message: "A etiqueta patrimonial 004512 já está em outro equipamento.",
    });

    expect(unwrap(await resolveLabel(world().portal(tiAdmin), "004512"))).toMatchObject({ kind: "asset", assetId, sectorSlug: "tecnologia" });
    expect(unwrap(await resolveLabel(world().portal(almoxAdmin), "004512"))).toEqual({ kind: "other_sector", code: "004512", sectorName: "Tecnologia" });
    expect(unwrap(await resolveLabel(world().portal(tiAdmin), "999"))).toMatchObject({ kind: "not_found" });

    // A correção registra a mudança no histórico, como qualquer campo.
    unwrap(await editAsset(tiAdmin, { assetId, fields: { assetNumber: "PAT-1001", categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: sala.id, legacyTag: "4513" } }));
    expect(world().eventsOf(assetId)[0]).toMatchObject({ type: "edited", data: { changes: [{ field: "legacyTag", from: "004512", to: "4513" }] } });
  });
});
