// Selos dos códigos (etiqueta e número de patrimônio) nas listas e na ficha. A cor de cada um é configurada em
// /admin/patrimonio; aqui só ficam as opções (nomes de tom, que a tela traduz em tokens do tema) e a leitura. Puro.

export const BADGE_TONES = ["neutral", "primary", "secondary", "success", "warning", "destructive"] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

export const BADGE_TONE_LABEL: Record<BadgeTone, string> = {
  neutral: "Neutro",
  primary: "Cor principal",
  secondary: "Secundária",
  success: "Verde",
  warning: "Amarelo",
  destructive: "Vermelho",
};

export type BadgeSettings = { labelTone: BadgeTone; assetNumberTone: BadgeTone };

// A etiqueta é o que o atendimento usa: destaque por padrão. O patrimônio fica neutro.
export const DEFAULT_BADGE_SETTINGS: BadgeSettings = { labelTone: "primary", assetNumberTone: "neutral" };

export function isBadgeTone(value: unknown): value is BadgeTone {
  return typeof value === "string" && (BADGE_TONES as readonly string[]).includes(value);
}

export function parseBadgeSettings(input: { labelTone?: unknown; assetNumberTone?: unknown }): BadgeSettings | null {
  if (!isBadgeTone(input.labelTone) || !isBadgeTone(input.assetNumberTone)) return null;
  return { labelTone: input.labelTone, assetNumberTone: input.assetNumberTone };
}
