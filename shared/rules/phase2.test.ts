import { describe, expect, it } from "vitest";
import type { CustomFieldDef } from "../../contracts/types";
import { customChanges, customFieldKey, customFieldValues, parseCustomFieldDefs, parseCustomValues } from "./custom-fields";
import { headerKey, importTemplateCsv, parseCsv, parseSheetDay, planImport, tableToRows, type ImportContext } from "./import";
import { acceptanceValid } from "./responsibility";

// Regras puras da fase 2: campos a mais por categoria, planilha de importação e validade do aceite do termo.

const ok = <T>(result: { success: true; data: T } | { success: false; error: { message: string } }): T => {
  if (!result.success) throw new Error(`Esperava sucesso, veio: ${result.error.message}`);
  return result.data;
};
const messageOf = (result: { success: boolean; error?: { message: string } }) => (result.success ? "" : (result.error?.message ?? ""));

const RAM: CustomFieldDef = { key: "memoria", label: "Memória", type: "choice", required: true, options: ["8 GB", "16 GB"] };
const CPU: CustomFieldDef = { key: "processador", label: "Processador", type: "text", required: false, options: [] };
const BOUGHT: CustomFieldDef = { key: "revisao", label: "Última revisão", type: "date", required: false, options: [] };
const SIZE: CustomFieldDef = { key: "tela", label: "Tela (pol.)", type: "number", required: false, options: [] };

describe("campos a mais da categoria", () => {
  it("faz a chave a partir do nome", () => {
    expect(customFieldKey("Memória RAM (GB)")).toBe("memoria_ram_gb");
    expect(customFieldKey("  ")).toBe("");
  });

  it("um campo que já existia mantém a chave quando muda de nome", () => {
    const defs = ok(parseCustomFieldDefs([{ key: "memoria", label: "Memória RAM", type: "choice", required: true, options: "8 GB\n16 GB\n16 GB" }], [RAM]));
    expect(defs).toEqual([{ key: "memoria", label: "Memória RAM", type: "choice", required: true, options: ["8 GB", "16 GB"] }]);
  });

  it("um campo novo não reaproveita a chave de outro", () => {
    const defs = ok(parseCustomFieldDefs([{ label: "Memória", type: "text" }], [RAM]));
    expect(defs[0].key).toBe("memoria_2");
  });

  it("recusa nome repetido, tipo inválido e lista com menos de duas opções", () => {
    expect(messageOf(parseCustomFieldDefs([{ label: "Cor", type: "text" }, { label: "cor", type: "text" }], []))).toContain("duas vezes");
    expect(messageOf(parseCustomFieldDefs([{ label: "Cor", type: "foto" }], []))).toContain("tipo");
    expect(messageOf(parseCustomFieldDefs([{ label: "Cor", type: "choice", options: ["Preto"] }], []))).toContain("duas opções");
    expect(messageOf(parseCustomFieldDefs([{ label: "", type: "text" }], []))).toContain("nome");
  });

  it("valida cada tipo e normaliza o valor", () => {
    const values = ok(parseCustomValues([RAM, CPU, BOUGHT, SIZE], { memoria: "16 gb", processador: " i5 ", revisao: "05/03/2026", tela: "15,6" }));
    expect(values).toEqual({ memoria: "16 GB", processador: "i5", revisao: "2026-03-05", tela: "15.6" });
  });

  it("exige o obrigatório e recusa valor fora do tipo", () => {
    expect(messageOf(parseCustomValues([RAM], {}))).toBe('Preencha "Memória".');
    expect(messageOf(parseCustomValues([RAM], { memoria: "32 GB" }))).toContain("uma das opções");
    expect(messageOf(parseCustomValues([SIZE], { tela: "grande" }))).toContain("número");
    expect(messageOf(parseCustomValues([BOUGHT], { revisao: "31/02/2026" }))).toContain("data");
  });

  it("guarda o valor de um campo que saiu da categoria, mas não o mostra na ficha", () => {
    const values = ok(parseCustomValues([CPU], { processador: "i7" }, { processador: "i5", antigo: "x" }));
    expect(values).toEqual({ antigo: "x", processador: "i7" });
    expect(customFieldValues([CPU], values)).toEqual([{ key: "processador", label: "Processador", value: "i7" }]);
  });

  it("registra o que mudou com o rótulo do campo", () => {
    expect(customChanges([CPU, RAM], { processador: "i5", memoria: "8 GB" }, { processador: "i7", memoria: "8 GB" })).toEqual([{ field: "custom.processador", from: "i5", to: "i7", label: "Processador" }]);
    expect(customChanges([CPU], {}, { processador: "i5" })).toEqual([{ field: "custom.processador", from: null, to: "i5", label: "Processador" }]);
  });
});

