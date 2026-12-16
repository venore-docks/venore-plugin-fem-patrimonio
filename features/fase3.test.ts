import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Person } from "../contracts/types";
import { assetWarnings } from "../shared/rules/assets";
import { ticketAssetCode } from "../shared/rules/tickets";
import type { SectorAccess } from "../shared/sector-access";
import { TECH_FEATURES, createWorld, type World } from "../tests/support/fake-world";
import { changeAssetStatus } from "./change-asset-status/service";
import { editAsset } from "./edit-asset/service";
import { getAsset } from "./get-asset/service";
import { closeInventory, getInventories, getInventory, scanInventory, startInventory, unmarkInventoryItem } from "./inventory/service";
import { addAssetLink, getAssetLinks, removeAssetLink } from "./link-assets/service";
import { linkLabel } from "./link-label/service";
import { getSuppliers, saveSupplier } from "./manage-suppliers/service";
import { moveAsset } from "./move-asset/service";
import { registerAsset } from "./register-asset/service";
import { registerIntervention } from "./register-intervention/service";
import { reverseAssetEvent } from "./reverse-asset-event/service";
import { findTicketAsset, getTicketAssets, linkTicketAssets, listTicketAssets, listTicketsOfAsset } from "./ticket-assets/service";
import { updateMaintenance } from "./update-maintenance/service";

// Fase 3: manutenção com retorno previsto e assistência, dados de compra, fornecedores, vínculos entre equipamentos,
// conferência de local e equipamento em chamado do Colabora. Casos de uso de verdade sobre um banco em memória.

const current = vi.hoisted(() => ({ world: null as unknown }));
const world = () => current.world as World;

