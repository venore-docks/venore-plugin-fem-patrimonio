import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Person } from "../contracts/types";
import { parseAssetFilter } from "../shared/links";
import type { SectorAccess } from "../shared/sector-access";
import type { SectorRow } from "../shared/stores/sector-store";
import { STOCK_FEATURES, TECH_FEATURES, createWorld, type World } from "../tests/support/fake-world";
import { changeAssetStatus } from "./change-asset-status/service";
import { generateLabels } from "./generate-labels/service";
import { getAsset } from "./get-asset/service";
import { getHome } from "./get-home/service";
import { getReport } from "./get-report/service";
import { getStockItem } from "./get-stock-item/service";
import { lendAsset, returnAsset } from "./lend-asset/service";
import { listAssets } from "./list-assets/service";
import { listStock } from "./list-stock/service";
import { listSectorMembers, removeAgent, saveAgent } from "./manage-members/service";
import { addSectorAdmin, listSectorsForAdmin, removeSectorAdmin, saveSector } from "./manage-sectors/service";
import { moveAsset } from "./move-asset/service";
import { moveStock } from "./move-stock/service";
import { registerAsset } from "./register-asset/service";
import { registerIntervention } from "./register-intervention/service";
import { resolveLabel } from "./resolve-label/service";
import { reverseAssetEvent } from "./reverse-asset-event/service";
import { reverseStockMovement } from "./reverse-stock-movement/service";
import { editStockItem, registerStockItem } from "./save-stock-item/service";

