// Etiquetas: 6 caracteres de um alfabeto sem os pares que se confundem na hora de digitar
// (0/O, 1/I/L, 2/Z, 5/S, 8/B). O QR da etiqueta leva só o endereço `<portal>/q/<código>`. Puro.

export const LABEL_ALPHABET = "ACDEFGHJKMNPQRTUVWXY3479";
export const LABEL_LENGTH = 6;
export const MAX_LABELS_PER_BATCH = 60;

/** Tira traço, espaços e o que mais vier; maiúsculas. */
export function normalizeLabelCode(value: unknown): string {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Código que este sistema poderia ter gerado (não diz se existe). */
export function isLabelCode(code: string): boolean {
  return code.length === LABEL_LENGTH && [...code].every((char) => LABEL_ALPHABET.includes(char));
}

/** "EVCDP3" → "EVC-DP3". */
export function formatLabelCode(code: string | null | undefined): string {
  if (!code) return "";
  return code.length === LABEL_LENGTH ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

/** `randomIndex(n)` devolve um inteiro em [0, n). O sorteio vem de fora para o teste ser determinístico. */
export function drawLabelCode(randomIndex: (exclusiveMax: number) => number): string {
  let code = "";
  for (let position = 0; position < LABEL_LENGTH; position += 1) code += LABEL_ALPHABET[randomIndex(LABEL_ALPHABET.length)];
  return code;
}

/** `count` códigos diferentes entre si e de `taken`. */
export function drawLabelCodes(count: number, taken: ReadonlySet<string>, randomIndex: (exclusiveMax: number) => number): string[] {
  const used = new Set(taken);
  const codes: string[] = [];
  while (codes.length < count) {
    const code = drawLabelCode(randomIndex);
    if (used.has(code)) continue;
    used.add(code);
    codes.push(code);
  }
  return codes;
}

export const QR_PATH = "/q";

// Etiqueta patrimonial antiga: um código numérico (às vezes com letras) que já estava colado nos bens, sem QR. Fica
// guardado no equipamento, único na instituição, e entra na busca e em "Ler etiqueta". Guardado como o código de
// etiqueta: maiúsculas, só letras e números (o "12.345" digitado vira "12345").
export const LEGACY_TAG_MAX = 20;

export function normalizeLegacyTag(value: unknown): string {
  return normalizeLabelCode(value).slice(0, LEGACY_TAG_MAX);
}

export function labelPath(code: string): string {
  return `${QR_PATH}/${code}`;
}

/**
 * Uma etiqueta só pode ser ligada se existe, é do setor (do lote que a gerou) e ainda está livre. Devolve a mensagem
 * do problema, ou null.
 */
export function labelProblem(label: { targetType: string | null; sectorId: string } | null, code: string, sectorId: string): string | null {
  if (!label) return `A etiqueta ${formatLabelCode(code)} não existe.`;
  if (label.sectorId !== sectorId) return `A etiqueta ${formatLabelCode(code)} é de outro setor.`;
  if (label.targetType) return `A etiqueta ${formatLabelCode(code)} já está em uso.`;
  return null;
}
