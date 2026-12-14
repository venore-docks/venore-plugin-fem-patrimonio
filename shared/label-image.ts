import "server-only";
import * as QRCode from "qrcode";
import { formatLabelCode } from "./rules/labels";

// A etiqueta como UMA imagem: o QR e o código legível embaixo. Preto no branco de propósito, dentro da imagem: é o que
// o leitor de QR e a impressora esperam, em qualquer tema (claro ou escuro) do portal. O QR leva só o endereço
// `<portal>/q/<código>`; nenhum dado do item vai na etiqueta.

const QUIET_ZONE = 2;

export function labelSvg(url: string, code: string): string {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (qr.modules.get(row, column)) path += `M${column + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }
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
