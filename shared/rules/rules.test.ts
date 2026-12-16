import { describe, expect, it } from "vitest";
import { daysBetween, formatDay, formatWhen, todayIso } from "../dates";
import { capabilitiesFor, grantsFor, normalizeFeatures, normalizeGrants, sectorSlug } from "../features";
import { assetWarnings, deleteConfirmationMatches, needsAttention, parseAssetFields, parseInitialStatus, planStatusChange, reversalCapability } from "./assets";
import { assetCosts, describeEvent } from "./events";
import { formatAssetNumber, normalizeAssetNumber } from "./asset-number";
import { DEFAULT_BADGE_SETTINGS, parseBadgeSettings } from "./badges";
import { LABEL_SEQUENCE_MAX, formatLabelCode, isLabelCode, isLabelPrefix, labelPath, labelProblem, nextSequenceCodes, normalizeLabelCode, normalizeLabelPrefix, sequenceCode, sequenceIndex } from "./labels";
import { centsToInput, formatCents, parseCents } from "./money";
import { cleanLongText, cleanText, normalizeForSearch, parseInteger, parseIsoDay, plural } from "./text";

// Espaço do "R$ 1,00" é um espaço não separável; os testes comparam com espaço comum.
const plainSpaces = (text: string) => text.replace(/\s/g, " ");

describe("etiquetas", () => {
  it("normaliza o que a pessoa digita e reconhece só o alfabeto das etiquetas", () => {
    expect(normalizeLabelCode(" evc-dp3 ")).toBe("EVCDP3");
    expect(normalizeLabelCode(null)).toBe("");
    expect(isLabelCode("EVCDP3")).toBe(true);
    expect(isLabelCode("EVCDP")).toBe(false);
    // O, I, L, Z, S, B e os números 0, 1, 2, 5, 8 não entram: confundem na digitação.
    for (const confusing of ["0VCDP3", "EVCDP0", "EVCDP1", "EVCDPS", "EVCDPB", "EVCDP8"]) expect(isLabelCode(confusing)).toBe(false);
    // O prefixo (as 3 primeiras) é escolhido pelo administrador: qualquer letra vale.
    for (const prefixed of ["IMPAAA", "SLAAAC", "NTB347"]) expect(isLabelCode(prefixed)).toBe(true);
  });

  it("formata, monta o endereço do QR e explica por que uma etiqueta não pode ser usada", () => {
    expect(formatLabelCode("EVCDP3")).toBe("EVC DP3");
    expect(formatLabelCode(null)).toBe("");
    expect(labelPath("EVCDP3")).toBe("/q/EVCDP3");
    expect(labelProblem(null, "EVCDP3", "s1")).toBe("A etiqueta EVC DP3 não existe.");
    expect(labelProblem({ targetType: null, sectorId: "s2" }, "EVCDP3", "s1")).toBe("A etiqueta EVC DP3 é de outro setor.");
    expect(labelProblem({ targetType: "asset", sectorId: "s1" }, "EVCDP3", "s1")).toBe("A etiqueta EVC DP3 já está em uso.");
    expect(labelProblem({ targetType: null, sectorId: "s1" }, "EVCDP3", "s1")).toBeNull();
  });

  it("número de patrimônio: guarda os dígitos e mostra 000 000", () => {
    expect(normalizeAssetNumber(" 004 512 ")).toBe("004512");
    expect(normalizeAssetNumber("004.512")).toBe("004512");
    expect(normalizeAssetNumber("004-512")).toBe("004512");
    expect(normalizeAssetNumber("pat-0702")).toBe("PAT-0702");
    expect(formatAssetNumber("004512")).toBe("004 512");
    expect(formatAssetNumber("PAT-0702")).toBe("PAT-0702");
    expect(formatAssetNumber(null)).toBe("");
  });

  it("cores dos selos: só tons da lista", () => {
    expect(parseBadgeSettings({ labelTone: "warning", assetNumberTone: "neutral" })).toEqual({ labelTone: "warning", assetNumberTone: "neutral" });
    expect(parseBadgeSettings({ labelTone: "#ff0000", assetNumberTone: "neutral" })).toBeNull();
    expect(parseBadgeSettings({})).toBeNull();
    expect(DEFAULT_BADGE_SETTINGS.labelTone).toBe("primary");
  });

  it("prefixo da etiqueta: 3 letras, sem acento", () => {
    expect(normalizeLabelPrefix(" prj ")).toBe("PRJ");
    expect(normalizeLabelPrefix("çã1-x")).toBe("CAX");
    expect(isLabelPrefix("PRJ")).toBe(true);
    for (const wrong of ["", "PR", "PRJT", "PR1"]) expect(isLabelPrefix(wrong)).toBe(false);
  });

  it("código em sequência: conta no alfabeto das etiquetas e continua do maior que existe", () => {
    expect(sequenceCode("PRJ", 0)).toBe("PRJAAA");
    expect(sequenceCode("PRJ", 1)).toBe("PRJAAC");
    expect(sequenceCode("PRJ", 24)).toBe("PRJACA");
    expect(sequenceCode("PRJ", LABEL_SEQUENCE_MAX - 1)).toBe("PRJ999");
    expect(sequenceIndex("PRJACA", "PRJ")).toBe(24);
    expect(sequenceIndex("IMPACA", "PRJ")).toBeNull();

    expect(nextSequenceCodes("PRJ", [], 3)).toEqual(["PRJAAA", "PRJAAC", "PRJAAD"]);
    // Continua depois do maior, mesmo com buraco no meio; código de outro prefixo não conta.
    expect(nextSequenceCodes("PRJ", ["PRJAAA", "PRJAAD", "IMPAAY"], 2)).toEqual(["PRJAAE", "PRJAAF"]);
    expect(nextSequenceCodes("PRJ", ["PRJ997"], 1)).toEqual(["PRJ999"]);
    expect(nextSequenceCodes("PRJ", ["PRJ997"], 2)).toBeNull();
  });

  it("etiqueta de lote com categoria só se liga a equipamento dessa categoria", () => {
    const label = { targetType: null, sectorId: "s1", categoryId: "c1", categoryName: "Projetor" };
    expect(labelProblem(label, "PRJAAA", "s1", "c1")).toBeNull();
    expect(labelProblem(label, "PRJAAA", "s1", "c2")).toBe("A etiqueta PRJ AAA é da categoria Projetor: escolha essa categoria ou use outra etiqueta.");
    // Lote de antes (sem categoria) serve a qualquer categoria do setor.
    expect(labelProblem({ targetType: null, sectorId: "s1", categoryId: null }, "EVCDP3", "s1", "c2")).toBeNull();
  });
});

