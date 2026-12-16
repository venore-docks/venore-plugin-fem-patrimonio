import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationResult } from "@venore/plugin-sdk";
import { parseAssetFilter } from "../shared/links";
import type { Access, SectorAccess } from "../shared/sector-access";
import { STOCK_FEATURES, TECH_FEATURES, createWorld, type World } from "../tests/support/fake-world";
import { changeAssetStatus } from "./change-asset-status/service";
import { deleteAsset } from "./delete-asset/service";
import { deleteFreeLabels } from "./delete-labels/service";
import { deleteRecord } from "./delete-records/service";
import { editAsset } from "./edit-asset/service";
import { generateLabels } from "./generate-labels/service";
import { getAsset } from "./get-asset/service";
import { linkLabel } from "./link-label/service";
import { saveCategory } from "./manage-catalog/service";
import { listAssets } from "./list-assets/service";
import { moveAsset } from "./move-asset/service";
import { registerAsset } from "./register-asset/service";
import { registerIntervention } from "./register-intervention/service";
import { resolveLabel } from "./resolve-label/service";
import { reverseAssetEvent } from "./reverse-asset-event/service";

// Os cenários de equipamentos e etiquetas, rodando os casos de uso de verdade sobre um banco em memória. Os de setores,
// empréstimo e estoque ficam em setores.test.ts.

const current = vi.hoisted(() => ({ world: null as unknown }));
const world = () => current.world as World;

vi.mock("../shared/stores/unit-of-work", () => ({
  inTransaction: (work: Parameters<World["run"]>[0]) => world().run(work),
}));
vi.mock("../shared/stores/asset-store", () => ({
  findAssetRecord: (assetId: string) => world().findAssetRecord(assetId),
  listAssetRecords: (sectorId: string) => world().listAssetRecords(sectorId),
  listUnlabeledAssetRecords: (sectorId: string) => world().listUnlabeledAssetRecords(sectorId),
  listAssetEvents: (assetId: string) => world().listAssetEvents(assetId),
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
  categoryHasBatches: (categoryId: string) => world().categoryHasBatches(categoryId),
}));
vi.mock("../shared/stores/place-store", () => ({
  listLocationPlaces: () => world().listLocationPlaces(),
}));
vi.mock("../shared/stores/supplier-store", () => ({
  listSuppliers: () => world().listSuppliers(),
}));
vi.mock("../shared/stores/catalog-store", () => ({
  listCategories: (sectorId: string) => world().listCategories(sectorId),
  findCategory: (id: string) => world().findCategory(id),
  findCategoryByPrefix: (prefix: string) => world().findCategoryByPrefix(prefix),
  insertCategory: (values: Parameters<World["insertCategory"]>[0]) => world().insertCategory(values),
  updateCategory: (id: string, values: Parameters<World["updateCategory"]>[1]) => world().updateCategory(id, values),
}));

// Quem é quem: a TI tem um agente com tudo liberado menos valores (technician), a administradora do setor (manager) e
// um agente só de consulta (reader). O almoxarife (outsider) atua só no Almoxarifado.
let technician: SectorAccess;
let manager: SectorAccess;
let reader: SectorAccess;
let outsider: Access;

function unwrap<T>(result: OperationResult<T>): T {
  if (!result.success) throw new Error(`Esperava sucesso, veio: ${result.error.code} ${result.error.message}`);
  return result.data;
}

function failureOf(result: OperationResult<unknown>): { code: string; message: string } {
  if (result.success) throw new Error("Esperava falha, veio sucesso.");
  return { code: result.error.code, message: result.error.message };
}

let sala101: { id: string };
let oficina: { id: string };
let projetor: { id: string };
let notebook: { id: string };

beforeEach(() => {
  current.world = createWorld();
  const ti = world().addSector("Tecnologia", TECH_FEATURES, "tecnologia");
  const almoxarifado = world().addSector("Almoxarifado", STOCK_FEATURES, "almoxarifado");
  technician = world().access(ti, "agent", ["register", "intervene", "move", "lend", "labels"]);
  manager = world().access(ti, "admin", [], { email: "gestor@escola.test", name: "Gestora" });
  reader = world().access(ti, "agent");
  outsider = world().portal(world().access(almoxarifado, "admin", [], { email: "almoxarife@escola.test", name: "Almoxarife" }));
  sala101 = world().addLocation("Sala 101");
  oficina = world().addLocation("Oficina da TI");
  projetor = world().addCategory("Projetor", { tracksLampHours: true });
  notebook = world().addCategory("Notebook");
});

