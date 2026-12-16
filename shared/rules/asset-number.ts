// Número de patrimônio. O da instituição tem 6 dígitos ("000 000"); guardado só com os dígitos, mostrado com o espaço
// no meio. Um número que não é só dígitos (de antes, "PAT-1001") fica como foi digitado, em maiúsculas. Puro.

/** O que se digita vira o que se guarda: "123 456", "123.456" e "123-456" viram "123456". */
export function normalizeAssetNumber(value: unknown): string {
  const text = String(value ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const compact = text.replace(/[\s.\-/]/g, "");
  return /^\d+$/.test(compact) ? compact : text;
}

/** "123456" → "123 456". Outros formatos aparecem como estão. */
export function formatAssetNumber(value: string | null | undefined): string {
  if (!value) return "";
  return /^\d{6}$/.test(value) ? `${value.slice(0, 3)} ${value.slice(3)}` : value;
}