describe("dinheiro e campos", () => {
  it("lê valores digitados do jeito brasileiro, em centavos", () => {
    expect(parseCents("1.234,56")).toBe(123_456);
    expect(parseCents("R$ 1234,5")).toBe(123_450);
    expect(parseCents("1234.56")).toBe(123_456);
    expect(parseCents("89")).toBe(8_900);
    expect(parseCents("")).toBeNull();
    expect(parseCents(null)).toBeNull();
    for (const invalid of ["abc", "-5", "12,345,6", "1,234", "99999999999"]) expect(parseCents(invalid)).toBeNaN();
  });

  it("mostra valores", () => {
    expect(plainSpaces(formatCents(123_456))).toBe("R$ 1.234,56");
    expect(formatCents(null)).toBe("—");
    expect(centsToInput(123_450)).toBe("1234,50");
    expect(centsToInput(null)).toBe("");
  });

  it("limpa textos, inteiros e datas", () => {
    expect(cleanText("  Sala   101 \n")).toBe("Sala 101");
    expect(cleanText("abcdef", 3)).toBe("abc");
    expect(cleanLongText("  linha 1\nlinha 2  ")).toBe("linha 1\nlinha 2");
    expect(parseInteger("")).toBeNull();
    expect(parseInteger("12")).toBe(12);
    expect(parseInteger("1.5")).toBeNaN();
    expect(parseInteger("-1")).toBeNaN();
    expect(parseIsoDay("")).toBeNull();
    expect(parseIsoDay("2026-12-14")).toBe("2026-12-14");
    expect(parseIsoDay("2026-02-30")).toBeUndefined();
    expect(parseIsoDay("14/12/2026")).toBeUndefined();
    expect(normalizeForSearch("  Laboratório de FÍSICA ")).toBe("laboratorio de fisica");
    expect(plural(1, "registro", "registros")).toBe("1 registro");
    expect(plural(3, "registro", "registros")).toBe("3 registros");
  });

  it("datas no fuso de São Paulo", () => {
    // 01:30 UTC do dia 15 ainda é dia 14 em São Paulo.
    const now = new Date("2026-12-15T01:30:00Z");
    expect(todayIso(now)).toBe("2026-12-14");
    expect(formatDay("2026-12-03")).toBe("03/12/2026");
    expect(formatDay(null)).toBe("—");
    expect(daysBetween("2026-12-14", "2027-01-13")).toBe(30);
    expect(formatWhen("2026-12-14T17:32:00Z", now)).toBe("hoje, 14:32");
    expect(formatWhen("2026-12-13T12:10:00Z", now)).toBe("ontem, 09:10");
    expect(formatWhen("2026-12-03T17:32:00Z", now)).toBe("03/12/2026, 14:32");
  });
});