vi.mock("../shared/stores/unit-of-work", () => ({
  inTransaction: (work: Parameters<World["run"]>[0]) => world().run(work),
}));
vi.mock("../shared/stores/asset-store", () => ({
  findAssetRecord: (assetId: string) => world().findAssetRecord(assetId),
  listAssetRecords: (sectorId: string) => world().listAssetRecords(sectorId),
  listAssetEvents: (assetId: string) => world().listAssetEvents(assetId),
  findAssetByLegacyTag: (tag: string) => world().findAssetByLegacyTag(tag),
  findAssetByNumber: (assetNumber: string) => world().findAssetByNumber(assetNumber),
}));
vi.mock("../shared/stores/sector-store", () => ({
  findSector: (id: string) => world().findSector(id),
}));
vi.mock("../shared/stores/label-store", () => ({
  findLabel: (code: string) => world().findLabel(code),
}));
vi.mock("../shared/stores/team-store", () => ({
  latestAcceptances: (assetIds: string[], email: string) => world().latestAcceptances(assetIds, email),
}));
vi.mock("../shared/stores/supplier-store", () => ({
  listSuppliers: () => world().listSuppliers(),
}));
vi.mock("../shared/stores/link-store", () => ({
  listActiveLinks: (assetId: string) => world().listActiveLinks(assetId),
}));
vi.mock("../shared/stores/inventory-store", () => ({
  listInventories: (sectorId: string, limit: number) => world().listInventories(sectorId, limit),
  findInventory: (inventoryId: string) => world().findInventory(inventoryId),
  listInventoryItems: (inventoryIds: string[]) => world().listInventoryItems(inventoryIds),
}));
vi.mock("../shared/stores/ticket-store", () => ({
  listAssetTickets: (assetId: string) => world().listAssetTickets(assetId),
  listTicketLinks: (ticketId: number) => world().listTicketLinks(ticketId),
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

let ti: ReturnType<World["addSector"]>;
let admin: SectorAccess;
let notebooks: { id: string };
let workshop: { id: string };
let room: { id: string };

beforeEach(() => {
  current.world = createWorld();
  ti = world().addSector("Tecnologia", [...TECH_FEATURES, "tickets"], "tecnologia");
  admin = world().access(ti, "admin", [], ANA);
  notebooks = world().addCategory("Notebook");
  workshop = world().addLocation("Oficina da TI");
  room = world().addLocation("Sala 12");
});

async function register(assetNumber: string, extra: Record<string, unknown> = {}, access: SectorAccess = admin): Promise<string> {
  return unwrap(await registerAsset(access, { assetNumber, categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: room.id, ...extra })).assetId;
}

const lastEvent = async (assetId: string) => unwrap(await getAsset(admin, assetId)).events[0];

describe("manutenção com retorno previsto", () => {
  it("ao entrar em manutenção guarda retorno, assistência e o que se aguarda, e mostra no histórico", async () => {
    const assetId = await register("PAT-1");
    const fix = world().addSupplier("TecnoFix");
    unwrap(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "Não liga", maintenanceDueOn: "2027-02-10", maintenanceSupplierId: fix.id, maintenanceNote: "orçamento" }));
    expect(world().asset(assetId)).toMatchObject({ status: "maintenance", maintenanceDueOn: "2027-02-10", maintenanceSupplierId: fix.id, maintenanceNote: "orçamento" });
    const detail = unwrap(await getAsset(admin, assetId));
    expect(detail.maintenance).toEqual({ dueOn: "2027-02-10", supplierId: fix.id, supplierName: "TecnoFix", note: "orçamento" });
    expect(detail.events[0].lines.join(" | ")).toContain("Retorno previsto para 10/02/2027 · Assistência TecnoFix · orçamento");
  });

  it("retorno vencido pede atenção; no dia, avisa; fora da manutenção, não", () => {
    const base = { lampHours: null, lampLifeHours: null, warrantyUntil: null, loanedTo: null, loanDueOn: null, maintenanceDueOn: "2027-02-10" };
    expect(assetWarnings({ ...base, status: "maintenance" }, "2027-02-13")).toEqual(["Retorno da manutenção atrasado há 3 dias"]);
    expect(assetWarnings({ ...base, status: "waiting_part" }, "2027-02-10")).toEqual(["Retorno da manutenção previsto para hoje"]);
    expect(assetWarnings({ ...base, status: "maintenance" }, "2027-02-09")).toEqual([]);
    expect(assetWarnings({ ...base, status: "in_use" }, "2027-03-01")).toEqual([]);
  });

  it("sair da manutenção limpa os dados, e o estorno devolve situação e dados", async () => {
    const assetId = await register("PAT-1");
    const fix = world().addSupplier("TecnoFix");
    unwrap(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceDueOn: "2027-02-10", maintenanceSupplierId: fix.id, maintenanceNote: "" }));
    const back = unwrap(await changeAssetStatus(admin, { assetId, status: "in_use", reason: "Voltou" }));
    expect(world().asset(assetId)).toMatchObject({ status: "in_use", maintenanceDueOn: null, maintenanceSupplierId: null, maintenanceNote: "" });
    expect(unwrap(await getAsset(admin, assetId)).maintenance).toBeNull();
    unwrap(await reverseAssetEvent(admin, { eventId: back.eventId, reason: "engano" }));
    expect(world().asset(assetId)).toMatchObject({ status: "maintenance", maintenanceDueOn: "2027-02-10", maintenanceSupplierId: fix.id });
  });

  it("estornar a entrada em manutenção limpa o que ela anotou", async () => {
    const assetId = await register("PAT-1");
    const entered = unwrap(await changeAssetStatus(admin, { assetId, status: "waiting_part", reason: "", maintenanceDueOn: "2027-02-10", maintenanceNote: "placa" }));
    unwrap(await reverseAssetEvent(admin, { eventId: entered.eventId, reason: "engano" }));
    expect(world().asset(assetId)).toMatchObject({ status: "in_use", maintenanceDueOn: null, maintenanceNote: "" });
  });

  it("de em manutenção para aguardando peça, sem dados novos, o que estava anotado continua", async () => {
    const assetId = await register("PAT-1");
    unwrap(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceDueOn: "2027-02-10", maintenanceNote: "orçamento" }));
    unwrap(await changeAssetStatus(admin, { assetId, status: "waiting_part", reason: "" }));
    expect(world().asset(assetId)).toMatchObject({ status: "waiting_part", maintenanceDueOn: "2027-02-10", maintenanceNote: "orçamento" });
  });

  it("corrigir o retorno previsto fica no histórico; fora da manutenção, não se aplica", async () => {
    const assetId = await register("PAT-1");
    expect(failureOf(await updateMaintenance(admin, { assetId, dueOn: "2027-02-10" })).code).toBe("NOT_IN_MAINTENANCE");
    unwrap(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceDueOn: "2027-02-10" }));
    expect(failureOf(await updateMaintenance(admin, { assetId, dueOn: "2027-02-10" })).code).toBe("NOTHING_CHANGED");
    unwrap(await updateMaintenance(admin, { assetId, dueOn: "2027-03-01", note: "peça atrasou" }));
    expect(world().asset(assetId)).toMatchObject({ maintenanceDueOn: "2027-03-01", maintenanceNote: "peça atrasou" });
    const event = await lastEvent(assetId);
    expect(event.title).toBe("Cadastro corrigido");
    expect(event.lines).toContain("Retorno previsto: 10/02/2027 → 01/03/2027");
    expect(event.lines).toContain("Aguardando: — → peça atrasou");
  });

  it("data inválida e assistência desativada são recusadas, e nada muda", async () => {
    const assetId = await register("PAT-1");
    const old = world().addSupplier("Antiga", false);
    expect(failureOf(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceDueOn: "amanhã" })).message).toBe("Data de retorno inválida.");
    expect(failureOf(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceSupplierId: old.id })).message).toBe("Fornecedor não encontrado.");
    expect(world().asset(assetId).status).toBe("in_use");
  });

  it("a intervenção que devolve o equipamento ao uso encerra a manutenção, e o estorno a reabre", async () => {
    const assetId = await register("PAT-1");
    unwrap(await changeAssetStatus(admin, { assetId, status: "maintenance", reason: "", maintenanceDueOn: "2027-02-10", maintenanceNote: "fonte" }));
    const done = unwrap(await registerIntervention(admin, assetId, { type: "corrective", description: "Trocada a fonte", statusAfter: "in_use" }));
    expect(world().asset(assetId)).toMatchObject({ status: "in_use", maintenanceDueOn: null, maintenanceNote: "" });
    unwrap(await reverseAssetEvent(admin, { eventId: done.eventId, reason: "lançado no equipamento errado" }));
    expect(world().asset(assetId)).toMatchObject({ status: "maintenance", maintenanceDueOn: "2027-02-10", maintenanceNote: "fonte" });
  });
});