function projectorForm(overrides: Record<string, unknown> = {}) {
  return { assetNumber: "pat-0702", categoryId: projetor.id, brand: "Epson", model: "PowerLite X49", locationId: sala101.id, lampHours: "100", lampLifeHours: "3500", ...overrides };
}

async function registerProjector(overrides: Record<string, unknown> = {}): Promise<string> {
  return unwrap(await registerAsset(technician, projectorForm(overrides))).assetId;
}

describe("etiqueta lida no equipamento", () => {
  it("etiqueta livre leva ao cadastro; depois de cadastrado, a mesma etiqueta abre a ficha", async () => {
    world().addLabel("EVCDP3");
    expect(unwrap(await resolveLabel(world().portal(technician), "evc-dp3"))).toMatchObject({ kind: "free", code: "EVCDP3", canRegister: true, unlabeled: [] });

    const assetId = await registerProjector({ labelCode: "evc-dp3" });

    expect(unwrap(await resolveLabel(world().portal(technician), "EVCDP3"))).toEqual({ kind: "asset", code: "EVCDP3", assetId, sectorSlug: "tecnologia" });
    expect(world().asset(assetId)).toMatchObject({ assetNumber: "PAT-0702", labelCode: "EVCDP3", status: "in_use", lampHours: 100 });
    expect(world().label("EVCDP3")).toMatchObject({ targetType: "asset", targetId: assetId });
    expect(world().eventsOf(assetId).map((event) => event.type)).toEqual(["registered"]);
  });

  it("código que o Patrimônio não gerou: não encontrada", async () => {
    expect(unwrap(await resolveLabel(world().portal(technician), "PAT-0702"))).toEqual({ kind: "not_found", code: "PAT0702" });
    expect(unwrap(await resolveLabel(world().portal(technician), "EVCDP3"))).toEqual({ kind: "not_found", code: "EVCDP3" });
  });

  it("quem não atua no setor só fica sabendo de que setor é a etiqueta", async () => {
    world().addLabel("EVCDP3");
    const assetId = await registerProjector({ labelCode: "EVCDP3" });
    const seen = unwrap(await resolveLabel(outsider, "EVCDP3"));
    expect(seen).toEqual({ kind: "other_sector", code: "EVCDP3", sectorName: "Tecnologia" });
    expect(JSON.stringify(seen)).not.toContain(assetId);
  });

  it("etiqueta livre lida por quem não cadastra: não oferece cadastro nem lista equipamentos", async () => {
    world().addLabel("EVCDP3");
    await registerProjector();
    expect(unwrap(await resolveLabel(world().portal(reader), "EVCDP3"))).toMatchObject({ kind: "free", canRegister: false, unlabeled: [] });
  });

  it("uma etiqueta identifica um equipamento só", async () => {
    world().addLabel("EVCDP3");
    await registerProjector({ labelCode: "EVCDP3" });
    const second = await registerAsset(technician, projectorForm({ assetNumber: "PAT-0703", labelCode: "EVCDP3" }));
    expect(failureOf(second)).toEqual({ code: "LABEL", message: "A etiqueta EVC DP3 já está em uso." });
    expect(world().assets).toHaveLength(1);
  });

  it("etiqueta que não existe não cadastra nada", async () => {
    expect(failureOf(await registerAsset(technician, projectorForm({ labelCode: "AAAAAA" })))).toEqual({ code: "LABEL", message: "A etiqueta AAA AAA não existe." });
    expect(world().assets).toHaveLength(0);
  });

  it("equipamento cadastrado sem etiqueta recebe uma livre depois; a etiqueta não se troca", async () => {
    world().addLabel("EVCDP3");
    world().addLabel("FGHJKM");
    const assetId = await registerProjector();
    expect(unwrap(await resolveLabel(world().portal(technician), "EVCDP3"))).toMatchObject({ kind: "free", unlabeled: [{ id: assetId, label: "PAT-0702 · Projetor Epson PowerLite X49 · Sala 101" }] });

    unwrap(await linkLabel(technician, { assetId, labelCode: "EVCDP3" }));
    expect(world().asset(assetId).labelCode).toBe("EVCDP3");
    expect(world().eventsOf(assetId)[0]).toMatchObject({ type: "edited", data: { kind: "edited", changes: [{ field: "labelCode", from: null, to: "EVCDP3" }] } });

    expect(failureOf(await linkLabel(technician, { assetId, labelCode: "FGHJKM" })).message).toBe("Este equipamento já tem etiqueta. A etiqueta não se troca.");
    expect(world().label("FGHJKM")).toMatchObject({ targetType: null });
  });

  it("a edição troca a etiqueta por uma livre do setor; a antiga volta a ficar livre e o histórico guarda a troca", async () => {
    world().addLabel("EVCDP3");
    world().addLabel("FGHJKM");
    const assetId = await registerProjector({ labelCode: "EVCDP3" });
    const fields = { assetNumber: "PAT-0702", categoryId: projetor.id, brand: "Epson", model: "PowerLite X49", lampHours: "100", lampLifeHours: "3500" };

    expect(failureOf(await editAsset(technician, { assetId, fields, labelCode: "QQQQQQ" }))).toEqual({ code: "LABEL", message: "A etiqueta QQQ QQQ não existe." });
    expect(failureOf(await editAsset(technician, { assetId, fields, labelCode: "EVCDP3" })).code).toBe("NOTHING_CHANGED");

    unwrap(await editAsset(technician, { assetId, fields: { ...fields, assetNumber: "004 512" }, labelCode: "fgh-jkm" }));
    expect(world().asset(assetId)).toMatchObject({ labelCode: "FGHJKM", assetNumber: "004512" });
    expect(world().label("FGHJKM")).toMatchObject({ targetType: "asset", targetId: assetId });
    expect(world().label("EVCDP3")).toMatchObject({ targetType: null, targetId: null });
    expect(world().eventsOf(assetId)[0].data).toEqual({
      kind: "edited",
      changes: [
        { field: "assetNumber", from: "PAT-0702", to: "004512" },
        { field: "labelCode", from: "EVCDP3", to: "FGHJKM" },
      ],
    });
    expect(unwrap(await resolveLabel(world().portal(technician), "FGHJKM"))).toMatchObject({ kind: "asset", assetId });
    expect(unwrap(await resolveLabel(world().portal(technician), "EVCDP3"))).toMatchObject({ kind: "free" });
  });
});