// Setores: cada um com os seus recursos, os seus administradores e agentes, e os seus dados. Casos de uso de verdade
// sobre um banco em memória.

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
  listRecentEvents: (sectorId: string, limit: number) => world().listRecentEvents(sectorId, limit),
  listEventsSince: (sectorId: string, since: Date) => world().listEventsSince(sectorId, since),
}));
vi.mock("../shared/stores/team-store", () => ({
  listTeams: () => world().listTeams(),
  latestAcceptances: (assetIds: string[], email: string) => world().latestAcceptances(assetIds, email),
}));
vi.mock("../shared/stores/label-store", () => ({
  findLabel: (code: string) => world().findLabel(code),
}));
vi.mock("../shared/stores/stock-store", () => ({
  listStockItemRecords: (sectorId: string) => world().listStockItemRecords(sectorId),
  findStockItemRecord: (itemId: string) => world().findStockItemRecord(itemId),
  listStockMovements: (itemId: string) => world().listStockMovements(itemId),
  listStockMovementsSince: (sectorId: string, since: Date) => world().listStockMovementsSince(sectorId, since),
}));
vi.mock("../shared/stores/sector-store", () => ({
  listSectors: () => world().listSectors(),
  findSector: (id: string) => world().findSector(id),
  insertSector: (values: Parameters<World["insertSector"]>[0]) => world().insertSector(values),
  updateSector: (id: string, values: Parameters<World["updateSector"]>[1]) => world().updateSector(id, values),
  listAllMembers: () => world().listAllMembers(),
  listMembers: (sectorId: string) => world().listMembers(sectorId),
  findMember: (sectorId: string, email: string) => world().findMember(sectorId, email),
  upsertMember: (values: Parameters<World["upsertMember"]>[0]) => world().upsertMember(values),
  deleteMember: (sectorId: string, email: string) => world().deleteMember(sectorId, email),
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
const BIA: Person = { email: "bia@escola.test", name: "Bia" };
const PORTAL_ADMIN: Person = { email: "direcao@escola.test", name: "Direção" };
/** Contas que existem no portal. */
const findPerson = async (email: string) => [ANA, BIA].find((person) => person.email === email) ?? null;

// Fixo, para os prazos de empréstimo e o período do relatório não dependerem do dia em que o teste roda. Depois do
// relógio do banco de mentira (que começa em 01/12/2026).
const NOW = new Date("2026-12-10T15:00:00Z");

let ti: SectorRow;
let almox: SectorRow;
let tiAdmin: SectorAccess;
let almoxAdmin: SectorAccess;
let sala: { id: string };
let notebooks: { id: string };

beforeEach(() => {
  current.world = createWorld();
  ti = world().addSector("Tecnologia", TECH_FEATURES, "tecnologia");
  almox = world().addSector("Almoxarifado", STOCK_FEATURES, "almoxarifado");
  tiAdmin = world().access(ti, "admin", [], ANA);
  almoxAdmin = world().access(almox, "admin", [], BIA);
  sala = world().addLocation("Sala 101");
  notebooks = world().addCategory("Notebook");
});

async function registerNotebook(assetNumber = "PAT-1", access: SectorAccess = tiAdmin): Promise<string> {
  return unwrap(await registerAsset(access, { assetNumber, categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: sala.id })).assetId;
}

async function registerPaper(overrides: Record<string, unknown> = {}, access: SectorAccess = almoxAdmin): Promise<string> {
  return unwrap(await registerStockItem(access, { name: "Papel A4", unit: "resma", minQuantity: "10", initialQuantity: "40", unitCostCents: 2_500, ...overrides })).itemId;
}

describe("administração do portal: setores e administradores", () => {
  it("cria o setor com os recursos escolhidos e um endereço próprio, que não muda com o nome", async () => {
    const created = unwrap(await saveSector({ name: "  Editora   Erasto ", description: "Livros e apostilas", features: ["stock", "costs", "nao-existe"] }));
    expect(created.slug).toBe("editora-erasto");
    expect(world().sectors.find((sector) => sector.id === created.id)).toMatchObject({ name: "Editora Erasto", features: ["stock", "costs"], active: true });

    expect(unwrap(await saveSector({ id: created.id, name: "Editora", features: ["stock"] }))).toEqual({ id: created.id, slug: "editora-erasto" });
    expect(world().sectors.find((sector) => sector.id === created.id)).toMatchObject({ name: "Editora", features: ["stock"] });
  });

  it("recusa setor sem nome, sem recurso ou com nome repetido", async () => {
    expect(failureOf(await saveSector({ name: " ", features: ["stock"] })).message).toBe("Informe o nome do setor.");
    expect(failureOf(await saveSector({ name: "Impressoras", features: [] })).message).toBe("Escolha ao menos um recurso para o setor.");
    expect(failureOf(await saveSector({ name: "tecnologia", features: ["assets"] }))).toEqual({ code: "DUPLICATE", message: 'Já existe o setor "tecnologia".' });
    expect(world().sectors).toHaveLength(2);
  });

  it("um setor tem vários administradores; só entra quem tem conta no portal", async () => {
    unwrap(await addSectorAdmin(PORTAL_ADMIN, { sectorId: ti.id, email: " ANA@escola.test " }, findPerson));
    unwrap(await addSectorAdmin(PORTAL_ADMIN, { sectorId: ti.id, email: BIA.email }, findPerson));
    expect(failureOf(await addSectorAdmin(PORTAL_ADMIN, { sectorId: ti.id, email: "ninguem@escola.test" }, findPerson)).code).toBe("NO_ACCOUNT");
    expect(failureOf(await addSectorAdmin(PORTAL_ADMIN, { sectorId: ti.id, email: "sem-arroba" }, findPerson)).message).toBe("Informe o e-mail da pessoa.");

    const [listed] = unwrap(await listSectorsForAdmin());
    expect(listed).toMatchObject({ name: "Tecnologia", agentCount: 0 });
    expect(listed.admins.map((admin) => admin.name)).toEqual(["Ana", "Bia"]);

    unwrap(await removeSectorAdmin({ sectorId: ti.id, email: ANA.email }));
    expect(world().members.map((member) => [member.email, member.role])).toEqual([[BIA.email, "admin"]]);
    expect(failureOf(await removeSectorAdmin({ sectorId: ti.id, email: ANA.email })).code).toBe("NOT_FOUND");
  });
});

describe("administrador do setor: agentes e liberações", () => {
  it("inclui o agente com as liberações que existem no setor; as de recurso desligado não entram", async () => {
    unwrap(await saveAgent(tiAdmin, { email: BIA.email, grants: ["intervene", "stock", "costs", "qualquer"] }, findPerson));
    expect(unwrap(await listSectorMembers(tiAdmin))).toEqual([{ email: BIA.email, name: "Bia", role: "agent", grants: ["intervene", "costs"] }]);

    unwrap(await saveAgent(tiAdmin, { email: BIA.email, grants: [] }, findPerson));
    expect(unwrap(await listSectorMembers(tiAdmin))[0].grants).toEqual([]);

    unwrap(await removeAgent(tiAdmin, { email: BIA.email }));
    expect(world().members).toHaveLength(0);
  });

  it("não rebaixa um administrador nem inclui quem não tem conta", async () => {
    unwrap(await addSectorAdmin(PORTAL_ADMIN, { sectorId: ti.id, email: ANA.email }, findPerson));
    expect(failureOf(await saveAgent(tiAdmin, { email: ANA.email, grants: [] }, findPerson)).code).toBe("IS_ADMIN");
    expect(failureOf(await removeAgent(tiAdmin, { email: ANA.email })).code).toBe("NOT_FOUND");
    expect(failureOf(await saveAgent(tiAdmin, { email: "ninguem@escola.test", grants: [] }, findPerson)).code).toBe("NO_ACCOUNT");
  });

  it("o agente faz só o que foi liberado, e só no que o setor tem", async () => {
    const onlyLooks = world().access(ti, "agent", [], BIA);
    expect(onlyLooks.capabilities).toMatchObject({ viewAssets: true, registerAssets: false, intervene: false, move: false, lend: false, viewCosts: false, manageSector: false, viewStock: false });

    const repairs = world().access(ti, "agent", ["intervene", "stock"], BIA);
    expect(repairs.capabilities).toMatchObject({ intervene: true, moveStock: false, registerAssets: false });

    // Setor sem manutenção: nem o administrador registra intervenção.
    const printers = world().addSector("Impressoras", ["assets", "labels"], "impressoras");
    expect(world().access(printers, "admin").capabilities).toMatchObject({ viewAssets: true, registerAssets: true, intervene: false, lend: false, viewCosts: false, generateLabels: true, manageSector: true });
    expect(tiAdmin.capabilities).toMatchObject({ intervene: true, lend: true, viewCosts: true, viewStock: false, registerStock: false });
  });
});

describe("cada setor só enxerga o que é dele", () => {
  it("equipamento de um setor não existe para outro, nem para ler nem para mudar", async () => {
    const assetId = await registerNotebook();
    const impressoras = world().addSector("Impressoras", TECH_FEATURES, "impressoras");
    const other = world().access(impressoras, "admin", [], BIA);

    expect(failureOf(await getAsset(other, assetId))).toEqual({ code: "NOT_FOUND", message: "Equipamento não encontrado." });
    expect(failureOf(await moveAsset(other, { assetId, locationId: sala.id, reason: "" })).code).toBe("NOT_FOUND");
    expect(failureOf(await registerIntervention(other, assetId, { type: "cleaning", description: "Limpeza" })).code).toBe("NOT_FOUND");
    expect(failureOf(await lendAsset(other, { assetId, borrower: "Prof. Caio" }, NOW)).code).toBe("NOT_FOUND");
    const registered = world().eventsOf(assetId)[0];
    expect(failureOf(await reverseAssetEvent(other, { eventId: registered.id, reason: "" })).code).toBe("NOT_FOUND");

    expect(unwrap(await listAssets(other, { search: "", locationId: "", filter: parseAssetFilter(undefined) })).items).toEqual([]);
    expect(unwrap(await listAssets(tiAdmin, { search: "", locationId: "", filter: parseAssetFilter(undefined) })).items).toHaveLength(1);
    expect(world().eventsOf(assetId)).toHaveLength(1);
  });

  it("categoria e etiqueta de outro setor não servem para cadastrar", async () => {
    const impressoras = world().addSector("Impressoras", TECH_FEATURES, "impressoras");
    const other = world().access(impressoras, "admin", [], BIA);
    const form = { assetNumber: "IMP-1", categoryId: notebooks.id, brand: "HP", model: "M404", locationId: sala.id };
    expect(failureOf(await registerAsset(other, form)).message).toBe("Escolha a categoria.");

    const lasers = world().addCategory("Laser", { sector: impressoras });
    world().addLabel("EVCDP3", ti);
    expect(failureOf(await registerAsset(other, { ...form, categoryId: lasers.id, labelCode: "EVCDP3" }))).toEqual({ code: "LABEL", message: "A etiqueta EVC DP3 é de outro setor." });
    expect(world().assets).toHaveLength(0);
  });

  it("o lote de etiquetas é do setor que o gerou; quem atua nos dois setores abre as duas", async () => {
    const impressoras = world().addSector("Impressoras", TECH_FEATURES, "impressoras");
    const other = world().access(impressoras, "admin", [], BIA);
    const lasers = world().addCategory("Laser", { sector: impressoras, labelPrefix: "LSR" });
    const [code] = unwrap(await generateLabels(other, { categoryId: lasers.id, quantity: 1 })).codes;

    expect(unwrap(await resolveLabel(world().portal(tiAdmin), code))).toEqual({ kind: "other_sector", code, sectorName: "Impressoras" });
    expect(unwrap(await resolveLabel(world().portal(tiAdmin, world().access(impressoras, "agent", ["register"], ANA)), code))).toMatchObject({ kind: "free", sectorSlug: "impressoras", sectorName: "Impressoras", canRegister: true });
  });

  it("item de estoque de um setor não existe para outro", async () => {
    const itemId = await registerPaper();
    const editora = world().addSector("Editora", STOCK_FEATURES, "editora");
    const other = world().access(editora, "admin", [], ANA);

    expect(failureOf(await getStockItem(other, itemId))).toEqual({ code: "NOT_FOUND", message: "Item não encontrado." });
    expect(failureOf(await moveStock(other, itemId, { type: "out", quantity: "1", counterpart: "Secretaria" })).code).toBe("NOT_FOUND");
    expect(failureOf(await editStockItem(other, { itemId, name: "Papel" })).code).toBe("NOT_FOUND");
    const [initial] = world().movementsOf(itemId);
    expect(failureOf(await reverseStockMovement(other, { movementId: initial.id, reason: "" })).code).toBe("NOT_FOUND");
    expect(unwrap(await listStock(other, { search: "", filter: "todos" })).items).toEqual([]);
    expect(world().stockItem(itemId).quantity).toBe(40);

    // O mesmo nome pode existir em dois setores; no mesmo setor, não.
    await registerPaper({}, other);
    expect(failureOf(await registerStockItem(other, { name: "papel a4" })).code).toBe("DUPLICATE");
  });
});

describe("empréstimo", () => {
  it("empresta, avisa o atraso, recebe de volta; as duas pontas ficam no histórico", async () => {
    const assetId = await registerNotebook();
    expect(failureOf(await lendAsset(tiAdmin, { assetId, borrower: " " }, NOW)).message).toBe("Informe para quem o equipamento foi emprestado.");
    expect(failureOf(await lendAsset(tiAdmin, { assetId, borrower: "Prof. Caio", dueOn: "2026-12-01" }, NOW)).message).toBe("A devolução não pode ser combinada para um dia que já passou.");

    unwrap(await lendAsset(tiAdmin, { assetId, borrower: "Prof. Caio", dueOn: "2026-12-12", note: "Feira de ciências" }, NOW));
    expect(world().asset(assetId)).toMatchObject({ loanedTo: "Prof. Caio", loanDueOn: "2026-12-12" });
    expect(failureOf(await lendAsset(tiAdmin, { assetId, borrower: "Outra pessoa" }, NOW)).code).toBe("ALREADY_LENT");
    expect(failureOf(await changeAssetStatus(tiAdmin, { assetId, status: "retired", reason: "Sumiu" })).code).toBe("LENT");

    const later = new Date("2026-12-15T15:00:00Z");
    expect(unwrap(await getAsset(tiAdmin, assetId, later)).warnings).toEqual(["Devolução atrasada há 3 dias (Prof. Caio)"]);
    expect(unwrap(await listAssets(tiAdmin, { search: "caio", locationId: "", filter: parseAssetFilter("emprestados") }, later)).items.map((item) => item.assetNumber)).toEqual(["PAT-1"]);
    expect(unwrap(await getHome(tiAdmin, later)).assets).toMatchObject({ total: 1, attentionCount: 1 });

    unwrap(await returnAsset(tiAdmin, { assetId, note: "" }));
    expect(world().asset(assetId)).toMatchObject({ loanedTo: null, loanDueOn: null });
    expect(failureOf(await returnAsset(tiAdmin, { assetId, note: "" })).code).toBe("NOT_LENT");
    expect(world().eventsOf(assetId).map((event) => event.type)).toEqual(["returned", "lent", "registered"]);
  });

  it("estornar a devolução reabre o empréstimo; estornar um empréstimo já devolvido não se aplica", async () => {
    const assetId = await registerNotebook();
    const lent = unwrap(await lendAsset(tiAdmin, { assetId, borrower: "Prof. Caio", dueOn: "2026-12-12" }, NOW));
    const returned = unwrap(await returnAsset(tiAdmin, { assetId, note: "" }));

    expect(failureOf(await reverseAssetEvent(tiAdmin, { eventId: lent.eventId, reason: "" })).code).toBe("CHANGED_SINCE");
    unwrap(await reverseAssetEvent(tiAdmin, { eventId: returned.eventId, reason: "Devolução no notebook errado" }));
    expect(world().asset(assetId)).toMatchObject({ loanedTo: "Prof. Caio", loanDueOn: "2026-12-12" });

    // Agente sem a liberação de empréstimo não estorna.
    const noLoans = world().access(ti, "agent", ["move"], BIA);
    expect(failureOf(await reverseAssetEvent(noLoans, { eventId: lent.eventId, reason: "" })).code).toBe("FORBIDDEN");
    unwrap(await reverseAssetEvent(tiAdmin, { eventId: lent.eventId, reason: "" }));
    expect(world().asset(assetId).loanedTo).toBeNull();
  });
});

describe("estoque", () => {
  it("o que já existe entra como saldo inicial; saída e entrada mexem no saldo e ficam no histórico", async () => {
    const itemId = await registerPaper();
    expect(world().stockItem(itemId)).toMatchObject({ sectorId: almox.id, name: "Papel A4", unit: "resma", quantity: 40, minQuantity: 10, lastUnitCostCents: 2_500 });

    expect(unwrap(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "28", counterpart: "Secretaria" })).balance).toBe(12);
    expect(unwrap(await moveStock(almoxAdmin, itemId, { type: "in", quantity: "5", unitCostCents: 2_700, counterpart: "Papelaria Central" })).balance).toBe(17);
    expect(world().stockItem(itemId)).toMatchObject({ quantity: 17, lastUnitCostCents: 2_700 });

    const seen = unwrap(await getStockItem(almoxAdmin, itemId));
    expect(seen).toMatchObject({ quantity: 17, valueCents: 45_900, warning: null });
    expect(seen.movements.map((movement) => [movement.title, movement.balanceAfter])).toEqual([
      ["Entrada: +5 resma", 17],
      ["Saída: −28 resma", 12],
      ["Entrada: +40 resma", 40],
    ]);
    expect(seen.movements[1].lines).toEqual(["Para: Secretaria"]);
  });

  it("não sai mais do que há, saída precisa de destino e ajuste precisa de motivo", async () => {
    const itemId = await registerPaper();
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "41", counterpart: "Secretaria" }))).toEqual({ code: "INSUFFICIENT", message: "Só há 40 em estoque." });
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "1", counterpart: "" })).message).toBe("Informe quem retirou ou para onde foi.");
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "0", counterpart: "Secretaria" })).message).toBe("Informe a quantidade.");
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "adjust", quantity: "38", note: "" })).message).toBe("Informe o motivo do ajuste.");
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "adjust", quantity: "40", note: "Inventário" })).code).toBe("NOTHING_CHANGED");
    expect(world().movementsOf(itemId)).toHaveLength(1);

    expect(unwrap(await moveStock(almoxAdmin, itemId, { type: "adjust", quantity: "38", note: "Inventário de dezembro" })).balance).toBe(38);
    expect(world().movementsOf(itemId)[0]).toMatchObject({ type: "adjust", delta: -2, balanceAfter: 38 });
  });

  it("no mínimo vira aviso no início do setor e some quando o estoque é reposto", async () => {
    const itemId = await registerPaper();
    await registerPaper({ name: "Toner 85A", unit: "un", minQuantity: "", initialQuantity: "" });
    unwrap(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "30", counterpart: "Gráfica" }));

    const home = unwrap(await getHome(almoxAdmin, NOW));
    expect(home.assets).toBeNull();
    expect(home.stock).toMatchObject({ total: 2, lowCount: 2 });
    expect(home.stock?.low.map((item) => [item.name, item.warning])).toEqual([
      ["Papel A4", "No mínimo (10 de 10)"],
      ["Toner 85A", "Sem estoque"],
    ]);
    expect(unwrap(await listStock(almoxAdmin, { search: "papel", filter: "baixo" })).items.map((item) => item.name)).toEqual(["Papel A4"]);

    unwrap(await moveStock(almoxAdmin, itemId, { type: "in", quantity: "50" }));
    expect(unwrap(await listStock(almoxAdmin, { search: "", filter: "baixo" })).items.map((item) => item.name)).toEqual(["Toner 85A"]);
  });

  it("estorno desfaz com outro registro; entrada que já saiu não se estorna", async () => {
    const itemId = await registerPaper();
    const out = unwrap(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "35", counterpart: "Secretaria" }));
    const [, initial] = world().movementsOf(itemId);
    expect(failureOf(await reverseStockMovement(almoxAdmin, { movementId: initial.id, reason: "" })).code).toBe("CHANGED_SINCE");

    const reversal = unwrap(await reverseStockMovement(almoxAdmin, { movementId: out.movementId, reason: "Lancei no item errado" }));
    expect(world().stockItem(itemId).quantity).toBe(40);
    expect(world().movementsOf(itemId)[0]).toMatchObject({ id: reversal.movementId, type: "reversal", delta: 35, balanceAfter: 40, reversesMovementId: out.movementId, note: "Lancei no item errado" });
    expect(failureOf(await reverseStockMovement(almoxAdmin, { movementId: out.movementId, reason: "" })).code).toBe("ALREADY_REVERSED");
    expect(failureOf(await reverseStockMovement(almoxAdmin, { movementId: reversal.movementId, reason: "" })).code).toBe("NOT_REVERSIBLE");

    const seen = unwrap(await getStockItem(almoxAdmin, itemId));
    expect(seen.movements.map((movement) => [movement.reversed, movement.canReverse])).toEqual([
      [false, false],
      [true, false],
      [false, true],
    ]);
  });

  it("quem não vê valores não os informa nem os recebe", async () => {
    const clerk = world().access(almox, "agent", ["register", "stock"], ANA);
    const itemId = unwrap(await registerStockItem(clerk, { name: "Caneta azul", initialQuantity: "100", unitCostCents: 150 })).itemId;
    unwrap(await moveStock(clerk, itemId, { type: "in", quantity: "50", unitCostCents: 999 }));
    expect(world().stockItem(itemId)).toMatchObject({ quantity: 150, lastUnitCostCents: null });

    unwrap(await moveStock(almoxAdmin, itemId, { type: "in", quantity: "10", unitCostCents: 180, counterpart: "Papelaria" }));
    const seenByClerk = unwrap(await getStockItem(clerk, itemId));
    expect(seenByClerk).toMatchObject({ lastUnitCostCents: null, valueCents: null });
    expect(JSON.stringify(seenByClerk)).not.toMatch(/R\$|Custo/);
    expect(unwrap(await getStockItem(almoxAdmin, itemId)).movements[0].lines.join(" ").replace(/\s/g, " ")).toContain("Custo: R$ 1,80 por un · total R$ 18,00");

    // Sem a liberação de estoque, o agente consulta e não lança.
    const reader = world().access(almox, "agent", [], ANA);
    expect(reader.capabilities).toMatchObject({ viewStock: true, moveStock: false, registerStock: false });
    expect(unwrap(await getStockItem(reader, itemId)).movements.every((movement) => !movement.canReverse)).toBe(true);
  });

  it("item desativado sai da lista do dia a dia e não recebe movimentação", async () => {
    const itemId = await registerPaper();
    unwrap(await editStockItem(almoxAdmin, { itemId, name: "Papel A4 75 g", unit: "resma", minQuantity: "10", active: false }));
    expect(world().stockItem(itemId)).toMatchObject({ name: "Papel A4 75 g", active: false, quantity: 40 });
    expect(failureOf(await moveStock(almoxAdmin, itemId, { type: "out", quantity: "1", counterpart: "Secretaria" })).code).toBe("INACTIVE");
    expect(unwrap(await listStock(almoxAdmin, { search: "", filter: "todos" }))).toMatchObject({ items: [], total: 0, inactiveCount: 1 });
    expect(unwrap(await listStock(almoxAdmin, { search: "", filter: "desativados" })).items).toHaveLength(1);
  });
});

