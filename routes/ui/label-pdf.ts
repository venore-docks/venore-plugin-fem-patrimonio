import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { TEXT_LINE_RATIO, cropMarks, labelLayout, labelPosition, paginate, type LabelTemplate } from "../../shared/rules/label-layout";

// O PDF da folha de etiquetas, montado no navegador com as mesmas medidas da prévia (shared/rules/label-layout.ts):
// página do tamanho do papel do modelo (A4 nas folhas), etiquetas nas posições dele. Texto e fio em vetor, preto puro;
// o QR e a logo entram como imagem (o QR com pixels inteiros por módulo, sem borrar). Imprimindo em tamanho real
// (100%), cada etiqueta cai no lugar da folha.

export type PdfLine = { text: string; bold?: boolean; mono?: boolean };
export type PdfLabel = {
  code: string;
  display: string;
  qrSrc: string;
  lines: PdfLine[];
};

const PT_PER_MM = 72 / 25.4;
const pt = (mm: number) => mm * PT_PER_MM;
const BLACK = rgb(0, 0, 0);
/** Espessura das marcas de corte (fio fino de gráfica). */
const CROP_MARK_PT = 0.25;
/** Pixels por milímetro das imagens desenhadas (logo): ~600 dpi. */
const IMAGE_PX_PER_MM = 24;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Imagem não carregou."));
    image.src = src;
  });
}

async function canvasPng(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Navegador sem canvas.");
  draw(context);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Não deu para gerar a imagem.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** O QR (SVG com a margem branca) em PNG, com um número inteiro de pixels por módulo: as bordas saem nítidas. */
async function qrPng(src: string, modules: number): Promise<Uint8Array> {
  const image = await loadImage(src);
  const side = (modules + 8) * 16;
  return canvasPng(side, side, (context) => {
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, side, side);
  });
}

/** A logo em PNG, já em cinza ou preto, na proporção dela. Nula se não carregar (outro domínio sem permissão etc.). */
async function logoPng(url: string, black: boolean): Promise<{ bytes: Uint8Array; ratio: number } | null> {
  try {
    const image = await loadImage(url);
    const ratio = image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : 3;
    const height = 20 * IMAGE_PX_PER_MM;
    const bytes = await canvasPng(height * ratio, height, (context) => {
      context.filter = black ? "grayscale(1) brightness(0)" : "grayscale(1)";
      context.drawImage(image, 0, 0, height * ratio, height);
    });
    return { bytes, ratio };
  } catch {
    return null;
  }
}

/** As fontes padrão do PDF só têm os caracteres do Latin-1: o resto vira "?" (acentos do português passam). */
function printable(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet());
  return Array.from(text, (char) => (known.has(char.codePointAt(0) ?? 0) ? char : "?")).join("");
}

/** Texto alinhado à esquerda, com o topo em `top` (mm); se não couber na largura, a fonte diminui. */
function drawText(page: PDFPage, font: PDFFont, text: string, left: number, top: number, width: number, fontMm: number) {
  const safe = printable(font, text);
  let size = pt(fontMm);
  const measured = font.widthOfTextAtSize(safe, size);
  if (measured > pt(width)) size *= pt(width) / measured;
  page.drawText(safe, {
    x: pt(left),
    y: page.getHeight() - pt(top + fontMm),
    size,
    font,
    color: BLACK,
  });
}

