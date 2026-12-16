// Medidas da etiqueta impressa, em milímetros. Puro (a folha de impressão e os testes usam).
//
// Cada etiqueta tem o QR à esquerda (com a zona de silêncio de 4 módulos em volta, exigida pelos leitores) e, à
// direita, alinhados à esquerda: a logo da marca do portal, o código legível, um fio e as linhas de texto (setor,
// número de patrimônio...). A logo nunca fica sobre o QR. A folha usa `@page` e unidades físicas: imprimindo "sem
// ajustar à página", o papel sai na medida.

/** Módulos de margem branca em volta do QR (a norma pede 4). */
export const QR_QUIET_MODULES = 4;
/** Lado mínimo do desenho do QR (sem a margem branca) para a câmera do celular ler sem esforço. */
export const MIN_QR_SYMBOL_MM = 20;

export type LabelTemplate = {
  key: string;
  name: string;
  description: string;
  page: { width: number; height: number };
  label: { width: number; height: number };
  columns: number;
  rows: number;
  /** Margens da folha até a primeira etiqueta e espaço entre etiquetas. */
  marginTop: number;
  marginLeft: number;
  gapX: number;
  gapY: number;
  /** Respiro dentro da etiqueta. */
  padding: number;
};

export const LABEL_TEMPLATES: readonly LabelTemplate[] = [
  {
    key: "rolo-50x30",
    name: "Rolo 50 × 30 mm",
    description: "Impressora térmica de etiquetas: uma etiqueta por página.",
    page: { width: 50, height: 30 },
    label: { width: 50, height: 30 },
    columns: 1,
    rows: 1,
    marginTop: 0,
    marginLeft: 0,
    gapX: 0,
    gapY: 0,
    padding: 1.5,
  },
  {
    key: "rolo-60x40",
    name: "Rolo 60 × 40 mm",
    description: "Impressora térmica de etiquetas: uma etiqueta por página.",
    page: { width: 60, height: 40 },
    label: { width: 60, height: 40 },
    columns: 1,
    rows: 1,
    marginTop: 0,
    marginLeft: 0,
    gapX: 0,
    gapY: 0,
    padding: 2,
  },
  {
    key: "a4-70x37",
    name: "Folha A4, 24 etiquetas (70 × 37 mm)",
    description: "3 colunas e 8 linhas, sem espaço entre as etiquetas.",
    page: { width: 210, height: 297 },
    label: { width: 70, height: 37 },
    columns: 3,
    rows: 8,
    marginTop: 0.5,
    marginLeft: 0,
    gapX: 0,
    gapY: 0,
    padding: 3,
  },
  {
    key: "a4-50x30",
    name: "Folha A4, 36 etiquetas (50 × 30 mm)",
    description: "4 colunas e 9 linhas, com margem de 5 mm nas laterais.",
    page: { width: 210, height: 297 },
    label: { width: 50, height: 30 },
    columns: 4,
    rows: 9,
    marginTop: 13.5,
    marginLeft: 5,
    gapX: 0,
    gapY: 0,
    padding: 1.5,
  },
];

// Quem não escolheu modelo imprime em folha A4 comum (a impressora de rolo é a exceção).
export const DEFAULT_TEMPLATE_KEY = "a4-70x37";

export function findTemplate(key: unknown): LabelTemplate {
  return LABEL_TEMPLATES.find((template) => template.key === key) ?? LABEL_TEMPLATES.find((template) => template.key === DEFAULT_TEMPLATE_KEY)!;
}

export type LabelLayout = {
  /** Lado da imagem do QR, já com a margem branca de 4 módulos. */
  qrSide: number;
  /** Lado do desenho do QR, sem a margem branca. */
  qrSymbol: number;
  /** Coluna à direita do QR (logo, código e linhas). */
  textWidth: number;
  logoMaxHeight: number;
  codeFontSize: number;
  lineFontSize: number;
  /** Espaço entre os blocos da coluna e espessura do fio sob o código. */
  gap: number;
  ruleHeight: number;
  /** O QR ficou menor que o mínimo recomendado. */
  qrTooSmall: boolean;
};

/** Altura da imagem de uma linha de texto, para a fonte dada (a folha desenha o texto em SVG). */
export const TEXT_LINE_RATIO = 1.25;

/**
 * Distribui a etiqueta: QR do maior tamanho que cabe (até 60% da largura) e o resto para a logo, o código e as
 * `lineCount` linhas de texto. A logo fica com o que sobra da altura (as linhas nunca são cortadas por ela).
 */
export function labelLayout(template: LabelTemplate, qrModules: number, lineCount = 0): LabelLayout {
  const { width, height } = template.label;
  const pad = template.padding;
  // A margem branca do QR já afasta o texto: entre a imagem e a coluna basta um respiro pequeno.
  const gap = 0.5;
  const qrSide = round(Math.min(height - pad * 2, width * 0.6));
  const qrSymbol = round((qrSide * qrModules) / (qrModules + QR_QUIET_MODULES * 2));
  const textWidth = round(width - pad * 2 - qrSide - gap);
  const inner = height - pad * 2;
  // Código de 7 caracteres (com o traço) em fonte monoespaçada: cada caractere ocupa ~0,62 do tamanho da fonte.
  const codeFontSize = round(Math.min(textWidth / (7 * 0.62), inner * 0.2, 5.5));
  const lineFontSize = round(Math.max(1.6, codeFontSize * 0.42));
  const blockGap = 0.8;
  const ruleHeight = 0.2;
  const lines = Math.max(0, lineCount);
  // Código + fio + linhas, com um espaço entre cada bloco e mais um até a logo.
  const used = codeFontSize * TEXT_LINE_RATIO + (lines > 0 ? ruleHeight + blockGap + lines * (lineFontSize * TEXT_LINE_RATIO + blockGap) : 0) + blockGap;
  return {
    qrSide,
    qrSymbol,
    textWidth,
    logoMaxHeight: round(Math.max(0, Math.min(inner * (lines > 0 ? 0.22 : 0.45), inner - used))),
    codeFontSize,
    lineFontSize,
    gap: blockGap,
    ruleHeight,
    qrTooSmall: qrSymbol < MIN_QR_SYMBOL_MM,
  };
}

/** Quantas etiquetas cabem numa página. */
export function labelsPerPage(template: LabelTemplate): number {
  return template.columns * template.rows;
}

/** Canto superior esquerdo da etiqueta de posição `index` (0 = primeira da página), em mm a partir do canto da folha. */
export function labelPosition(template: LabelTemplate, index: number): { left: number; top: number } {
  const column = index % template.columns;
  const row = Math.floor(index / template.columns);
  return { left: round(template.marginLeft + column * (template.label.width + template.gapX)), top: round(template.marginTop + row * (template.label.height + template.gapY)) };
}

/** Os códigos divididos em páginas do modelo. */
export function paginate<T>(items: readonly T[], template: LabelTemplate): T[][] {
  const size = labelsPerPage(template);
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) pages.push(items.slice(index, index + size));
  return pages;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