describe("cadastro", () => {
  it("recusa patrimônio repetido, categoria ou local desativados e situação Baixado", async () => {
    await registerProjector();
    expect(failureOf(await registerAsset(technician, projectorForm({ assetNumber: " PAT-0702 " })))).toEqual({ code: "DUPLICATE", message: "O patrimônio PAT-0702 já está cadastrado." });

    const oldCategory = world().addCategory("Retroprojetor", { active: false });
    expect(failureOf(await registerAsset(technician, projectorForm({ assetNumber: "PAT-1", categoryId: oldCategory.id }))).message).toBe("Escolha a categoria.");
    const closedRoom = world().addLocation("Sala demolida", false);
    expect(failureOf(await registerAsset(technician, projectorForm({ assetNumber: "PAT-1", locationId: closedRoom.id }))).message).toBe("Escolha o local.");
    expect(failureOf(await registerAsset(technician, projectorForm({ assetNumber: "PAT-1", status: "retired" }))).message).toBe("Situação inválida.");
    expect(world().assets).toHaveLength(1);
  });

  it("a TI não informa valor: o que vier é ignorado; o gestor informa", async () => {
    const byTechnician = await registerProjector({ purchasePriceCents: 350_000 });
    expect(world().asset(byTechnician).purchasePriceCents).toBeNull();

    const byManager = unwrap(await registerAsset(manager, projectorForm({ assetNumber: "PAT-0800", purchasePriceCents: 350_000 }))).assetId;
    expect(world().asset(byManager).purchasePriceCents).toBe(350_000);
  });

  it("horas de lâmpada só existem em categoria que controla lâmpada", async () => {
    const assetId = unwrap(await registerAsset(technician, projectorForm({ categoryId: notebook.id, brand: "Dell", model: "Latitude 3420" }))).assetId;
    expect(world().asset(assetId)).toMatchObject({ lampHours: null, lampLifeHours: null });
  });

  it("correção guarda o que mudou; sem mudança, nada é gravado; a correção da TI preserva o valor pago", async () => {
    const assetId = unwrap(await registerAsset(manager, projectorForm({ purchasePriceCents: 350_000 }))).assetId;
    const fields = { assetNumber: "PAT-0702", categoryId: projetor.id, brand: "Epson", model: "PowerLite X49", lampHours: "100", lampLifeHours: "3500" };

    expect(failureOf(await editAsset(technician, { assetId, fields })).code).toBe("NOTHING_CHANGED");
    expect(world().eventsOf(assetId)).toHaveLength(1);

    expect(unwrap(await editAsset(technician, { assetId, fields: { ...fields, serial: "X4HG-001", model: "PowerLite X51" } }))).toEqual({ assetId, changes: 2 });
    expect(world().asset(assetId)).toMatchObject({ serial: "X4HG-001", model: "PowerLite X51", purchasePriceCents: 350_000 });
    expect(world().eventsOf(assetId)[0].data).toEqual({
      kind: "edited",
      changes: [
        { field: "model", from: "PowerLite X49", to: "PowerLite X51" },
        { field: "serial", from: null, to: "X4HG-001" },
      ],
    });
  });
});

