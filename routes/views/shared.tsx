import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { cn } from "@venore/plugin-sdk/ui";
import { STATUS_LABEL, type AssetStatus, type AssetSummary, type Capabilities } from "../../contracts/types";
import { ASSETS, HOME, LABELS, READ, assetHref } from "../../shared/links";

// Peças de tela comuns (servidor). Seguem a regra de design do core: lista num cartão só com divisórias, selo neutro
// com bolinha, cor forte só para o que pede ação.

export const LIST_CLASS = "divide-y overflow-hidden rounded-lg border bg-card";
export const ROW_CLASS = "flex min-h-14 items-center gap-3 px-4 py-3";
export const ROW_LINK_CLASS = `group ${ROW_CLASS} transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none`;
export const EMPTY_CLASS = "rounded-lg border border-dashed p-4 text-sm text-muted-foreground";

// Cor de cada situação: só a bolinha (selo neutro). Tokens do tema.
const STATUS_DOT: Record<AssetStatus, string> = {
  in_use: "bg-success",
  maintenance: "bg-warning",
  waiting_part: "bg-warning",
  out_of_use: "bg-destructive",
  retired: "bg-muted-foreground/50",
};

export function StatusBadge({ status }: { status: AssetStatus }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs whitespace-nowrap text-foreground">
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", STATUS_DOT[status])} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function AssetRow({ asset }: { asset: AssetSummary }) {
  return (
    <li>
      <Link href={assetHref(asset.id)} className={ROW_LINK_CLASS}>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-sm font-medium text-foreground">{asset.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {asset.assetNumber} · {asset.locationName}
          </span>
          {asset.warnings.map((warning) => (
            <span key={warning} className="block text-xs text-warning">
              {warning}
            </span>
          ))}
        </span>
        <StatusBadge status={asset.status} />
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      </Link>
    </li>
  );
}

/** Aviso. "warning" só para o que pede ação de quem está olhando; o resto é neutro. */
export function Notice({ tone = "neutral", children }: { tone?: "neutral" | "warning"; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-lg border p-4 text-sm text-foreground", tone === "warning" ? "border-warning-border bg-warning-soft" : "bg-card")}>{children}</div>
  );
}

type TabKey = "home" | "assets" | "labels" | "read";

function ModuleTabs({ active, capabilities }: { active: TabKey; capabilities: Capabilities }) {
  const tabs: { key: TabKey; label: string; href: string; show: boolean }[] = [
    { key: "home", label: "Início", href: HOME, show: true },
    { key: "assets", label: "Equipamentos", href: ASSETS, show: capabilities.viewAssets },
    { key: "labels", label: "Etiquetas", href: LABELS, show: capabilities.generateLabels },
    { key: "read", label: "Ler etiqueta", href: READ, show: true },
  ];
  return (
    <nav aria-label="Patrimônio" className="flex gap-5 overflow-x-auto border-b text-sm">
      {tabs
        .filter((tab) => tab.show)
        .map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={tab.key === active ? "page" : undefined}
            className={cn(
              "shrink-0 py-2.5 whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              tab.key === active ? "font-medium text-foreground shadow-[inset_0_-2px_0_var(--color-primary)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
    </nav>
  );
}

/** Moldura de toda tela do plugin dentro da casca do portal: abas do módulo, "voltar", título e a ação da página. */
export function Frame({
  tab,
  capabilities,
  title,
  subtitle,
  back,
  actions,
  width = "wide",
  children,
}: {
  tab: TabKey;
  capabilities: Capabilities;
  title: string;
  subtitle?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
  width?: "wide" | "medium" | "narrow";
  children: React.ReactNode;
}) {
  return (
    <div className={cn("w-full space-y-6 pt-2 pb-8", width === "wide" ? "max-w-5xl" : width === "medium" ? "max-w-3xl" : "max-w-xl")}>
      <ModuleTabs active={tab} capabilities={capabilities} />
      <header className="space-y-4">
        {back && (
          <Link href={back.href} className="-my-1.5 inline-flex items-center gap-1.5 py-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight break-words text-foreground">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions}
        </div>
      </header>
      {children}
    </div>
  );
}

export function SectionTitle({ id, children, aside }: { id?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-foreground">
        {children}
      </h2>
      {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
    </div>
  );
}
