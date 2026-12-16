import { cn } from "@venore/plugin-sdk/ui";
import type { BadgeSettings, BadgeTone } from "../../shared/rules/badges";
import { formatAssetNumber } from "../../shared/rules/asset-number";
import { formatLabelCode } from "../../shared/rules/labels";

// Selos dos códigos de um equipamento: a etiqueta (o que o atendimento usa) e o número de patrimônio. A cor de cada um
// vem de /admin/patrimonio; aqui o tom vira tokens do tema. Sem estado nem leitura de banco: serve a telas de servidor
// e de cliente.

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: "border bg-muted text-foreground",
  primary: "border border-primary/30 bg-primary/10 text-primary",
  secondary: "border bg-secondary text-secondary-foreground",
  success: "border border-success-border bg-success-soft text-success",
  warning: "border border-warning-border bg-warning-soft text-warning",
  destructive: "border border-destructive/30 bg-destructive/10 text-destructive",
};

export function toneClass(tone: BadgeTone): string {
  return TONE_CLASS[tone];
}

/** "sm" nas listas (metade do tamanho da ficha); "md" na ficha e na prévia do admin. */
export type BadgeSize = "sm" | "md";

const SIZE_CLASS: Record<BadgeSize, string> = {
  sm: "rounded px-1 py-px text-[0.625rem] leading-none",
  md: "rounded-md px-2 py-0.5 text-xs",
};

function Badge({ tone, kind, size, children }: { tone: BadgeTone; kind: string; size: BadgeSize; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 font-mono font-medium whitespace-nowrap", SIZE_CLASS[size], TONE_CLASS[tone])}>
      <span className="sr-only">{kind} </span>
      {children}
    </span>
  );
}

export function LabelBadge({ code, settings, size = "md" }: { code: string | null | undefined; settings: BadgeSettings; size?: BadgeSize }) {
  if (!code) return null;
  return (
    <Badge tone={settings.labelTone} kind="Etiqueta" size={size}>
      {formatLabelCode(code)}
    </Badge>
  );
}

export function AssetNumberBadge({ value, settings, size = "md" }: { value: string | null | undefined; settings: BadgeSettings; size?: BadgeSize }) {
  if (!value) return null;
  return (
    <Badge tone={settings.assetNumberTone} kind="Patrimônio" size={size}>
      {formatAssetNumber(value)}
    </Badge>
  );
}

/** Os dois selos lado a lado, a etiqueta primeiro. Sem etiqueta, só o patrimônio. */
export function AssetCodes({ labelCode, assetNumber, settings, size = "md" }: { labelCode: string | null | undefined; assetNumber: string; settings: BadgeSettings; size?: BadgeSize }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center", size === "sm" ? "gap-1" : "gap-1.5")}>
      <LabelBadge code={labelCode} settings={settings} size={size} />
      <AssetNumberBadge value={assetNumber} settings={settings} size={size} />
    </span>
  );
}
