import { LABEL_ALPHABET, LABEL_LENGTH, LABEL_PREFIX_LENGTH, QR_PATH, isLabelCode, normalizeLabelCode } from "./labels";

// O que a câmera leu num QR, transformado no código da etiqueta. Puro (servidor, navegador e testes).
//
// O QR de uma etiqueta leva `<portal>/q/<código>`; aceita-se também o código puro (com ou sem traço). Do endereço lido
// só se aproveita o código: a tela navega para o caminho interno `/q/<código>`, nunca para a URL que veio no QR.

export type QrReading = { kind: "label"; code: string } | { kind: "invalid"; message: string };

const NOT_OURS = "Este QR não é de uma etiqueta do Patrimônio.";

/** O código que veio no texto lido: o último trecho de um endereço `/q/<código>`, ou o texto inteiro. */
function rawCodeFrom(text: string): string | null {
  const trimmed = text.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    let path: string;
    try {
      path = new URL(trimmed).pathname;
    } catch {
      return null;
    }
    const match = path.match(new RegExp(`${QR_PATH}/([^/]+)/?$`, "i"));
    return match ? decodeURIComponent(match[1]) : null;
  }
  // Caminho sem o endereço do portal: "/q/CNUNJV".
  const pathMatch = trimmed.match(new RegExp(`^${QR_PATH}/([^/?#]+)/?$`, "i"));
  if (pathMatch) return pathMatch[1];
  return trimmed;
}

export function readQrPayload(text: unknown): QrReading {
  const raw = rawCodeFrom(String(text ?? ""));
  if (raw === null) return { kind: "invalid", message: NOT_OURS };
  // Só letras, números, traço e espaço podem estar num código de etiqueta.
  if (!/^[a-z0-9\s-]+$/i.test(raw)) return { kind: "invalid", message: NOT_OURS };
  const code = normalizeLabelCode(raw);
  if (code.length !== LABEL_LENGTH) return { kind: "invalid", message: NOT_OURS };
  if (!isLabelCode(code)) {
    // O prefixo aceita qualquer letra; a sequência, só o alfabeto sem os pares que se confundem.
    const wrong = [...new Set([...code].filter((char, index) => (index < LABEL_PREFIX_LENGTH ? !/[A-Z]/.test(char) && !LABEL_ALPHABET.includes(char) : !LABEL_ALPHABET.includes(char))))].join(", ");
    return { kind: "invalid", message: `O código lido tem caracteres que as etiquetas não usam (${wrong}).` };
  }
  return { kind: "label", code };
}
