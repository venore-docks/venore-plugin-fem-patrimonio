import { describe, expect, it } from "vitest";
import { qrImage } from "../label-image";
import { LABEL_TEMPLATES, MIN_QR_SYMBOL_MM, QR_QUIET_MODULES, TEXT_LINE_RATIO, findTemplate, cropMarks, labelLayout, labelPosition, labelsPerPage, paginate } from "./label-layout";
import { normalizeLegacyTag } from "./labels";
import { mergeMoveData, mergeProblem, mergeReversalData } from "./merges";
import { cleanPlaceName, locationScope, placeKey, placeLabel, similarPlaces } from "./places";
import { readQrPayload } from "./qr-payload";

// Regras puras da fase 1: nomes de locais, mescla, leitura do QR e medidas da etiqueta impressa.

describe("nomes de locais", () => {
  it("compara sem acento, maiúsculas, espaços repetidos, zeros à esquerda e abreviações", () => {
    expect(placeKey("Sala 01")).toBe("sala 1");
    expect(placeKey("  SALA   1 ")).toBe("sala 1");
    expect(placeKey("Sl. 1")).toBe("sala 1");
    expect(placeKey("sala01")).toBe("sala 1");
    expect(placeKey("Lab. de Informática 01")).toBe("laboratorio de informatica 1");
    expect(placeKey("Laboratório de Informática 1")).toBe("laboratorio de informatica 1");
    expect(placeKey("Bl. A")).toBe("bloco a");
    expect(placeKey("Depósito de TI")).toBe("deposito de ti");
    expect(placeKey("Sala 204")).not.toBe(placeKey("Sala 24"));
    expect(placeKey("Sala 100")).toBe("sala 100");
    expect(placeKey(null)).toBe("");
  });

  it("limpa o nome para mostrar e monta o rótulo sem a raiz FEM", () => {
    expect(cleanPlaceName("  Sala   204  ")).toBe("Sala 204");
    expect(placeLabel({ unitName: "Colégio Erasto Gaertner", areaName: "Bloco B", name: "Sala 204" })).toBe("Colégio Erasto Gaertner · Bloco B · Sala 204");
    expect(placeLabel({ unitName: null, areaName: "Bloco A", name: "Sala de Servidores" })).toBe("Bloco A · Sala de Servidores");
    expect(placeLabel({ name: "Secretaria" })).toBe("Secretaria");
    expect(locationScope(null, null)).toBe("/");
    expect(locationScope("u1", null)).toBe("u1/");
  });

  it("sugere os parecidos enquanto digita: mesmo nome primeiro, depois contido e erro de digitação; só ativos", () => {
    const places = [
      { id: "1", name: "Laboratório de Informática 1", label: "Bloco A · Laboratório de Informática 1", active: true },
      { id: "2", name: "Sala 204", label: "Bloco B · Sala 204", active: true },
      { id: "3", name: "Sala 205", label: "Bloco B · Sala 205", active: true },
      { id: "4", name: "Sala 204 antiga", label: "Sala 204 antiga", active: false },
      { id: "5", name: "Secretaria", label: "Administrativo · Secretaria", active: true },
    ];
    expect(similarPlaces("sl 204", places).map((place) => place.id)).toEqual(["2", "3"]);
    expect(similarPlaces("Lab. Informatica", places)).toEqual([]);
    expect(similarPlaces("Lab de Informática 01", places).map((place) => place.id)).toEqual(["1"]);
    expect(similarPlaces("Secretria", places).map((place) => place.id)).toEqual(["5"]);
    expect(similarPlaces("s", places)).toEqual([]);
    expect(similarPlaces("Sala 204", places, 1).map((place) => place.id)).toEqual(["2"]);
  });
});

