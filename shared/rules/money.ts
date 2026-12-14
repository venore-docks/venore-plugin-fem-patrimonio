// Dinheiro em centavos inteiros. Puro.

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "R$ 1.234,56"; "—" quando não há valor. */
export function formatCents(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "—" : BRL.format(cents / 100);
}

/** "1234,56" para preencher um campo de formulário. */
export function centsToInput(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * Lê "1.234,56", "1234,5", "1234.56" ou "1234". null = vazio; NaN = inválido ou fora da faixa.
 * Com vírgula, o ponto é separador de milhar. Sem vírgula, um ponto seguido de 1 ou 2 dígitos é decimal.
 */
export function parseCents(value: unknown, max = 1_000_000_000): number | null {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s|R\$/g, "");
  if (text === "") return null;
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return Number.NaN;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) && cents <= max ? cents : Number.NaN;
}