describe("equipamento", () => {
  const base = { status: "in_use" as const, lampHours: null, lampLifeHours: null, warrantyUntil: null, loanedTo: null, loanDueOn: null };

  it("avisa lâmpada perto do fim e garantia vencendo; baixado não avisa", () => {
    expect(assetWarnings({ ...base, lampHours: 3150, lampLifeHours: 3500 }, "2026-12-14")).toEqual(["Lâmpada em 90% da vida útil (3150 de 3500 h)"]);
    expect(assetWarnings({ ...base, lampHours: 3100, lampLifeHours: 3500 }, "2026-12-14")).toEqual([]);
    expect(assetWarnings({ ...base, warrantyUntil: "2027-01-13" }, "2026-12-14")).toEqual(["Garantia vence em 30 dias"]);
    expect(assetWarnings({ ...base, warrantyUntil: "2026-12-15" }, "2026-12-14")).toEqual(["Garantia vence em 1 dia"]);
    expect(assetWarnings({ ...base, warrantyUntil: "2026-12-14" }, "2026-12-14")).toEqual(["Garantia vence hoje"]);
    expect(assetWarnings({ ...base, warrantyUntil: "2027-01-14" }, "2026-12-14")).toEqual([]);
    expect(assetWarnings({ ...base, warrantyUntil: "2026-12-13" }, "2026-12-14")).toEqual([]);
    expect(assetWarnings({ ...base, status: "retired", lampHours: 3500, lampLifeHours: 3500 }, "2026-12-14")).toEqual([]);
  });

  it("pede atenção o que está parado, em conserto ou com aviso", () => {
    expect(needsAttention(base, "2026-12-14")).toBe(false);
    expect(needsAttention({ ...base, status: "maintenance" }, "2026-12-14")).toBe(true);
    expect(needsAttention({ ...base, status: "out_of_use" }, "2026-12-14")).toBe(true);
    expect(needsAttention({ ...base, lampHours: 3499, lampLifeHours: 3500 }, "2026-12-14")).toBe(true);
    expect(needsAttention({ ...base, status: "retired" }, "2026-12-14")).toBe(false);
  });

  it("valida os campos do cadastro", () => {
    const context = { category: { id: "cat-1", tracksLampHours: true }, canSeeCosts: true, currentPriceCents: null };
    const valid = { assetNumber: " pat-0702 ", brand: "Epson", model: "X49" };
    const messageOf = (input: Record<string, unknown>, ctx: Parameters<typeof parseAssetFields>[1] = context) => {
      const result = parseAssetFields(input, ctx);
      return result.success ? null : result.error.message;
    };

    expect(parseAssetFields({ ...valid, purchasePriceCents: 350_000, lampHours: "10", lampLifeHours: "3500", acquiredOn: "2025-03-01" }, context)).toMatchObject({
      success: true,
      data: { assetNumber: "PAT-0702", categoryId: "cat-1", purchasePriceCents: 350_000, lampHours: 10, lampLifeHours: 3500, acquiredOn: "2025-03-01", warrantyUntil: null, serial: "" },
    });
    expect(messageOf({ ...valid, assetNumber: " " })).toBe("Informe o número de patrimônio.");
    expect(messageOf(valid, { ...context, category: null })).toBe("Escolha a categoria.");
    expect(messageOf({ ...valid, model: "" })).toBe("Informe marca e modelo.");
    expect(messageOf({ ...valid, acquiredOn: "01/03/2025" })).toBe("Data de aquisição inválida.");
    expect(messageOf({ ...valid, warrantyUntil: "2026-13-01" })).toBe("Data de garantia inválida.");
    expect(messageOf({ ...valid, purchasePriceCents: Number.NaN })).toBe("Valor pago inválido.");
    expect(messageOf({ ...valid, lampLifeHours: "0" })).toBe("Horas de lâmpada inválidas.");
  });

  it("situação inicial e mudança de situação", () => {
    expect(parseInitialStatus(undefined)).toBe("in_use");
    expect(parseInitialStatus("maintenance")).toBe("maintenance");
    expect(parseInitialStatus("retired")).toBeNull();
    expect(parseInitialStatus("quebrado")).toBeNull();

    const asset = {
      id: "a",
      assetNumber: "PAT-1",
      labelCode: null,
      categoryId: "c",
      brand: "",
      model: "",
      serial: "",
      locationId: "l",
      custodianName: "",
      acquiredOn: null,
      purchasePriceCents: null,
      warrantyUntil: null,
      status: "in_use" as const,
      lampHours: null,
      lampLifeHours: null,
      loanedTo: null,
      loanDueOn: null,
      notes: "",
    };
    expect(planStatusChange(asset, "in_use", "")).toMatchObject({ success: false, error: { message: 'O equipamento já está "Em uso".' } });
    expect(planStatusChange(asset, "quebrado", "")).toMatchObject({ success: false, error: { message: "Escolha a situação." } });
    expect(planStatusChange(asset, "out_of_use", "")).toMatchObject({ success: true, data: { patch: { status: "out_of_use" } } });
  });

  it("cada tipo de registro tem a liberação que o desfaz", () => {
    expect(reversalCapability({ type: "intervention", reversedByEventId: null })).toBe("intervene");
    expect(reversalCapability({ type: "moved", reversedByEventId: null })).toBe("move");
    expect(reversalCapability({ type: "status_changed", reversedByEventId: null })).toBe("move");
    expect(reversalCapability({ type: "lent", reversedByEventId: null })).toBe("lend");
    expect(reversalCapability({ type: "returned", reversedByEventId: null })).toBe("lend");
    for (const type of ["registered", "edited", "reversal"] as const) expect(reversalCapability({ type, reversedByEventId: null })).toBeNull();
    expect(reversalCapability({ type: "intervention", reversedByEventId: "e2" })).toBeNull();
  });

  it("empréstimo atrasado ou para hoje vira aviso", () => {
    const lent = { status: "in_use" as const, lampHours: null, lampLifeHours: null, warrantyUntil: null, loanedTo: "Ana", loanDueOn: "2026-12-14" };
    expect(assetWarnings(lent, "2026-12-13")).toEqual([]);
    expect(assetWarnings(lent, "2026-12-14")).toEqual(["Devolução combinada para hoje (Ana)"]);
    expect(assetWarnings(lent, "2026-12-15")).toEqual(["Devolução atrasada há 1 dia (Ana)"]);
    expect(assetWarnings({ ...lent, loanDueOn: null }, "2027-01-01")).toEqual([]);
  });
});