describe("relatório do setor", () => {
  it("conta o que o setor usa; estornos não contam e valores só para quem os vê", async () => {
    const first = await registerNotebook("PAT-1");
    const second = await registerNotebook("PAT-2");
    unwrap(await registerIntervention(tiAdmin, first, { type: "corrective", description: "Troca de teclado", laborCents: 12_000 }));
    const mistake = unwrap(await registerIntervention(tiAdmin, first, { type: "cleaning", description: "Limpeza" }));
    unwrap(await reverseAssetEvent(tiAdmin, { eventId: mistake.eventId, reason: "" }));
    unwrap(await lendAsset(tiAdmin, { assetId: second, borrower: "Prof. Caio", dueOn: "2026-12-11" }, NOW));

    const later = new Date("2026-12-15T15:00:00Z");
    const report = unwrap(await getReport(tiAdmin, 90, later));
    expect(report).toMatchObject({
      periodDays: 90,
      assets: { total: 2, retired: 0, registeredInPeriod: 2, byStatus: [{ label: "Em uso", count: 2 }], byCategory: [{ label: "Notebook", count: 2 }] },
      maintenance: { count: 1, byType: [{ label: "Corretiva", count: 1 }], mostServiced: [{ assetId: first, count: 1 }] },
      loans: { open: 1, overdue: 1, lentInPeriod: 1, returnedInPeriod: 0, openList: [{ assetId: second, borrower: "Prof. Caio", overdue: true }] },
      stock: null,
      costs: { laborCents: 12_000, stockValueCents: null },
    });
    // Período fora da lista cai no primeiro (30 dias).
    expect(unwrap(await getReport(tiAdmin, 7, later)).periodDays).toBe(30);
  });

  it("almoxarifado: entradas, saídas e o que mais saiu", async () => {
    const paper = await registerPaper();
    const toner = await registerPaper({ name: "Toner 85A", unit: "un", minQuantity: "2", initialQuantity: "6", unitCostCents: 9_000 });
    unwrap(await moveStock(almoxAdmin, paper, { type: "out", quantity: "12", counterpart: "Secretaria" }));
    unwrap(await moveStock(almoxAdmin, toner, { type: "out", quantity: "4", counterpart: "Laboratório" }));
    unwrap(await moveStock(almoxAdmin, paper, { type: "out", quantity: "3", counterpart: "Biblioteca" }));

    const report = unwrap(await getReport(almoxAdmin, 30, NOW));
    expect(report.assets).toBeNull();
    expect(report.loans).toBeNull();
    expect(report.stock).toMatchObject({ items: 2, low: 1, entries: 46, exits: 19 });
    expect(report.stock?.mostWithdrawn.map((row) => [row.label, row.quantity])).toEqual([
      ["Papel A4 (resma)", 15],
      ["Toner 85A (un)", 4],
    ]);
    expect(report.costs).toMatchObject({ purchaseCents: null, stockValueCents: 25 * 2_500 + 2 * 9_000, stockEntriesCents: 40 * 2_500 + 6 * 9_000 });
  });
});