describe("fornecedores e dados de compra", () => {
  it("cria, não repete o nome entre ativos e desativa sem apagar", async () => {
    const id = unwrap(await saveSupplier({ name: "Kalunga", contact: "(41) 3333-0000" })).id;
    expect(failureOf(await saveSupplier({ name: "kalunga" })).code).toBe("DUPLICATE");
    unwrap(await saveSupplier({ id, name: "Kalunga", active: false }));
    expect(unwrap(await getSuppliers())).toEqual([{ id, name: "Kalunga", contact: "(41) 3333-0000", active: false }]);
    // Desativado, o nome fica livre para um cadastro novo.
    unwrap(await saveSupplier({ name: "Kalunga" }));
    expect(world().suppliers).toHaveLength(2);
  });

  it("o cadastro guarda fornecedor e nota fiscal, e a correção mostra a troca no histórico", async () => {
    const dell = world().addSupplier("Dell Brasil");
    const kalunga = world().addSupplier("Kalunga");
    const assetId = await register("PAT-1", { purchaseSupplierId: dell.id, invoiceNumber: "NF 12345" });
    const detail = unwrap(await getAsset(admin, assetId));
    expect([detail.purchaseSupplierName, detail.invoiceNumber]).toEqual(["Dell Brasil", "NF 12345"]);
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", categoryId: notebooks.id, brand: "Dell", model: "Latitude", purchaseSupplierId: kalunga.id, invoiceNumber: "NF 999" } }));
    const event = await lastEvent(assetId);
    expect(event.lines).toContain("Fornecedor: Dell Brasil → Kalunga");
    expect(event.lines).toContain("Nota fiscal: NF 12345 → NF 999");
  });

  it("fornecedor que não existe é recusado no cadastro", async () => {
    expect(failureOf(await registerAsset(admin, { assetNumber: "PAT-1", categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: room.id, purchaseSupplierId: "nao-existe" })).message).toBe("Fornecedor não encontrado.");
  });
});