describe("recursos do setor e liberações", () => {
  it("lê só os recursos que existem e liga o que cada um exige", () => {
    expect(normalizeFeatures(["stock", "nada", 3, "stock"])).toEqual(["stock"]);
    expect(normalizeFeatures("stock")).toEqual([]);
    // Manutenção, empréstimo, lâmpada e etiqueta dependem de equipamentos: sem a base, saem.
    expect(normalizeFeatures(["loans", "labels", "stock"])).toEqual(["stock"]);
    expect(normalizeFeatures(["labels", "assets", "loans"])).toEqual(["assets", "loans", "labels"]);
    expect(normalizeGrants(["costs", "register", "x"])).toEqual(["register", "costs"]);
  });

  it("as liberações oferecidas dependem dos recursos do setor", () => {
    expect(grantsFor(["stock", "costs"])).toEqual(["register", "stock", "costs"]);
    expect(grantsFor(["assets"])).toEqual(["register", "move"]);
    expect(grantsFor(["assets", "maintenance", "loans", "labels"])).toEqual(["register", "intervene", "move", "lend", "labels"]);
  });

  it("administrador pode tudo que o setor tem; agente, o que foi liberado", () => {
    expect(capabilitiesFor(["stock"], "admin", [])).toMatchObject({ viewStock: true, registerStock: true, moveStock: true, viewAssets: false, viewCosts: false, manageSector: true });
    expect(capabilitiesFor(["assets", "maintenance", "costs"], "agent", ["intervene"])).toMatchObject({ viewAssets: true, intervene: true, registerAssets: false, move: false, viewCosts: false, manageSector: false });
    // Liberação de um recurso que o setor não tem não vale nada.
    expect(capabilitiesFor(["assets"], "agent", ["intervene", "lend", "costs", "labels"])).toMatchObject({ intervene: false, lend: false, viewCosts: false, generateLabels: false });
  });

  it("o endereço do setor sai do nome, sem acento nem símbolo", () => {
    expect(sectorSlug("Tecnologia da Informação")).toBe("tecnologia-da-informacao");
    expect(sectorSlug("  Editora & Gráfica (FEM) ")).toBe("editora-grafica-fem");
    expect(sectorSlug("!!!")).toBe("");
  });
});

