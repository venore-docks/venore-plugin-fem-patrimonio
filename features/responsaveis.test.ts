import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OperationResult } from "@venore/plugin-sdk";
import type { CustomFieldDef, Person } from "../contracts/types";
import type { FindPerson } from "../shared/people";
import type { SectorAccess } from "../shared/sector-access";
import { TECH_FEATURES, createWorld, type World } from "../tests/support/fake-world";
import { editAsset } from "./edit-asset/service";
import { getAsset } from "./get-asset/service";
import { confirmImport, previewImport } from "./import-assets/service";
import { getCatalog, saveCategoryFields } from "./manage-catalog/service";
import { addTeamMember, getTeams, removeTeamMember, saveTeam } from "./manage-teams/service";
import { acceptTerm, listMyAssets } from "./my-assets/service";
import { registerAsset } from "./register-asset/service";

// Fase 2: campos a mais por categoria, responsável (pessoa ou equipe), "Meus equipamentos", termo de responsabilidade
// e importação por planilha. Casos de uso de verdade sobre um banco em memória.

const current = vi.hoisted(() => ({ world: null as unknown }));
const world = () => current.world as World;

vi.mock("../shared/stores/unit-of-work", () => ({
  inTransaction: (work: Parameters<World["run"]>[0]) => world().run(work),
}));
vi.mock("../shared/stores/asset-store", () => ({
  findAssetRecord: (assetId: string) => world().findAssetRecord(assetId),
  listAssetEvents: (assetId: string) => world().listAssetEvents(assetId),
  listResponsibleAssetRecords: (email: string, teamIds: string[]) => world().listResponsibleAssetRecords(email, teamIds),
  listAssetKeys: () => world().listAssetKeys(),
}));
vi.mock("../shared/stores/sector-store", () => ({
  listSectors: () => world().listSectors(),
  findSector: (id: string) => world().findSector(id),
}));
vi.mock("../shared/stores/catalog-store", () => ({
  listCategories: (sectorId: string) => world().listCategories(sectorId),
  findCategory: (id: string) => world().findCategory(id),
  updateCategory: (id: string, values: Parameters<World["updateCategory"]>[1]) => world().updateCategory(id, values),
  findCategoryByPrefix: (prefix: string) => world().findCategoryByPrefix(prefix),
}));
vi.mock("../shared/stores/label-store", () => ({
  categoryHasBatches: (categoryId: string) => world().categoryHasBatches(categoryId),
}));
vi.mock("../shared/stores/place-store", () => ({
  listLocationPlaces: () => world().listLocationPlaces(),
}));
vi.mock("../shared/stores/supplier-store", () => ({
  listSuppliers: () => world().listSuppliers(),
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
const CAIO: Person = { email: "caio@escola.test", name: "Caio" };
const ACCOUNTS = [ANA, BIA, CAIO];
const findPerson: FindPerson = async (email) => ACCOUNTS.find((person) => person.email === email) ?? null;

const RAM: CustomFieldDef = { key: "memoria", label: "Memória", type: "choice", required: true, options: ["8 GB", "16 GB"] };
const CPU: CustomFieldDef = { key: "processador", label: "Processador", type: "text", required: false, options: [] };

let admin: SectorAccess;
let agentNoCosts: SectorAccess;
let notebooks: { id: string };
let room: { id: string };

beforeEach(() => {
  current.world = createWorld();
  const ti = world().addSector("Tecnologia", [...TECH_FEATURES, "responsibility_term"], "tecnologia");
  admin = world().access(ti, "admin", [], ANA);
  agentNoCosts = world().access(ti, "agent", ["registerAssets", "viewAssets"], CAIO);
  notebooks = world().addCategory("Notebook", { customFields: [RAM, CPU] });
  room = world().addLocation("Oficina da TI");
});

// Relógio do teste: cada chamada anda um minuto (o serviço recebe o "agora" de fora).
let minutes = 0;
const next = () => new Date(Date.parse("2027-01-10T12:00:00Z") + (minutes += 1) * 60_000);

const base = () => ({ categoryId: notebooks.id, brand: "Dell", model: "Latitude", locationId: room.id, customValues: { memoria: "8 GB" } });

async function register(assetNumber: string, extra: Record<string, unknown> = {}): Promise<string> {
  return unwrap(await registerAsset(admin, { assetNumber, ...base(), ...extra }, findPerson, next())).assetId;
}

describe("campos a mais da categoria", () => {
  it("o administrador define os campos e o catálogo passa a trazê-los", async () => {
    const saved = unwrap(await saveCategoryFields(admin, { categoryId: notebooks.id, fields: [{ key: "memoria", label: "Memória RAM", type: "choice", required: true, options: ["8 GB", "16 GB", "32 GB"] }, { label: "Tela (pol.)", type: "number" }] }));
    expect(saved.fields).toBe(2);
    const catalog = unwrap(await getCatalog(admin));
    expect(catalog.categories[0].customFields.map((field) => [field.key, field.label])).toEqual([
      ["memoria", "Memória RAM"],
      ["tela_pol", "Tela (pol.)"],
    ]);
  });

  it("categoria de outro setor responde não encontrada", async () => {
    const other = world().addSector("Editora", TECH_FEATURES, "editora");
    const foreign = world().addCategory("Impressora", { sector: other });
    expect(failureOf(await saveCategoryFields(admin, { categoryId: foreign.id, fields: [] })).code).toBe("NOT_FOUND");
  });

  it("o cadastro exige o campo obrigatório e grava os valores", async () => {
    expect(failureOf(await registerAsset(admin, { assetNumber: "PAT-1", ...base(), customValues: {} }, findPerson)).message).toBe('Preencha "Memória".');
    const assetId = await register("PAT-1", { customValues: { memoria: "16 gb", processador: "i5" } });
    expect(world().asset(assetId).customValues).toEqual({ memoria: "16 GB", processador: "i5" });
    const detail = unwrap(await getAsset(admin, assetId));
    expect(detail.customFields).toEqual([
      { key: "memoria", label: "Memória", value: "16 GB" },
      { key: "processador", label: "Processador", value: "i5" },
    ]);
  });

  it("a correção registra no histórico o campo que mudou, com o nome dele", async () => {
    const assetId = await register("PAT-1", { customValues: { memoria: "8 GB", processador: "i5" } });
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), customValues: { memoria: "16 GB", processador: "i5" } } }, findPerson));
    const detail = unwrap(await getAsset(admin, assetId));
    expect(detail.events[0].lines.join(" ")).toContain("Memória");
    expect(detail.events[0].lines.join(" ")).toContain("16 GB");
    expect(world().asset(assetId).customValues).toEqual({ memoria: "16 GB", processador: "i5" });
  });

  it("um campo que saiu da categoria some da ficha, mas o valor continua gravado", async () => {
    const assetId = await register("PAT-1", { customValues: { memoria: "8 GB", processador: "i5" } });
    unwrap(await saveCategoryFields(admin, { categoryId: notebooks.id, fields: [{ key: "memoria", label: "Memória", type: "choice", required: true, options: ["8 GB", "16 GB"] }] }));
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), brand: "Lenovo" } }, findPerson));
    expect(world().asset(assetId).customValues).toEqual({ processador: "i5", memoria: "8 GB" });
    expect(unwrap(await getAsset(admin, assetId)).customFields.map((field) => field.key)).toEqual(["memoria"]);
  });
});