describe("mescla de locais", () => {
  it("recusa o que não pode: sem local, o mesmo local ou destino desativado; a origem pode estar desativada", () => {
    expect(mergeProblem(null, { id: "b", active: true }).success).toBe(false);
    expect(mergeProblem({ id: "a", active: true }, null).success).toBe(false);
    expect(mergeProblem({ id: "a", active: true }, { id: "a", active: true }).success).toBe(false);
    const inactive = mergeProblem({ id: "a", active: true }, { id: "b", active: false });
    expect(inactive.success ? null : inactive.error.message).toContain("desativado");
    expect(mergeProblem({ id: "a", active: false }, { id: "b", active: true }).success).toBe(true);
  });

  it("cada equipamento movido ganha um registro com a mescla; o estorno conta de onde para onde", () => {
    expect(mergeMoveData({ id: "a", label: "Sala 01" }, { id: "b", label: "Sala 1" }, "m1")).toEqual({
      kind: "moved",
      fromLocationId: "a",
      fromLocationName: "Sala 01",
      toLocationId: "b",
      toLocationName: "Sala 1",
      reason: "Mescla de locais",
      mergeId: "m1",
    });
    expect(mergeReversalData({ occurredAt: "2026-12-01T12:00:00.000Z" }, "Sala 01", "Sala 1", "Mescla errada")).toMatchObject({
      kind: "reversal",
      reversedType: "moved",
      reversedTitle: "Mudou de local (mescla de locais): Sala 01 → Sala 1",
      reason: "Mescla errada",
    });
  });
});

describe("leitura do QR", () => {
  it("aceita o endereço do portal, o caminho /q/ e o código puro, com ou sem traço", () => {
    expect(readQrPayload("https://portal.erasto.test/q/CNUNJV")).toEqual({ kind: "label", code: "CNUNJV" });
    expect(readQrPayload("https://outro-endereco.test/q/cnu-njv/")).toEqual({ kind: "label", code: "CNUNJV" });
    expect(readQrPayload("/q/XKNGWP")).toEqual({ kind: "label", code: "XKNGWP" });
    expect(readQrPayload(" xkn-gwp ")).toEqual({ kind: "label", code: "XKNGWP" });
  });

  it("recusa QR que não é de etiqueta e explica letras que a etiqueta não usa", () => {
    expect(readQrPayload("https://portal.erasto.test/noticias/1")).toMatchObject({ kind: "invalid", message: "Este QR não é de uma etiqueta do Patrimônio." });
    expect(readQrPayload("WIFI:S:rede;T:WPA;P:senha;;")).toMatchObject({ kind: "invalid" });
    expect(readQrPayload("CNUNJ")).toMatchObject({ kind: "invalid" });
    expect(readQrPayload("CNU-NJ0")).toMatchObject({ kind: "invalid" });
    // O prefixo (as 3 primeiras) aceita qualquer letra; a sequência, só o alfabeto das etiquetas.
    expect(readQrPayload("SOB-ILZ")).toEqual({ kind: "invalid", message: "O código lido tem caracteres que as etiquetas não usam (I, L, Z)." });
    expect(readQrPayload("5OB-AAA")).toEqual({ kind: "invalid", message: "O código lido tem caracteres que as etiquetas não usam (5)." });
    expect(readQrPayload("imp-aac")).toEqual({ kind: "label", code: "IMPAAC" });
    expect(readQrPayload(null)).toMatchObject({ kind: "invalid" });
  });

  it("a etiqueta patrimonial antiga é normalizada como código (até 20 caracteres)", () => {
    expect(normalizeLegacyTag(" 004.512-7 ")).toBe("0045127");
    expect(normalizeLegacyTag("1".repeat(30))).toHaveLength(20);
    expect(normalizeLegacyTag(undefined)).toBe("");
  });
});