describe("intervenção", () => {
  it("registra o que foi feito, como o equipamento ficou e as horas de lâmpada", async () => {
    const assetId = await registerProjector({ lampHours: "3400" });
    const done = unwrap(await registerIntervention(technician, assetId, { type: "part_replacement", description: "Lâmpada queimada; trocada pela do estoque.", statusAfter: "in_use", lampHours: "0" }));

    expect(world().asset(assetId)).toMatchObject({ status: "in_use", lampHours: 0 });
    expect(world().eventsOf(assetId)[0]).toMatchObject({
      id: done.eventId,
      type: "intervention",
      actorName: "Técnico",
      laborCents: null,
      data: { interventionType: "part_replacement", statusBefore: "in_use", statusAfter: "in_use", lampHoursBefore: 3400, lampHoursAfter: 0 },
    });
  });

  it("precisa de tipo e de uma descrição; nada é gravado quando falta", async () => {
    const assetId = await registerProjector();
    expect(failureOf(await registerIntervention(technician, assetId, { type: "", description: "Limpeza do filtro" })).message).toBe("Escolha o tipo de intervenção.");
    expect(failureOf(await registerIntervention(technician, assetId, { type: "cleaning", description: " a " })).message).toBe("Conte em poucas palavras o que foi feito.");
    expect(failureOf(await registerIntervention(technician, assetId, { type: "cleaning", description: "Limpeza", statusAfter: "retired" })).message).toBe("Situação inválida.");
    expect(world().eventsOf(assetId)).toHaveLength(1);
  });

  it("mão de obra só entra de quem vê valores, e só essa pessoa a vê na ficha", async () => {
    const assetId = unwrap(await registerAsset(manager, projectorForm({ purchasePriceCents: 350_000 }))).assetId;
    unwrap(await registerIntervention(technician, assetId, { type: "corrective", description: "Fonte trocada por terceiro", laborCents: 99_900 }));
    unwrap(await registerIntervention(manager, assetId, { type: "corrective", description: "Placa trocada na assistência", laborCents: 45_000 }));

    const seenByManager = unwrap(await getAsset(manager, assetId));
    expect(seenByManager.costs).toEqual({ purchaseCents: 350_000, laborCents: 45_000, totalCents: 395_000 });
    expect(seenByManager.events[0].lines.map((line) => line.replace(/\s/g, " "))).toContain("Mão de obra: R$ 450,00");

    const seenByTechnician = unwrap(await getAsset(technician, assetId));
    expect(seenByTechnician.costs).toBeNull();
    expect(seenByTechnician.purchasePriceCents).toBeNull();
    expect(JSON.stringify(seenByTechnician)).not.toMatch(/R\$|3500,00|450,00|350000|45000/);
  });

  it("estorno desfaz com outro registro: os dois ficam no histórico e o equipamento volta", async () => {
    const assetId = await registerProjector({ lampHours: "3400" });
    const done = unwrap(await registerIntervention(technician, assetId, { type: "part_replacement", description: "Troca de lâmpada", statusAfter: "maintenance", lampHours: "0" }));

    const reversal = unwrap(await reverseAssetEvent(technician, { eventId: done.eventId, reason: "Registrei no projetor errado" }));

    expect(world().asset(assetId)).toMatchObject({ status: "in_use", lampHours: 3400 });
    const [newest, reversed] = world().eventsOf(assetId);
    expect(newest).toMatchObject({ id: reversal.eventId, type: "reversal", reversesEventId: done.eventId, data: { reversedTitle: "Intervenção: Troca de peça", reason: "Registrei no projetor errado" } });
    expect(reversed).toMatchObject({ id: done.eventId, reversedByEventId: reversal.eventId });

    expect(failureOf(await reverseAssetEvent(technician, { eventId: done.eventId, reason: "" })).code).toBe("ALREADY_REVERSED");
    expect(failureOf(await reverseAssetEvent(technician, { eventId: reversal.eventId, reason: "" })).code).toBe("NOT_REVERSIBLE");
    expect(world().eventsOf(assetId)).toHaveLength(3);
  });

  it("estornar uma intervenção antiga não desfaz o que veio depois dela", async () => {
    const assetId = await registerProjector({ lampHours: "3400" });
    const first = unwrap(await registerIntervention(technician, assetId, { type: "corrective", description: "Recolhido para conserto", statusAfter: "maintenance", lampHours: "3410" }));
    unwrap(await registerIntervention(technician, assetId, { type: "part_replacement", description: "Lâmpada nova", statusAfter: "in_use", lampHours: "0" }));

    unwrap(await reverseAssetEvent(technician, { eventId: first.eventId, reason: "" }));
    expect(world().asset(assetId)).toMatchObject({ status: "in_use", lampHours: 0 });
  });

  it("a ficha só oferece o estorno a quem pode fazê-lo", async () => {
    const assetId = await registerProjector();
    const done = unwrap(await registerIntervention(technician, assetId, { type: "cleaning", description: "Limpeza do filtro" }));

    const forTechnician = unwrap(await getAsset(technician, assetId));
    expect(forTechnician.events.map((event) => [event.title, event.canReverse])).toEqual([
      ["Intervenção: Limpeza", true],
      ["Cadastrado", false],
    ]);
    expect(unwrap(await getAsset(reader, assetId)).events.every((event) => !event.canReverse)).toBe(true);
    expect(failureOf(await reverseAssetEvent(reader, { eventId: done.eventId, reason: "" })).code).toBe("FORBIDDEN");
  });
});