export async function buildLabelPdf(input: {
  labels: PdfLabel[];
  template: LabelTemplate;
  modules: number;
  extraLines: PdfLine[];
  skip: number;
  logoUrl: string | null;
  blackLogo: boolean;
}): Promise<Uint8Array> {
  const { template, modules } = input;
  const pdf = await PDFDocument.create();
  pdf.setTitle("Etiquetas do Patrimônio");
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    mono: await pdf.embedFont(StandardFonts.Courier),
    monoBold: await pdf.embedFont(StandardFonts.CourierBold),
  };
  const fontOf = (line: PdfLine) => (line.mono ? (line.bold ? fonts.monoBold : fonts.mono) : line.bold ? fonts.bold : fonts.regular);

  const logoData = input.logoUrl ? await logoPng(input.logoUrl, input.blackLogo) : null;
  const logo: { image: PDFImage; ratio: number } | null = logoData ? { image: await pdf.embedPng(logoData.bytes), ratio: logoData.ratio } : null;

  const mostLines = Math.max(0, ...input.labels.map((label) => label.lines.length)) + input.extraLines.length;
  const layout = labelLayout(template, modules, mostLines);
  const marks = cropMarks(template);
  const pages = paginate<PdfLabel | null>([...Array.from({ length: input.skip }, () => null), ...input.labels], template);

  for (const items of pages) {
    const page = pdf.addPage([pt(template.page.width), pt(template.page.height)]);
    // Marcas de corte na margem, em toda folha do papel para cortar (a grade inteira, mesmo com posições vazias).
    for (const mark of marks) {
      page.drawLine({ start: { x: pt(mark.x1), y: page.getHeight() - pt(mark.y1) }, end: { x: pt(mark.x2), y: page.getHeight() - pt(mark.y2) }, thickness: CROP_MARK_PT, color: BLACK });
    }
    for (const [index, label] of items.entries()) {
      if (!label) continue;
      const { left, top } = labelPosition(template, index);
      const pad = template.padding;
      const inner = template.label.height - pad * 2;
      const lines = [...label.lines, ...input.extraLines];

      // QR à esquerda, no meio da altura.
      const qr = await pdf.embedPng(await qrPng(label.qrSrc, modules));
      const qrTop = top + pad + (inner - layout.qrSide) / 2;
      page.drawImage(qr, {
        x: pt(left + pad),
        y: page.getHeight() - pt(qrTop + layout.qrSide),
        width: pt(layout.qrSide),
        height: pt(layout.qrSide),
      });

      // Coluna à direita: logo, código, fio e linhas, centrados na altura.
      const column = left + pad + layout.qrSide + 0.5;
      const logoSize = logo && layout.logoMaxHeight >= 2 ? fit(logo.ratio, layout.textWidth, layout.logoMaxHeight) : null;
      const blocks = [logoSize?.height ?? null, layout.codeFontSize * TEXT_LINE_RATIO, lines.length > 0 ? layout.ruleHeight : null, ...lines.map(() => layout.lineFontSize * TEXT_LINE_RATIO)].filter(
        (value): value is number => value !== null,
      );
      const total = blocks.reduce((sum, value) => sum + value, 0) + layout.gap * (blocks.length - 1);
      let cursor = top + pad + Math.max(0, (inner - total) / 2);

      if (logo && logoSize) {
        page.drawImage(logo.image, {
          x: pt(column),
          y: page.getHeight() - pt(cursor + logoSize.height),
          width: pt(logoSize.width),
          height: pt(logoSize.height),
        });
        cursor += logoSize.height + layout.gap;
      }
      drawText(page, fonts.monoBold, label.display, column, cursor, layout.textWidth, layout.codeFontSize);
      cursor += layout.codeFontSize * TEXT_LINE_RATIO + layout.gap;
      if (lines.length > 0) {
        page.drawRectangle({
          x: pt(column),
          y: page.getHeight() - pt(cursor + layout.ruleHeight),
          width: pt(layout.textWidth),
          height: pt(layout.ruleHeight),
          color: BLACK,
        });
        cursor += layout.ruleHeight + layout.gap;
      }
      for (const line of lines) {
        drawText(page, fontOf(line), line.text, column, cursor, layout.textWidth, layout.lineFontSize);
        cursor += layout.lineFontSize * TEXT_LINE_RATIO + layout.gap;
      }
    }
  }
  return pdf.save();
}

function fit(ratio: number, maxWidth: number, maxHeight: number): { width: number; height: number } {
  const width = Math.min(maxWidth, maxHeight * ratio);
  return { width, height: width / ratio };
}
