// Leitura de campos vindos do navegador. Puro.

/** Uma linha: espaços repetidos viram um, sem espaços nas pontas, cortada em `max`. */
export function cleanText(value: unknown, max = 200): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Texto com quebras de linha, sem espaços nas pontas, cortado em `max`. */
export function cleanLongText(value: unknown, max = 2000): string {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

/** null = vazio; NaN = inválido; número = inteiro dentro da faixa. */
export function parseInteger(value: unknown, min = 0, max = 1_000_000): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : Number.NaN;
}

/** null = vazio; undefined = inválido; senão o dia AAAA-MM-DD. */
export function parseIsoDay(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(`${text}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text ? undefined : text;
}

/** Dia digitado em AAAA-MM-DD ou DD/MM/AAAA (planilhas). Mesmo retorno de `parseIsoDay`. */
export function parseDayLoose(value: unknown): string | null | undefined {
  const text = String(value ?? "").trim();
  const brazilian = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return parseIsoDay(brazilian ? `${brazilian[3]}-${brazilian[2].padStart(2, "0")}-${brazilian[1].padStart(2, "0")}` : text);
}

/** Para comparar e buscar: sem acento, minúsculas, sem espaços nas pontas. */
export function normalizeForSearch(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