describe("vínculos entre equipamentos", () => {
  it("a parte e o conjunto se enxergam, cada um do seu lado", async () => {
    const station = await register("PAT-1");
    const monitor = await register("PAT-2");
    unwrap(await addAssetLink(admin, { assetId: monitor, otherCode: "pat-1", kind: "part_of", note: "monitor da estação" }));
    expect(await getAssetLinks(admin, monitor)).toMatchObject([{ relation: "part_of", note: "monitor da estação", other: { id: station, assetNumber: "PAT-1" } }]);
    expect(await getAssetLinks(admin, station)).toMatchObject([{ relation: "has_part", other: { id: monitor, assetNumber: "PAT-2" } }]);
  });

  it("recusa o próprio equipamento, par repetido, segunda 'parte de' e ciclo", async () => {
    const a = await register("PAT-1");
    const b = await register("PAT-2");
    const c = await register("PAT-3");
    expect(failureOf(await addAssetLink(admin, { assetId: a, otherCode: "PAT-1", kind: "related" })).code).toBe("VALIDATION");
    expect(failureOf(await addAssetLink(admin, { assetId: a, otherCode: "PAT-2", kind: "junto" })).code).toBe("VALIDATION");
    unwrap(await addAssetLink(admin, { assetId: a, otherCode: "PAT-2", kind: "part_of" }));
    expect(failureOf(await addAssetLink(admin, { assetId: b, otherCode: "PAT-1", kind: "related" })).code).toBe("DUPLICATE");
    expect(failureOf(await addAssetLink(admin, { assetId: a, otherCode: "PAT-3", kind: "part_of" })).code).toBe("ALREADY_PART");
    unwrap(await addAssetLink(admin, { assetId: b, otherCode: "PAT-3", kind: "part_of" }));
    // A faz parte de B, B faz parte de C: C não pode fazer parte de A.
    expect(failureOf(await addAssetLink(admin, { assetId: c, otherCode: "PAT-1", kind: "part_of" })).code).toBe("CYCLE");
    expect(world().links).toHaveLength(2);
  });

  it("equipamento de outro setor não se vincula nem aparece", async () => {
    const other = world().addSector("Editora", TECH_FEATURES, "editora");
    const otherAdmin = world().access(other, "admin", [], BIA);
    const printers = world().addCategory("Impressora", { sector: other });
    unwrap(await registerAsset(otherAdmin, { assetNumber: "EDT-1", categoryId: printers.id, brand: "HP", model: "M404", locationId: room.id }));
    const mine = await register("PAT-1");
    expect(failureOf(await addAssetLink(admin, { assetId: mine, otherCode: "EDT-1", kind: "related" })).code).toBe("NOT_FOUND");
    expect(failureOf(await addAssetLink(otherAdmin, { assetId: mine, otherCode: "EDT-1", kind: "related" })).code).toBe("NOT_FOUND");
  });

  it("desfazer não apaga: o vínculo fica com quem desfez, some da ficha e pode ser refeito", async () => {
    const a = await register("PAT-1");
    await register("PAT-2");
    const { linkId } = unwrap(await addAssetLink(admin, { assetId: a, otherCode: "PAT-2", kind: "related" }));
    unwrap(await removeAssetLink(admin, { linkId }));
    expect(world().links[0]).toMatchObject({ id: linkId, removedByName: "Ana" });
    expect(world().links[0].removedAt).not.toBeNull();
    expect(await getAssetLinks(admin, a)).toEqual([]);
    expect(failureOf(await removeAssetLink(admin, { linkId })).code).toBe("NOTHING_CHANGED");
    unwrap(await addAssetLink(admin, { assetId: a, otherCode: "PAT-2", kind: "related" }));
    expect(world().links).toHaveLength(2);
  });
});