describe("local e situação", () => {
  it("mudança de local fica no histórico e se desfaz enquanto o equipamento não mudou de novo", async () => {
    const assetId = await registerProjector();
    const moved = unwrap(await moveAsset(technician, { assetId, locationId: oficina.id, reason: "Recolhido para a oficina" }));
    expect(world().asset(assetId).locationId).toBe(oficina.id);
    expect(world().eventsOf(assetId)[0].data).toMatchObject({ kind: "moved", fromLocationName: "Sala 101", toLocationName: "Oficina da TI", reason: "Recolhido para a oficina" });

    expect(failureOf(await moveAsset(technician, { assetId, locationId: oficina.id, reason: "" })).code).toBe("NOTHING_CHANGED");

    const back = unwrap(await moveAsset(technician, { assetId, locationId: sala101.id, reason: "" }));
    expect(failureOf(await reverseAssetEvent(technician, { eventId: moved.eventId, reason: "" }))).toEqual({
      code: "CHANGED_SINCE",
      message: "O equipamento já mudou de local depois disso. Registre uma nova movimentação.",
    });
    unwrap(await reverseAssetEvent(technician, { eventId: back.eventId, reason: "" }));
    expect(world().asset(assetId).locationId).toBe(oficina.id);
  });

  it("não move para local desativado ou inexistente", async () => {
    const assetId = await registerProjector();
    const closedRoom = world().addLocation("Sala demolida", false);
    expect(failureOf(await moveAsset(technician, { assetId, locationId: closedRoom.id, reason: "" })).message).toBe("Escolha o novo local.");
    expect(failureOf(await moveAsset(technician, { assetId, locationId: "nao-existe", reason: "" })).message).toBe("Escolha o novo local.");
  });

  it("dar baixa exige motivo; baixado sai da lista do dia a dia, continua consultável e não recebe intervenção", async () => {
    const assetId = await registerProjector();
    await registerAsset(technician, projectorForm({ assetNumber: "PAT-0900", categoryId: notebook.id, brand: "Dell", model: "Latitude" }));

    expect(failureOf(await changeAssetStatus(technician, { assetId, status: "retired", reason: " " })).message).toBe("Para dar baixa, informe o motivo.");
    const retired = unwrap(await changeAssetStatus(technician, { assetId, status: "retired", reason: "Sem conserto; laudo 12/2026" }));

    const everyday = unwrap(await listAssets(technician, { search: "", locationId: "", filter: parseAssetFilter(undefined) }));
    expect(everyday).toMatchObject({ total: 1, matched: 1, retiredCount: 1 });
    expect(everyday.items.map((item) => item.assetNumber)).toEqual(["PAT-0900"]);
    const retiredList = unwrap(await listAssets(technician, { search: "", locationId: "", filter: parseAssetFilter("baixados") }));
    expect(retiredList.items.map((item) => item.assetNumber)).toEqual(["PAT-0702"]);
    expect(unwrap(await getAsset(technician, assetId)).status).toBe("retired");

    expect(failureOf(await registerIntervention(technician, assetId, { type: "cleaning", description: "Limpeza" })).code).toBe("RETIRED");

    unwrap(await reverseAssetEvent(technician, { eventId: retired.eventId, reason: "Baixa no equipamento errado" }));
    expect(world().asset(assetId).status).toBe("in_use");
  });

  it("busca sem acento por patrimônio, modelo, local e etiqueta; filtro de atenção", async () => {
    world().addLabel("EVCDP3");
    await registerProjector({ labelCode: "EVCDP3", lampHours: "3300" });
    const second = unwrap(await registerAsset(technician, projectorForm({ assetNumber: "PAT-0900", categoryId: notebook.id, brand: "Dell", model: "Latitude", locationId: oficina.id }))).assetId;
    unwrap(await changeAssetStatus(technician, { assetId: second, status: "waiting_part", reason: "" }));

    const search = async (text: string) => unwrap(await listAssets(technician, { search: text, locationId: "", filter: parseAssetFilter(undefined) })).items.map((item) => item.assetNumber);
    expect(await search("powerlite")).toEqual(["PAT-0702"]);
    expect(await search("OFICINA dell")).toEqual(["PAT-0900"]);
    expect(await search("evcdp3")).toEqual(["PAT-0702"]);
    expect(await search("nada disso")).toEqual([]);

    const attention = unwrap(await listAssets(technician, { search: "", locationId: "", filter: parseAssetFilter("atencao") }));
    expect(attention.items).toEqual([
      expect.objectContaining({ assetNumber: "PAT-0702", warnings: ["Lâmpada em 94% da vida útil (3300 de 3500 h)"] }),
      expect.objectContaining({ assetNumber: "PAT-0900", status: "waiting_part", warnings: [] }),
    ]);
    expect(unwrap(await listAssets(technician, { search: "", locationId: oficina.id, filter: parseAssetFilter(undefined) })).items).toHaveLength(1);
  });
});