describe("etiqueta impressa", () => {
  const url = "https://colaborador.erasto.test/q/CNUNJV";

  it("o QR sai com margem branca de 4 módulos e preto puro", () => {
    const { src, modules } = qrImage(url);
    const svg = decodeURIComponent(src.replace("data:image/svg+xml;utf8,", ""));
    const side = modules + QR_QUIET_MODULES * 2;
    expect(QR_QUIET_MODULES).toBe(4);
    expect(svg).toContain(`viewBox="0 0 ${side} ${side}"`);
    expect(svg).toContain('fill="black"');
    // O primeiro módulo preto (canto do localizador) começa depois da margem.
    expect(svg).toContain(`M${QR_QUIET_MODULES} ${QR_QUIET_MODULES}h1v1h-1z`);
  });

  it("em 50 × 30 mm o QR tem pelo menos 2 cm e a logo fica ao lado, sem invadir o QR", () => {
    const { modules } = qrImage(url);
    const template = findTemplate("rolo-50x30");
    const layout = labelLayout(template, modules);
    expect(layout.qrSymbol).toBeGreaterThanOrEqual(MIN_QR_SYMBOL_MM);
    expect(layout.qrTooSmall).toBe(false);
    // padding + QR + respiro + coluna da logo = largura da etiqueta: a coluna começa depois do QR.
    expect(template.padding * 2 + layout.qrSide + 0.5 + layout.textWidth).toBeCloseTo(template.label.width, 1);
    expect(layout.textWidth).toBeGreaterThan(10);
    expect(layout.logoMaxHeight).toBeLessThan(template.label.height - template.padding * 2);
    expect(layout.codeFontSize).toBeGreaterThan(3);
  });

  it("todos os modelos cabem no papel e dividem os códigos em páginas", () => {
    for (const template of LABEL_TEMPLATES) {
      expect(template.marginLeft + template.columns * template.label.width + (template.columns - 1) * template.gapX).toBeLessThanOrEqual(template.page.width + 0.01);
      expect(template.marginTop + template.rows * template.label.height + (template.rows - 1) * template.gapY).toBeLessThanOrEqual(template.page.height + 0.01);
    }
    const a4 = findTemplate("a4-70x37");
    expect(labelsPerPage(a4)).toBe(24);
    expect(paginate(Array.from({ length: 30 }, (_, index) => index), a4).map((page) => page.length)).toEqual([24, 6]);
    expect(findTemplate("nao-existe").key).toBe("a4-70x37");
    expect(labelPosition(findTemplate("a4-70x37"), 0)).toEqual({ left: 0, top: 0.5 });
    expect(labelPosition(findTemplate("a4-70x37"), 4)).toEqual({ left: 70, top: 37.5 });
    expect(labelPosition(findTemplate("a4-50x30"), 35)).toEqual({ left: 155, top: 253.5 });
  });

  it("com as linhas de texto, a logo cede espaço e a coluna cabe na altura da etiqueta", () => {
    for (const key of ["a4-70x37", "rolo-50x30"]) {
      const template = findTemplate(key);
      const inner = template.label.height - template.padding * 2;
      const plain = labelLayout(template, 25);
      const layout = labelLayout(template, 25, 3);
      expect(layout.logoMaxHeight).toBeLessThan(plain.logoMaxHeight);
      expect(layout.logoMaxHeight).toBeGreaterThan(2);
      // logo + código + fio + 3 linhas, com um espaço entre cada bloco.
      const column = layout.logoMaxHeight + layout.codeFontSize * TEXT_LINE_RATIO + layout.ruleHeight + 3 * layout.lineFontSize * TEXT_LINE_RATIO + 5 * layout.gap;
      expect(column).toBeLessThanOrEqual(inner + 0.01);
      expect(layout.qrSide).toBe(plain.qrSide);
    }
  });

  it("marcas de corte: só no papel para cortar, na margem, fora da etiqueta e longe da beira do papel", () => {
    expect(cropMarks(findTemplate("a4-70x37"))).toEqual([]);
    expect(cropMarks(findTemplate("rolo-50x30"))).toEqual([]);
    const template = findTemplate("a4-corte-50x30");
    const marks = cropMarks(template);
    // 4 bordas de coluna × (cima + baixo) + 10 bordas de linha × (esquerda + direita).
    expect(marks).toHaveLength(4 * 2 + 10 * 2);
    expect(marks).toContainEqual({ x1: 30, y1: 6.5, x2: 30, y2: 11.5 });
    expect(marks).toContainEqual({ x1: 182, y1: 13.5, x2: 187, y2: 13.5 });
    const right = template.marginLeft + template.columns * template.label.width;
    const bottom = template.marginTop + template.rows * template.label.height;
    for (const mark of marks) {
      for (const [x, y] of [[mark.x1, mark.y1], [mark.x2, mark.y2]]) {
        const inside = x > template.marginLeft - 1 && x < right + 1 && y > template.marginTop - 1 && y < bottom + 1;
        expect(inside).toBe(false);
        expect(Math.min(x, y, template.page.width - x, template.page.height - y)).toBeGreaterThanOrEqual(4);
      }
    }
    for (const candidate of LABEL_TEMPLATES.filter((item) => item.cut)) expect(cropMarks(candidate).length).toBeGreaterThan(0);
  });

  it("avisa quando o modelo deixa o QR pequeno demais", () => {
    const tiny = { ...findTemplate("rolo-50x30"), label: { width: 30, height: 20 }, page: { width: 30, height: 20 } };
    expect(labelLayout(tiny, 25).qrTooSmall).toBe(true);
  });
});
