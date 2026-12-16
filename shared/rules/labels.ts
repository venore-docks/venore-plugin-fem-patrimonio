// Etiquetas: 6 caracteres. Os 3 primeiros são o prefixo da categoria (letras escolhidas pelo administrador do setor);
// os 3 últimos, de um alfabeto sem os pares que se confundem na hora de digitar (0/O, 1/I/L, 2/Z, 5/S, 8/B). O QR da
// etiqueta leva só o endereço `<portal>/q/<código>`. Puro.

export const LABEL_ALPHABET = "ACDEFGHJKMNPQRTUVWXY3479";
export const LABEL_LENGTH = 6;
/** 10 folhas A4 de 24 etiquetas. */
export const MAX_LABELS_PER_BATCH = 240;

/** Tira traço, espaços e o que mais vier; maiúsculas. */
export function normalizeLabelCode(value: unknown): string {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Código que este sistema poderia ter gerado (não diz se existe): prefixo de letras (ou do alfabeto, nos códigos
 * sorteados de antes) e 3 caracteres do alfabeto.
 */
export function isLabelCode(code: string): boolean {
  if (code.length !== LABEL_LENGTH) return false;
  const head = [...code.slice(0, 3)];
  const tail = [...code.slice(3)];
  return head.every((char) => /[A-Z]/.test(char) || LABEL_ALPHABET.includes(char)) && tail.every((char) => LABEL_ALPHABET.includes(char));
}

/** Como o código aparece: dois grupos de 3 com um espaço ("EVCDP3" → "EVC DP3"). Guardado sempre junto. */
export function formatLabelCode(code: string | null | undefined): string {
  if (!code) return "";
  const upper = code.toUpperCase();
  return upper.length === LABEL_LENGTH ? `${upper.slice(0, 3)} ${upper.slice(3)}` : upper;
}

// Código em sequência: o prefixo da categoria (3 letras, definidas pelo administrador do setor) e 3 caracteres do
// alfabeto, contados em ordem: PRJ AAA, PRJ AAC, PRJ AAD... (24³ = 13.824 por prefixo). O lote sai em ordem e a folha
// impressa cobre uma faixa seguida. Os códigos sorteados de antes (6 caracteres do alfabeto) continuam valendo.

export const LABEL_PREFIX_LENGTH = 3;
const SEQUENCE_LENGTH = LABEL_LENGTH - LABEL_PREFIX_LENGTH;
export const LABEL_SEQUENCE_MAX = LABEL_ALPHABET.length ** SEQUENCE_LENGTH;

/** O prefixo digitado: só letras, maiúsculas, sem acento. Vazio = sem prefixo. */
export function normalizeLabelPrefix(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export function isLabelPrefix(prefix: string): boolean {
  return /^[A-Z]{3}$/.test(prefix);
}

/** O código de número `index` (0, 1, 2...) do prefixo. */
export function sequenceCode(prefix: string, index: number): string {
  let rest = "";
  let value = index;
  for (let position = 0; position < SEQUENCE_LENGTH; position += 1) {
    rest = LABEL_ALPHABET[value % LABEL_ALPHABET.length] + rest;
    value = Math.floor(value / LABEL_ALPHABET.length);
  }
  return prefix + rest;
}

/** O número do código na sequência do prefixo, ou null se o código não é desse prefixo. */
export function sequenceIndex(code: string, prefix: string): number | null {
  if (code.length !== LABEL_LENGTH || !code.startsWith(prefix)) return null;
  let index = 0;
  for (const char of code.slice(LABEL_PREFIX_LENGTH)) {
    const digit = LABEL_ALPHABET.indexOf(char);
    if (digit < 0) return null;
    index = index * LABEL_ALPHABET.length + digit;
  }
  return index;
}

/** Os próximos `count` códigos do prefixo, depois do maior que já existe. Null se a sequência acabou. */
export function nextSequenceCodes(prefix: string, existing: readonly string[], count: number): string[] | null {
  const highest = existing.reduce((max, code) => Math.max(max, sequenceIndex(code, prefix) ?? -1), -1);
  if (highest + count >= LABEL_SEQUENCE_MAX) return null;
  return Array.from({ length: count }, (_, offset) => sequenceCode(prefix, highest + 1 + offset));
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

export type LinkableLabel = { targetType: string | null; sectorId: string; categoryId?: string | null; categoryName?: string | null };

/**
 * Uma etiqueta só pode ser ligada se existe, é do setor (do lote que a gerou), da categoria do equipamento (lote com
 * categoria) e ainda está livre. Devolve a mensagem do problema, ou null.
 */
export function labelProblem(label: LinkableLabel | null, code: string, sectorId: string, categoryId?: string): string | null {
  if (!label) return `A etiqueta ${formatLabelCode(code)} não existe.`;
  if (label.sectorId !== sectorId) return `A etiqueta ${formatLabelCode(code)} é de outro setor.`;
  if (label.targetType) return `A etiqueta ${formatLabelCode(code)} já está em uso.`;
  if (label.categoryId && categoryId && label.categoryId !== categoryId) return `A etiqueta ${formatLabelCode(code)} é da categoria ${label.categoryName ?? "de outro tipo"}: escolha essa categoria ou use outra etiqueta.`;
  return null;
}