describe("apagar equipamento", () => {
  it("só com o número de patrimônio digitado; some com o histórico, a etiqueta fica livre e o número volta a valer", async () => {
    world().addLabel("EVCDP3");
    const assetId = await registerProjector({ labelCode: "EVCDP3" });
    unwrap(await moveAsset(technician, { assetId, locationId: oficina.id, reason: "teste" }));

    expect(failureOf(await deleteAsset(manager, { assetId, confirmation: "" }))).toEqual({ code: "VALIDATION", message: "Digite o número de patrimônio do equipamento para confirmar." });
    expect(failureOf(await deleteAsset(manager, { assetId, confirmation: "PAT-0703" })).code).toBe("VALIDATION");
    expect(world().asset(assetId)).toBeTruthy();

    unwrap(await deleteAsset(manager, { assetId, confirmation: " pat-0702 " }));
    expect(world().assets.some((asset) => asset.id === assetId)).toBe(false);
    expect(world().eventsOf(assetId)).toEqual([]);
    expect(world().label("EVCDP3")).toMatchObject({ targetType: null, targetId: null });

    const again = await registerProjector({ labelCode: "EVCDP3" });
    expect(world().asset(again)).toMatchObject({ assetNumber: "PAT-0702", labelCode: "EVCDP3" });
  });

  it("equipamento que não existe (ou já apagado): não encontrado", async () => {
    expect(failureOf(await deleteAsset(manager, { assetId: "nao-existe", confirmation: "1" })).code).toBe("NOT_FOUND");
  });
});

