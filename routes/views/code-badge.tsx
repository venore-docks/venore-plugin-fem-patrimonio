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

function Badge({ tone, kind, children }: { tone: BadgeTone; kind: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-medium whitespace-nowrap", TONE_CLASS[tone])}>
      <span className="sr-only">{kind} </span>
      {children}
    </span>
  );
}

export function LabelBadge({ code, settings }: { code: string | null | undefined; settings: BadgeSettings }) {
  if (!code) return null;
  return (
    <Badge tone={settings.labelTone} kind="Etiqueta">
      {formatLabelCode(code)}
    </Badge>
  );
}

export function AssetNumberBadge({ value, settings }: { value: string | null | undefined; settings: BadgeSettings }) {
  if (!value) return null;
  return (
    <Badge tone={settings.assetNumberTone} kind="Patrimônio">
      {formatAssetNumber(value)}
    </Badge>
  );
}

/** Os dois selos lado a lado, a etiqueta primeiro. Sem etiqueta, só o patrimônio. */
export function AssetCodes({ labelCode, assetNumber, settings }: { labelCode: string | null | undefined; assetNumber: string; settings: BadgeSettings }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <LabelBadge code={labelCode} settings={settings} />
      <AssetNumberBadge value={assetNumber} settings={settings} />
    </span>
  );
}