describe("planilha de importação", () => {
  it("lê CSV com ponto e vírgula, aspas, quebra de linha dentro da célula e BOM", () => {
    const table = parseCsv('\uFEFFPatrimônio;Marca;Observações\r\nPAT-1;"Dell; Inc.";"linha 1\nlinha 2"\r\n;;\r\nPAT-2;HP;"disse ""ok"""\r\n');
    expect(table).toEqual([
      ["Patrimônio", "Marca", "Observações"],
      ["PAT-1", "Dell; Inc.", "linha 1\nlinha 2"],
      ["PAT-2", "HP", 'disse "ok"'],
    ]);
  });

  it("lê CSV com vírgula", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("compara cabeçalhos sem acento, caixa nem pontuação", () => {
    expect(headerKey(" Responsável (e-mail) ")).toBe("responsavel e mail");
    expect(headerKey("Nº de Série")).toBe("n de serie");
  });

  it("aceita data brasileira, ISO e número de série do Excel", () => {
    expect(parseSheetDay("05/03/2026")).toBe("2026-03-05");
    expect(parseSheetDay("2026-03-05")).toBe("2026-03-05");
    expect(parseSheetDay("46086")).toBe("2026-03-05");
    expect(parseSheetDay("")).toBeNull();
    expect(parseSheetDay("março")).toBeUndefined();
  });

  const context: ImportContext = {
    categories: [{ id: "c1", name: "Notebook", tracksLampHours: false, customFields: [RAM, CPU] }],
    locations: [
      { id: "l1", name: "Sala 12", label: "Sede · Bloco A · Sala 12" },
      { id: "l2", name: "Sala 12", label: "Sede · Bloco B · Sala 12" },
      { id: "l3", name: "Oficina da TI", label: "Oficina da TI" },
    ],
    teams: [{ id: "t1", name: "Suporte de TI" }],
    takenNumbers: new Set(["PAT-0001"]),
    takenLegacyTags: new Set(["998877"]),
    people: new Map([["ana@escola.test", { email: "ana@escola.test", name: "Ana" }]]),
    canSeeCosts: true,
  };
  const HEAD = ["Patrimônio", "Categoria", "Marca", "Modelo", "Local", "Situação", "Etiqueta antiga", "Responsável (e-mail)", "Equipe", "Data de aquisição", "Valor pago", "Memória", "Processador", "Cor"];
  const plan = (...lines: string[][]) => {
    const { rows, headers } = tableToRows([HEAD, ...lines]);
    return planImport(headers, rows, context);
  };

  it("planeja uma linha completa, com campos a mais, responsável e equipe", () => {
    const result = plan(["pat-0100", "notebook", "Dell", "Latitude", "Sede - Bloco A - Sala 12", "Em manutenção", "5544", "Ana@Escola.test", "suporte de ti", "05/03/2026", "4.500,00", "16 GB", "i5", "preto"]);
    expect(result.valid).toBe(1);
    expect(result.unknownHeaders).toEqual(["Cor"]);
    expect(result.missingHeaders).toEqual([]);
    expect(result.rows[0].asset).toMatchObject({
      locationId: "l1",
      status: "maintenance",
      fields: { assetNumber: "PAT-0100", categoryId: "c1", legacyTag: "5544", responsibleEmail: "ana@escola.test", responsibleName: "Ana", teamId: "t1", acquiredOn: "2026-03-05", purchasePriceCents: 450000, customValues: { memoria: "16 GB", processador: "i5" } },
    });
  });

  it("aponta todos os erros da linha, com o número dela no arquivo", () => {
    const result = plan(["PAT-0001", "Projetor", "", "X", "Sala 12", "Sumido", "998877", "ze@escola.test", "Redes", "ontem", "caro", "", "", ""]);
    expect(result.valid).toBe(0);
    expect(result.rows[0].line).toBe(2);
    const errors = result.rows[0].errors.join(" | ");
    expect(errors).toContain('Categoria "Projetor" não existe');
    expect(errors).toContain('mais de um local "Sala 12"');
    expect(errors).toContain('Situação "Sumido" inválida');
    expect(errors).toContain("Não há conta no portal com o e-mail ze@escola.test");
    expect(errors).toContain('Equipe "Redes" não existe');
    expect(errors).toContain("Data de aquisição");
    expect(errors).toContain("Valor pago");
    expect(errors).toContain("Informe marca e modelo");
    expect(errors).toContain("O patrimônio PAT-0001 já está cadastrado");
  });

  it("exige o campo obrigatório da categoria e recusa repetição dentro da planilha", () => {
    const result = plan(
      ["PAT-0200", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "", "", "", "", "", "i5", ""],
      ["PAT-0201", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "", "", "", "", "8 GB", "", ""],
      ["pat-0201", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "", "", "", "", "8 GB", "", ""],
    );
    expect(result.valid).toBe(1);
    expect(result.rows[0].errors).toEqual(['Preencha "Memória".']);
    expect(result.rows[1].asset?.status).toBe("in_use");
    expect(result.rows[2].errors).toEqual(["O patrimônio PAT-0201 aparece mais de uma vez na planilha."]);
  });

  it("avisa quando falta coluna obrigatória", () => {
    const { rows, headers } = tableToRows([
      ["Patrimônio", "Marca"],
      ["PAT-1", "Dell"],
    ]);
    expect(planImport(headers, rows, context).missingHeaders).toEqual(["Categoria", "Modelo", "Local"]);
  });

  it("quem não vê valores não os importa", () => {
    const { rows, headers } = tableToRows([HEAD, ["PAT-0300", "Notebook", "Dell", "Latitude", "Oficina da TI", "", "", "", "", "", "4.500,00", "8 GB", "", ""]]);
    const result = planImport(headers, rows, { ...context, canSeeCosts: false });
    expect(result.rows[0].asset?.fields.purchasePriceCents).toBeNull();
  });

  it("o modelo traz as colunas fixas e os campos a mais, sem repetir", () => {
    const template = importTemplateCsv(["Memória", "Processador", "Memória"]);
    expect(template.startsWith("\uFEFFPatrimônio;Categoria;Marca;Modelo;Local;")).toBe(true);
    expect(template.trimEnd().endsWith("Observações;Memória;Processador")).toBe(true);
  });
});

describe("aceite do termo", () => {
  it("vale só se for depois da última troca de responsável", () => {
    const since = new Date("2026-03-10T12:00:00Z");
    expect(acceptanceValid(new Date("2026-03-11T12:00:00Z"), since)).toBe(true);
    expect(acceptanceValid(new Date("2026-03-09T12:00:00Z"), since)).toBe(false);
    expect(acceptanceValid(undefined, since)).toBe(false);
    expect(acceptanceValid(new Date("2026-03-09T12:00:00Z"), null)).toBe(true);
  });
});