describe("apagar cadastros de apoio", () => {
  it("só apaga o que nunca foi usado; o que já foi usado diz por quê e pede para desativar", async () => {
    const vazio = world().addLocation("Sala 999");
    unwrap(await deleteRecord("location", vazio.id));
    expect(world().locations.some((location) => location.id === vazio.id)).toBe(false);

    const assetId = await registerProjector();
    expect(failureOf(await deleteRecord("location", sala101.id))).toEqual({ code: "IN_USE", message: "Este local já foi usado (equipamentos) e não pode ser apagado. Desative-o para tirá-lo das escolhas." });
    expect(failureOf(await deleteRecord("category", projetor.id, manager)).message).toBe("Esta categoria já foi usada (equipamentos) e não pode ser apagada. Desative-a para tirá-la das escolhas.");

    // Depois de sair da Sala 101, o histórico ainda aponta para ela: continua sem poder apagar.
    unwrap(await moveAsset(technician, { assetId, locationId: oficina.id, reason: "teste" }));
    expect(failureOf(await deleteRecord("location", sala101.id)).message).toContain("(histórico de equipamentos)");

    unwrap(await deleteRecord("category", notebook.id, manager));
    expect(failureOf(await deleteRecord("category", notebook.id, manager)).code).toBe("NOT_FOUND");
  });

  it("categoria de outro setor: não encontrada; unidade com bloco e fornecedor em uso não se apagam", async () => {
    const almox = world().access(world().addSector("Outro", STOCK_FEATURES, "outro"), "admin");
    expect(failureOf(await deleteRecord("category", notebook.id, almox)).code).toBe("NOT_FOUND");

    const unidade = world().addUnit("Sede");
    world().addArea("Bloco 7", unidade);
    expect(failureOf(await deleteRecord("unit", unidade.id)).message).toContain("(blocos)");

    const fornecedor = world().addSupplier("Assistência X");
    unwrap(await deleteRecord("supplier", fornecedor.id));
  });
});