describe("conferência de local", () => {
  it("espera o que o cadastro diz que está no local, menos os baixados, e não abre duas no mesmo local", async () => {
    const a = await register("PAT-1");
    await register("PAT-2");
    const retired = await register("PAT-3");
    await register("PAT-4", { locationId: workshop.id });
    unwrap(await changeAssetStatus(admin, { assetId: retired, status: "retired", reason: "Sem conserto" }));
    const started = unwrap(await startInventory(admin, { locationId: room.id }));
    expect(started.resumed).toBe(false);
    expect(unwrap(await startInventory(admin, { locationId: room.id }))).toEqual({ inventoryId: started.inventoryId, resumed: true });
    const detail = unwrap(await getInventory(admin, started.inventoryId));
    expect(detail.missingItems.map((item) => item.assetNumber)).toEqual(["PAT-1", "PAT-2"]);
    expect([detail.expected, detail.found, detail.missing, detail.outOfPlace]).toEqual([2, 0, 2, 0]);
    expect(detail.missingItems[0].assetId).toBe(a);
  });

  it("lê pela etiqueta, pelo número e direto da lista; repetir não conta duas vezes", async () => {
    const a = await register("PAT-1");
    const b = await register("PAT-2");
    world().addLabel("ACDEFG");
    unwrap(await linkLabel(admin, { assetId: a, labelCode: "ACDEFG" }));
    const { inventoryId } = unwrap(await startInventory(admin, { locationId: room.id }));
    expect(unwrap(await scanInventory(admin, { inventoryId, code: "https://portal.test/q/ACDEFG" }))).toMatchObject({ outcome: "found", assetNumber: "PAT-1", name: "Notebook Dell Latitude" });
    expect(unwrap(await scanInventory(admin, { inventoryId, code: "acd-efg" })).outcome).toBe("already");
    expect(unwrap(await scanInventory(admin, { inventoryId, assetId: b })).outcome).toBe("found");
    const detail = unwrap(await getInventory(admin, inventoryId));
    expect([detail.found, detail.missing]).toEqual([2, 0]);
    expect(detail.foundItems[0].foundByName).toBe("Ana");
  });

  it("equipamento de outro local entra como fora do lugar, sem mudar o cadastro; trazer para cá é a mudança de local", async () => {
    const stray = await register("PAT-9", { locationId: workshop.id });
    const { inventoryId } = unwrap(await startInventory(admin, { locationId: room.id }));
    expect(unwrap(await scanInventory(admin, { inventoryId, code: "PAT-9" }))).toMatchObject({ outcome: "out_of_place", fromLocationName: "Oficina da TI" });
    expect(world().asset(stray).locationId).toBe(workshop.id);
    let detail = unwrap(await getInventory(admin, inventoryId));
    expect(detail.outOfPlaceItems).toMatchObject([{ assetNumber: "PAT-9", fromLocationName: "Oficina da TI", canMoveHere: true }]);
    unwrap(await moveAsset(admin, { assetId: stray, locationId: room.id, reason: "Encontrado na conferência de Sala 12" }));
    detail = unwrap(await getInventory(admin, inventoryId));
    expect(detail.outOfPlaceItems).toMatchObject([{ canMoveHere: false, currentLocationName: "Sala 12" }]);
    expect(detail.expected).toBe(0);
  });

  it("código de outro setor, de baixado ou desconhecido não entra", async () => {
    const other = world().addSector("Editora", TECH_FEATURES, "editora");
    const otherAdmin = world().access(other, "admin", [], BIA);
    const printers = world().addCategory("Impressora", { sector: other });
    unwrap(await registerAsset(otherAdmin, { assetNumber: "EDT-1", categoryId: printers.id, brand: "HP", model: "M404", locationId: room.id }));
    const retired = await register("PAT-3", { locationId: workshop.id });
    unwrap(await changeAssetStatus(admin, { assetId: retired, status: "retired", reason: "Sem conserto" }));
    const { inventoryId } = unwrap(await startInventory(admin, { locationId: room.id }));
    expect(failureOf(await scanInventory(admin, { inventoryId, code: "EDT-1" })).code).toBe("NOT_FOUND");
    expect(failureOf(await scanInventory(admin, { inventoryId, code: "NADA-0" })).code).toBe("NOT_FOUND");
    expect(failureOf(await scanInventory(admin, { inventoryId, code: "PAT-3" })).code).toBe("RETIRED");
    expect(failureOf(await getInventory(otherAdmin, inventoryId)).code).toBe("NOT_FOUND");
    expect(failureOf(await scanInventory(otherAdmin, { inventoryId, code: "EDT-1" })).code).toBe("NOT_FOUND");
    expect(world().inventoryItems).toHaveLength(0);
  });

  it("desmarca enquanto aberta; encerrada, vira relatório e não muda mais", async () => {
    const a = await register("PAT-1");
    await register("PAT-2");
    const { inventoryId } = unwrap(await startInventory(admin, { locationId: room.id }));
    unwrap(await scanInventory(admin, { inventoryId, assetId: a }));
    unwrap(await unmarkInventoryItem(admin, { inventoryId, assetId: a }));
    expect(unwrap(await getInventory(admin, inventoryId)).found).toBe(0);
    unwrap(await scanInventory(admin, { inventoryId, assetId: a }));
    unwrap(await closeInventory(admin, { inventoryId }));
    expect(failureOf(await scanInventory(admin, { inventoryId, code: "PAT-2" })).code).toBe("CLOSED");
    expect(failureOf(await unmarkInventoryItem(admin, { inventoryId, assetId: a })).code).toBe("CLOSED");
    expect(failureOf(await closeInventory(admin, { inventoryId })).code).toBe("CLOSED");
    const [summary] = unwrap(await getInventories(admin));
    expect(summary).toMatchObject({ locationName: "Sala 12", expected: 2, found: 1, missing: 1, outOfPlace: 0 });
    expect(summary.closedAt).not.toBeNull();
    // Encerrada a anterior, o local pode ser conferido de novo.
    expect(unwrap(await startInventory(admin, { locationId: room.id })).resumed).toBe(false);
  });
});