describe("equipes da instituição", () => {
  it("cria, recusa nome repetido entre ativas e desativa sem apagar", async () => {
    const id = unwrap(await saveTeam({ name: "Suporte de TI" })).id;
    expect(failureOf(await saveTeam({ name: "suporte de ti" })).code).toBe("DUPLICATE");
    unwrap(await saveTeam({ id, name: "Suporte de TI", active: false }));
    expect(world().teams).toHaveLength(1);
    expect(world().teams[0].active).toBe(false);
    // Com a antiga desativada, o nome fica livre.
    unwrap(await saveTeam({ name: "Suporte de TI" }));
    expect(world().teams).toHaveLength(2);
  });

  it("só entra na equipe quem tem conta no portal; sair apaga o vínculo", async () => {
    const id = unwrap(await saveTeam({ name: "Suporte" })).id;
    expect(failureOf(await addTeamMember({ teamId: id, email: "ninguem@escola.test" }, findPerson)).code).toBe("NO_ACCOUNT");
    unwrap(await addTeamMember({ teamId: id, email: " BIA@escola.test " }, findPerson));
    expect(unwrap(await getTeams())[0].members).toEqual([BIA]);
    unwrap(await removeTeamMember({ teamId: id, email: BIA.email }));
    expect(unwrap(await getTeams())[0].members).toEqual([]);
  });
});