describe("lote de etiquetas", () => {
  it("apaga só as etiquetas livres e nunca usadas; sem nenhuma, o lote some e a categoria se apaga", async () => {
    world().updateCategory(projetor.id, { labelPrefix: "PRJ" });
    const projectors = projetor;
    const { batchId, codes } = unwrap(await generateLabels(technician, { categoryId: projectors.id, quantity: 3 }));
    const assetId = await registerProjector({ labelCode: codes[0] });
    // A etiqueta trocada na edição fica livre, mas o histórico a cita: não se apaga.
    unwrap(await editAsset(manager, { assetId, fields: projectorForm(), labelCode: codes[1] }));

    expect(unwrap(await deleteFreeLabels(manager, batchId))).toEqual({ deleted: 1, batchDeleted: false });
    expect(world().labels.map((label) => label.code).sort()).toEqual([codes[0], codes[1]].sort());
    expect(failureOf(await deleteFreeLabels(manager, batchId)).code).toBe("IN_USE");

    const second = unwrap(await generateLabels(technician, { categoryId: projectors.id, quantity: 2 }));
    expect(unwrap(await deleteFreeLabels(manager, second.batchId))).toEqual({ deleted: 2, batchDeleted: true });
    expect(failureOf(await deleteFreeLabels(manager, second.batchId)).code).toBe("NOT_FOUND");
    for (const id of [0, -1, "x", 999]) expect(failureOf(await deleteFreeLabels(manager, id)).message).toBe("Lote não encontrado.");

    // Categoria sem nenhum lote volta a poder ser apagada.
    const scanner = world().addCategory("Scanner", { labelPrefix: "SCN" });
    const only = unwrap(await generateLabels(technician, { categoryId: scanner.id, quantity: 1 }));
    expect(failureOf(await deleteRecord("category", scanner.id, manager)).code).toBe("IN_USE");
    unwrap(await deleteFreeLabels(manager, only.batchId));
    unwrap(await deleteRecord("category", scanner.id, manager));
  });

  it("sai em sequência com o prefixo da categoria; o lote seguinte continua de onde parou", async () => {
    const projectors = world().addCategory("Projetor multimídia", { labelPrefix: "PRJ" });
    const first = unwrap(await generateLabels(technician, { categoryId: projectors.id, quantity: "3" }));
    expect(first).toEqual({ batchId: 1, codes: ["PRJAAA", "PRJAAC", "PRJAAD"] });
    expect(unwrap(await generateLabels(technician, { categoryId: projectors.id, quantity: 2 })).codes).toEqual(["PRJAAE", "PRJAAF"]);
    expect(world().labels.filter((label) => label.targetType === null)).toHaveLength(5);
  });

  it("categoria sem prefixo, de outro setor ou desativada não gera etiqueta", async () => {
    expect(failureOf(await generateLabels(technician, { categoryId: notebook.id, quantity: 1 }))).toEqual({ code: "NO_PREFIX", message: "A categoria Notebook ainda não tem prefixo de etiqueta. O administrador do setor define em Gestão." });
    const off = world().addCategory("Scanner", { labelPrefix: "SCN", active: false });
    for (const categoryId of [off.id, "nao-existe", ""]) expect(failureOf(await generateLabels(technician, { categoryId, quantity: 1 })).message).toBe("Escolha a categoria das etiquetas.");
    expect(world().labels).toHaveLength(0);
  });

  it("recusa quantidade fora da faixa", async () => {
    const projectors = world().addCategory("Projetor multimídia", { labelPrefix: "PRJ" });
    for (const quantity of ["", "0", "241", "dez", "2.5"]) {
      expect(failureOf(await generateLabels(technician, { categoryId: projectors.id, quantity })).message).toBe("Entre 1 e 240 etiquetas por lote.");
    }
    expect(world().labels).toHaveLength(0);
  });

  it("a etiqueta de uma categoria só cadastra equipamento dela, e a categoria não muda sem trocar a etiqueta", async () => {
    world().updateCategory(projetor.id, { labelPrefix: "PRJ" });
    world().updateCategory(notebook.id, { labelPrefix: "NTB" });
    const [prj] = unwrap(await generateLabels(technician, { categoryId: projetor.id, quantity: 1 })).codes;
    const [ntb] = unwrap(await generateLabels(technician, { categoryId: notebook.id, quantity: 1 })).codes;

    expect(failureOf(await registerAsset(technician, projectorForm({ labelCode: ntb })))).toEqual({ code: "LABEL", message: "A etiqueta NTB AAA é da categoria Notebook: escolha essa categoria ou use outra etiqueta." });
    const assetId = await registerProjector({ labelCode: prj });

    const edit = { ...projectorForm(), categoryId: notebook.id, lampHours: undefined, lampLifeHours: undefined };
    expect(failureOf(await editAsset(manager, { assetId, fields: edit, labelCode: prj }))).toEqual({ code: "LABEL", message: "A etiqueta PRJ AAA é da categoria Projetor. Para mudar a categoria, troque também a etiqueta." });
    unwrap(await editAsset(manager, { assetId, fields: edit, labelCode: ntb }));
    expect(world().asset(assetId)).toMatchObject({ categoryId: notebook.id, labelCode: ntb });
    expect(world().labels.find((label) => label.code === prj)?.targetType).toBeNull();
  });

  it("prefixo: 3 letras, único na instituição e fixo depois do primeiro lote", async () => {
    expect(failureOf(await saveCategory(manager, { id: projetor.id, name: "Projetor", labelPrefix: "pr" })).message).toBe("O prefixo da etiqueta tem 3 letras (ex.: o começo do nome da categoria).");
    unwrap(await saveCategory(manager, { id: projetor.id, name: "Projetor", labelPrefix: "prj" }));
    expect((await world().findCategory(projetor.id))?.labelPrefix).toBe("PRJ");
    expect(failureOf(await saveCategory(manager, { id: notebook.id, name: "Notebook", labelPrefix: "PRJ" }))).toEqual({ code: "DUPLICATE", message: "O prefixo PRJ já é de outra categoria. Escolha outras letras." });

    // Antes do primeiro lote, dá para corrigir; depois, não.
    unwrap(await saveCategory(manager, { id: projetor.id, name: "Projetor", labelPrefix: "PJT" }));
    unwrap(await generateLabels(technician, { categoryId: projetor.id, quantity: 1 }));
    expect(failureOf(await saveCategory(manager, { id: projetor.id, name: "Projetor", labelPrefix: "PRO" }))).toEqual({ code: "PREFIX_FIXED", message: "O prefixo PJT não muda mais: esta categoria já gerou etiquetas com ele." });
    // Salvar o resto do cadastro sem mexer no prefixo continua valendo.
    unwrap(await saveCategory(manager, { id: projetor.id, name: "Projetores", labelPrefix: "PJT" }));
    unwrap(await saveCategory(manager, { name: "Impressora", labelPrefix: "IMP" }));
    expect((await world().listCategories(manager.sector.id)).map((category) => category.labelPrefix).sort()).toEqual([null, "IMP", "PJT"].sort());
  });
});