describe("equipamento em chamado do Colabora", () => {
  const TICKET = { id: 501, number: "20270115001", title: "Notebook não liga" };

  it("o código lido vem do QR inteiro, do código da etiqueta ou do número de patrimônio", () => {
    expect(ticketAssetCode("https://portal.escola.test/q/ACDEFG")).toBe("ACDEFG");
    expect(ticketAssetCode(" acd-efg ")).toBe("ACDEFG");
    expect(ticketAssetCode("pat-1001")).toBe("PAT1001");
    expect(ticketAssetCode("")).toBe("");
  });

  it("quem abre o chamado acha o equipamento pela etiqueta e recebe só o que o identifica", async () => {
    const assetId = await register("PAT-1", { purchasePriceCents: 450000 });
    world().addLabel("ACDEFG");
    unwrap(await linkLabel(admin, { assetId, labelCode: "ACDEFG" }));
    const found = unwrap(await findTicketAsset("https://portal.escola.test/q/ACDEFG"));
    expect(found).toEqual({ id: assetId, assetNumber: "PAT-1", name: "Notebook Dell Latitude", locationName: "Sala 12", sectorName: "Tecnologia", href: `/patrimonio/tecnologia/equipamentos/${assetId}` });
    expect(unwrap(await findTicketAsset("PAT-1")).id).toBe(assetId);
  });

  it("setor sem o recurso, setor desativado e equipamento baixado não entram em chamado", async () => {
    const closed = world().addSector("Editora", TECH_FEATURES, "editora");
    const closedAdmin = world().access(closed, "admin", [], BIA);
    const printers = world().addCategory("Impressora", { sector: closed });
    const printer = unwrap(await registerAsset(closedAdmin, { assetNumber: "EDT-1", categoryId: printers.id, brand: "HP", model: "M404", locationId: room.id })).assetId;
    const off = failureOf(await findTicketAsset("EDT-1"));
    expect(off.code).toBe("NOT_OPEN");
    expect(off.message).toContain("O setor Editora ainda não liberou");
    expect(off.message).toContain("Chamados (Colabora)");
    expect(failureOf(await findTicketAsset("NADA-0")).code).toBe("NOT_FOUND");
    expect(failureOf(await findTicketAsset("  ")).code).toBe("VALIDATION");
    const retired = await register("PAT-3");
    unwrap(await changeAssetStatus(admin, { assetId: retired, status: "retired", reason: "Sem conserto" }));
    expect(failureOf(await findTicketAsset("PAT-3")).message).toContain("foi baixado");
    expect(await getTicketAssets([printer, retired, "nao-existe"])).toEqual([]);
    await world().updateSector(ti.id, { name: ti.name, description: "", features: ti.features, active: false });
    const mine = await register("PAT-4");
    expect(await getTicketAssets([mine])).toEqual([]);
  });

  it("liga os equipamentos ao chamado uma vez só e deixa de fora o que não pode entrar", async () => {
    const a = await register("PAT-1");
    const b = await register("PAT-2");
    const linked = unwrap(await linkTicketAssets(BIA, { assetIds: [a, b, a, "nao-existe"], ticket: TICKET }));
    expect(linked.map((asset) => asset.assetNumber)).toEqual(["PAT-1", "PAT-2"]);
    unwrap(await linkTicketAssets(BIA, { assetIds: [a], ticket: TICKET }));
    expect(world().assetTickets).toHaveLength(2);
    expect(world().assetTickets[0]).toMatchObject({ assetId: a, ticketId: 501, ticketNumber: "20270115001", ticketTitle: "Notebook não liga", openedByEmail: BIA.email, openedByName: "Bia" });
    expect((await listTicketAssets(501)).map((asset) => asset.assetNumber)).toEqual(["PAT-1", "PAT-2"]);
    expect(await listTicketAssets("abc")).toEqual([]);
    expect(failureOf(await linkTicketAssets(BIA, { assetIds: [a], ticket: { id: 0, number: "", title: "" } })).code).toBe("VALIDATION");
  });

  it("a ficha lista os chamados; estado e link só dos que a pessoa abre no Colabora", async () => {
    const a = await register("PAT-1");
    unwrap(await linkTicketAssets(BIA, { assetIds: [a], ticket: TICKET }));
    unwrap(await linkTicketAssets(BIA, { assetIds: [a], ticket: { id: 502, number: "20270116002", title: "Tela piscando" } }));
    const lookup = async () => new Map([[501, { stateLabel: "Em andamento", closed: false, href: "/colabora/chamado/id/501" }]]);
    const tickets = await listTicketsOfAsset(a, lookup);
    expect(tickets).toMatchObject([
      { ticketId: 502, number: "20270116002", title: "Tela piscando", openedByName: "Bia", stateLabel: null, href: null },
      { ticketId: 501, stateLabel: "Em andamento", closed: false, href: "/colabora/chamado/id/501" },
    ]);
  });
});