describe("responsável pelo equipamento", () => {
  it("o responsável precisa ter conta no portal e a equipe precisa estar ativa", async () => {
    expect(failureOf(await registerAsset(admin, { assetNumber: "PAT-1", ...base(), responsibleEmail: "ninguem@escola.test" }, findPerson)).code).toBe("NO_ACCOUNT");
    const off = world().addTeam("Antiga", [], false);
    expect(failureOf(await registerAsset(admin, { assetNumber: "PAT-1", ...base(), teamId: off.id }, findPerson)).message).toBe("Equipe não encontrada.");
    expect(world().assets).toHaveLength(0);
  });

  it("grava a pessoa e a equipe e mostra na ficha", async () => {
    const team = world().addTeam("Suporte", [CAIO]);
    const assetId = await register("PAT-1", { responsibleEmail: "Bia@escola.test", teamId: team.id });
    const row = world().asset(assetId);
    expect([row.responsibleEmail, row.responsibleName, row.teamId]).toEqual([BIA.email, "Bia", team.id]);
    expect(row.responsibleSince).toBeInstanceOf(Date);
    const detail = unwrap(await getAsset(admin, assetId));
    expect([detail.responsibleName, detail.teamName]).toEqual(["Bia", "Suporte"]);
  });

  it("a troca de responsável fica no histórico e reinicia a data", async () => {
    const team = world().addTeam("Suporte", [CAIO]);
    const assetId = await register("PAT-1", { responsibleEmail: BIA.email });
    const since = world().asset(assetId).responsibleSince;
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), responsibleEmail: CAIO.email, teamId: team.id } }, findPerson, next()));
    const lines = unwrap(await getAsset(admin, assetId)).events[0].lines.join(" | ");
    expect(lines).toContain("Responsável");
    expect(lines).toContain("Bia");
    expect(lines).toContain("Caio");
    expect(lines).toContain("Equipe responsável");
    expect(lines).toContain("Suporte");
    expect(world().asset(assetId).responsibleSince?.getTime()).toBeGreaterThan(since?.getTime() ?? 0);
  });

  it("corrigir outro campo não mexe no responsável nem na data", async () => {
    const assetId = await register("PAT-1", { responsibleEmail: BIA.email });
    const since = world().asset(assetId).responsibleSince;
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), brand: "Lenovo", responsibleEmail: BIA.email } }, findPerson, next()));
    expect(world().asset(assetId).responsibleEmail).toBe(BIA.email);
    expect(world().asset(assetId).responsibleSince).toEqual(since);
  });
});

describe("Meus equipamentos", () => {
  it("cada pessoa vê só o que é dela ou de uma equipe dela, sem valores", async () => {
    const team = world().addTeam("Suporte", [CAIO]);
    await register("PAT-1", { responsibleEmail: BIA.email, purchasePriceCents: 450000 });
    await register("PAT-2", { teamId: team.id });
    await register("PAT-3");

    const bia = unwrap(await listMyAssets(BIA));
    expect(bia.map((asset) => [asset.assetNumber, asset.viaTeamName, asset.sectorName])).toEqual([["PAT-1", null, "Tecnologia"]]);
    expect(JSON.stringify(bia)).not.toContain("450000");
    expect(Object.keys(bia[0])).not.toContain("purchasePriceCents");

    const caio = unwrap(await listMyAssets(CAIO));
    expect(caio.map((asset) => [asset.assetNumber, asset.viaTeamName])).toEqual([["PAT-2", "Suporte"]]);
    expect(unwrap(await listMyAssets(ANA))).toEqual([]);
  });

  it("o termo é aceito pelo responsável e deixa de valer quando o responsável muda", async () => {
    const assetId = await register("PAT-1", { responsibleEmail: BIA.email });
    expect(unwrap(await listMyAssets(BIA))[0].term).toMatchObject({ acceptedAt: null });
    expect(unwrap(await listMyAssets(BIA))[0].term?.text).toContain("PAT-1");

    expect(failureOf(await acceptTerm(CAIO, { assetId })).code).toBe("NOT_FOUND");
    unwrap(await acceptTerm(BIA, { assetId }, next()));
    unwrap(await acceptTerm(BIA, { assetId }, next()));
    expect(world().acceptances).toHaveLength(1);
    expect(world().acceptances[0].termText).toContain("Dell Latitude");
    expect(unwrap(await listMyAssets(BIA))[0].term?.acceptedAt).not.toBeNull();
    expect(unwrap(await getAsset(admin, assetId)).acceptedAt).not.toBeNull();

    // Sai e volta: o aceite antigo não vale para a nova responsabilidade (mas continua registrado).
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), responsibleEmail: CAIO.email } }, findPerson, next()));
    unwrap(await editAsset(admin, { assetId, fields: { assetNumber: "PAT-1", ...base(), responsibleEmail: BIA.email } }, findPerson, next()));
    expect(unwrap(await listMyAssets(BIA))[0].term?.acceptedAt).toBeNull();
    expect(world().acceptances).toHaveLength(1);
  });

  it("setor sem o recurso não pede termo", async () => {
    const plain = world().addSector("Editora", TECH_FEATURES, "editora");
    const editor = world().access(plain, "admin", [], ANA);
    const printers = world().addCategory("Impressora", { sector: plain });
    const assetId = unwrap(await registerAsset(editor, { assetNumber: "ED-1", categoryId: printers.id, brand: "HP", model: "M404", locationId: room.id, responsibleEmail: BIA.email }, findPerson)).assetId;
    expect(unwrap(await listMyAssets(BIA))[0].term).toBeNull();
    expect(failureOf(await acceptTerm(BIA, { assetId })).code).toBe("FEATURE_OFF");
  });
});

