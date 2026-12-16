import "server-only";
import * as QRCode from "qrcode";
import { QR_QUIET_MODULES } from "./rules/label-layout";
import { formatLabelCode } from "./rules/labels";

// A etiqueta como UMA imagem: o QR e o código legível embaixo. Preto no branco de propósito, dentro da imagem: é o que
// o leitor de QR e a impressora esperam, em qualquer tema (claro ou escuro) do portal. O QR leva só o endereço
// `<portal>/q/<código>`; nenhum dado do item vai na etiqueta. A margem branca em volta do QR tem 4 módulos (a norma).

const QUIET_ZONE = QR_QUIET_MODULES;

/** Os quadrados pretos do QR, já deslocados pela margem branca, e o tamanho do QR em módulos. */
function qrPath(url: string): { path: string; modules: number } {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (qr.modules.get(row, column)) path += `M${column + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }
  return { path, modules: size };
}

/** Só o QR (com a margem branca), para a folha de impressão montar a etiqueta em milímetros. */
export function qrImage(url: string): { src: string; modules: number } {
  const { path, modules } = qrPath(url);
  const side = modules + QUIET_ZONE * 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}">` +
    `<rect width="${side}" height="${side}" fill="white"/>` +
    `<path d="${path}" fill="black" shape-rendering="crispEdges"/>` +
    `</svg>`;
  return { src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, modules };
}

export function labelSvg(url: string, code: string): string {
  const { path, modules: size } = qrPath(url);
  const side = size + QUIET_ZONE * 2;
  const textBand = Math.round(side * 0.2);
  const fontSize = (textBand * 0.7).toFixed(1);
  const baseline = (side + textBand * 0.6).toFixed(1);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side + textBand}">` +
    `<rect width="${side}" height="${side + textBand}" fill="white"/>` +
    `<path d="${path}" fill="black" shape-rendering="crispEdges"/>` +
    `<text x="${side / 2}" y="${baseline}" text-anchor="middle" font-family="ui-monospace, Consolas, Menlo, monospace" font-weight="700" font-size="${fontSize}" fill="black">${formatLabelCode(code)}</text>` +
    `</svg>`
  );
}

export function labelImageSrc(origin: string, path: string, code: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(labelSvg(`${origin}${path}`, code))}`;
}
