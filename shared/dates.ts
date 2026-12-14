// Datas no fuso de São Paulo. Puro: servidor e navegador.

const TIME_ZONE = "America/Sao_Paulo";

const DAY_PARTS = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const TIME_PARTS = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: false });

/** Hoje em São Paulo, como AAAA-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return DAY_PARTS.format(now);
}

/** AAAA-MM-DD → "03/12/2026"; "—" sem data. */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** Dias corridos de `from` até `to` (negativo se `to` vem antes). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Momento (ISO com hora) → "hoje, 14:32", "ontem, 09:10" ou "03/12/2026, 14:32". */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const day = DAY_PARTS.format(date);
  const time = TIME_PARTS.format(date);
  const diff = daysBetween(day, todayIso(now));
  if (diff === 0) return `hoje, ${time}`;
  if (diff === 1) return `ontem, ${time}`;
  return `${formatDay(day)}, ${time}`;
}