describe("importação por planilha", () => {
  const HEAD = ["Patrimônio", "Categoria", "Marca", "Modelo", "Local", "Responsável (e-mail)", "Valor pago", "Memória"];

  it("a prévia confere tudo e não grava nada", async () => {
    await register("PAT-1");
    const preview = unwrap(
      await previewImport(
        admin,
        {
          table: [HEAD, ["PAT-10", "Notebook", "Dell", "Latitude", "Oficina da TI", BIA.email, "4.500,00", "8 GB"], ["PAT-1", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "8 GB"], ["PAT-11", "Projetor", "Epson", "X49", "Sala 99", "", "", ""]],
        },
        findPerson,
      ),
    );
    expect([preview.total, preview.valid]).toEqual([3, 1]);
    expect(preview.rows[0]).toMatchObject({ line: 2, assetNumber: "PAT-10", errors: [], locationLabel: "Oficina da TI" });
    expect(preview.rows[1].errors).toEqual(["O patrimônio PAT-1 já está cadastrado."]);
    expect(preview.rows[2].errors.join(" ")).toContain('Categoria "Projetor" não existe neste setor.');
    expect(preview.rows[2].errors.join(" ")).toContain('Local "Sala 99" não existe.');
    expect(world().assets).toHaveLength(1);
  });

  it("a confirmação grava só as linhas certas, com o registro de cadastro de cada uma", async () => {
    const result = unwrap(
      await confirmImport(admin, { table: [HEAD, ["PAT-10", "Notebook", "Dell", "Latitude", "Oficina da TI", BIA.email, "4.500,00", "16 GB"], ["PAT-11", "Notebook", "Dell", "", "Oficina da TI", "", "", "8 GB"], ["PAT-12", "Notebook", "HP", "ProBook", "Oficina da TI", "", "", "8 GB"]] }, findPerson),
    );
    expect(result).toEqual({ imported: 2, skipped: 1 });
    expect(world().assets.map((asset) => asset.assetNumber)).toEqual(["PAT-10", "PAT-12"]);
    const first = world().assets[0];
    expect([first.sectorId, first.locationId, first.status, first.responsibleEmail, first.purchasePriceCents, first.customValues]).toEqual([admin.sector.id, room.id, "in_use", BIA.email, 450000, { memoria: "16 GB" }]);
    expect(world().eventsOf(first.id).map((event) => [event.type, event.actorName])).toEqual([["registered", "Ana"]]);
    expect(unwrap(await listMyAssets(BIA)).map((asset) => asset.assetNumber)).toEqual(["PAT-10"]);
  });

  it("sem nenhuma linha certa, nada entra", async () => {
    expect(failureOf(await confirmImport(admin, { table: [HEAD, ["", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "8 GB"]] }, findPerson)).code).toBe("VALIDATION");
    expect(world().assets).toHaveLength(0);
  });

  it("quem não vê valores importa sem o valor pago", async () => {
    unwrap(await confirmImport(agentNoCosts, { table: [HEAD, ["PAT-10", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "4.500,00", "8 GB"]] }, findPerson));
    expect(world().assets[0].purchasePriceCents).toBeNull();
  });

  it("recusa planilha vazia e planilha grande demais", async () => {
    expect(failureOf(await previewImport(admin, { table: [HEAD] }, findPerson)).code).toBe("VALIDATION");
    const many = Array.from({ length: 501 }, (_, index) => [`PAT-${index}`, "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "8 GB"]);
    expect(failureOf(await previewImport(admin, { table: [HEAD, ...many] }, findPerson)).message).toContain("até 500");
  });
});