describe("histórico na tela", () => {
  const now = new Date("2026-12-15T01:30:00Z");

  it("descreve cada tipo de registro", () => {
    expect(describeEvent({ kind: "registered", labelCode: "EVCDP3", locationName: "Sala 101", status: "in_use" }, null, { canSeeCosts: false }, now)).toEqual({
      title: "Cadastrado",
      lines: ["Sala 101 · Em uso · etiqueta EVC DP3"],
    });
    expect(describeEvent({ kind: "moved", fromLocationId: "a", fromLocationName: "Sala 101", toLocationId: "b", toLocationName: "Oficina", reason: "" }, null, { canSeeCosts: false }, now)).toEqual({
      title: "Mudou de local",
      lines: ["Sala 101 → Oficina"],
    });
    expect(describeEvent({ kind: "status_changed", from: "in_use", to: "retired", reason: "Sem conserto" }, null, { canSeeCosts: false }, now)).toEqual({
      title: "Situação: Em uso → Baixado",
      lines: ["Sem conserto"],
    });
    expect(describeEvent({ kind: "reversal", reversedType: "moved", reversedTitle: "Mudou de local", reversedAt: "2026-12-14T17:32:00Z", reason: "" }, null, { canSeeCosts: false }, now)).toEqual({
      title: "Estorno",
      lines: ["Desfez: Mudou de local, de hoje, 14:32"],
    });
  });

  it("valores só aparecem para quem pode vê-los", () => {
    const intervention = {
      kind: "intervention" as const,
      interventionType: "corrective" as const,
      description: "Fonte trocada",
      statusBefore: "maintenance" as const,
      statusAfter: "in_use" as const,
      lampHoursBefore: null,
      lampHoursAfter: null,
    };
    expect(describeEvent(intervention, 45_000, { canSeeCosts: false }, now)).toEqual({ title: "Intervenção: Corretiva", lines: ["Fonte trocada", "Situação: Em manutenção → Em uso"] });
    expect(describeEvent(intervention, 45_000, { canSeeCosts: true }, now).lines.map(plainSpaces)).toContain("Mão de obra: R$ 450,00");

    const edited = {
      kind: "edited" as const,
      changes: [
        { field: "purchasePriceCents", from: 100_000, to: 120_000 },
        { field: "warrantyUntil", from: null, to: "2027-03-01" },
      ],
    };
    expect(describeEvent(edited, null, { canSeeCosts: false }, now).lines).toEqual(["Valor pago: alterado", "Garantia até: — → 01/03/2027"]);
    expect(plainSpaces(describeEvent(edited, null, { canSeeCosts: true }, now).lines[0])).toBe("Valor pago: R$ 1.000,00 → R$ 1.200,00");
  });

  it("custo total soma a compra e a mão de obra que não foi estornada", () => {
    expect(
      assetCosts(350_000, [
        { type: "intervention", laborCents: 45_000, reversedByEventId: null },
        { type: "intervention", laborCents: 99_900, reversedByEventId: "e9" },
        { type: "intervention", laborCents: null, reversedByEventId: null },
        { type: "moved", laborCents: null, reversedByEventId: null },
      ]),
    ).toEqual({ purchaseCents: 350_000, laborCents: 45_000, totalCents: 395_000 });
    expect(assetCosts(null, [])).toEqual({ purchaseCents: null, laborCents: 0, totalCents: 0 });
  });
});

describe("confirmação para apagar", () => {
  it("vale o número de patrimônio com ou sem a pontuação; vazio nunca confirma", () => {
    expect(deleteConfirmationMatches("004512", "004 512")).toBe(true);
    expect(deleteConfirmationMatches("004512", "004.512")).toBe(true);
    expect(deleteConfirmationMatches("004512", "004513")).toBe(false);
    expect(deleteConfirmationMatches("PAT-0702", "pat-0702")).toBe(true);
    expect(deleteConfirmationMatches("", "")).toBe(false);
    expect(deleteConfirmationMatches("004512", undefined)).toBe(false);
  });
});
