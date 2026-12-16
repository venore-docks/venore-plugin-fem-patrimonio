import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { cn } from "@venore/plugin-sdk/ui";
import { STATUS_LABEL, type AssetStatus, type AssetSummary, type Capabilities, type SectorFeature, type StockItemSummary } from "../../contracts/types";
import type { BadgeSettings } from "../../shared/rules/badges";
import { AssetCodes } from "./code-badge";
import { HOME, assetHref, assetsHref, labelsHref, manageHref, placesHref, readHref, reportHref, sectorHref, stockHref, stockItemHref, suppliersHref, withQuery } from "../../shared/links";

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

export function AssetRow({ sector, asset, badges }: { sector: string; asset: AssetSummary; badges: BadgeSettings }) {
  return (
    <li>
      <Link href={assetHref(sector, asset.id)} className={ROW_LINK_CLASS}>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block truncate text-sm font-medium text-foreground">{asset.name}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <AssetCodes labelCode={asset.labelCode} assetNumber={asset.assetNumber} settings={badges} size="sm" />
            <span className="min-w-0 truncate">{asset.locationName}</span>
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

export function StockRow({ sector, item }: { sector: string; item: StockItemSummary }) {
  return (
    <li>
      <Link href={stockItemHref(sector, item.id)} className={ROW_LINK_CLASS}>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-sm font-medium text-foreground">{item.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{[item.code, item.locationName, item.active ? null : "Desativado"].filter(Boolean).join(" · ") || "Sem código"}</span>
          {item.warning && <span className="block text-xs text-warning">{item.warning}</span>}
        </span>
        <span className="shrink-0 text-sm text-foreground tabular-nums">
          {item.quantity} <span className="text-xs text-muted-foreground">{item.unit}</span>
        </span>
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

export type TabKey = "home" | "assets" | "stock" | "labels" | "read" | "reports" | "manage" | "places" | "suppliers";

/** O setor em que a pessoa está navegando, com o que ela pode nele (para as abas). */
export type SectorNav = {
  slug: string;
  name: string;
  capabilities: Capabilities;
  features: SectorFeature[];
  /** A pessoa atua em mais de um setor: as abas ganham o caminho de volta para a escolha. */
  many: boolean;
  /** Abas de Locais e Fornecedores (listas da instituição): administrador de algum setor ou dos locais. */
  places?: boolean;
};

function SectorTabs({ active, nav }: { active: TabKey; nav: SectorNav }) {
  const can = nav.capabilities;
  const tabs: { key: TabKey; label: string; href: string; show: boolean }[] = [
    { key: "home", label: "Início", href: sectorHref(nav.slug), show: true },
    { key: "assets", label: "Equipamentos", href: assetsHref(nav.slug), show: can.viewAssets },
    { key: "stock", label: "Estoque", href: stockHref(nav.slug), show: can.viewStock },
    { key: "labels", label: "Etiquetas", href: labelsHref(nav.slug), show: can.generateLabels },
    { key: "read", label: "Ler etiqueta", href: readHref(nav.slug), show: can.viewAssets && nav.features.includes("labels") },
    { key: "reports", label: "Relatórios", href: reportHref(nav.slug), show: can.manageSector },
    { key: "places", label: "Locais", href: withQuery(placesHref, { setor: nav.slug }), show: Boolean(nav.places) },
    { key: "suppliers", label: "Fornecedores", href: withQuery(suppliersHref, { setor: nav.slug }), show: Boolean(nav.places) },
    { key: "manage", label: "Gestão", href: manageHref(nav.slug), show: can.manageSector },
  ];
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">
        {nav.name}
        {nav.many && (
          <>
            {" · "}
            <Link href={HOME} className="underline-offset-2 hover:underline">
              trocar de setor
            </Link>
          </>
        )}

      </p>
      <nav aria-label={`Patrimônio: ${nav.name}`} className="flex flex-wrap gap-x-5 border-b text-sm">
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
    </div>
  );
}

/**
 * Moldura de toda tela do plugin dentro da casca do portal: abas do setor, "voltar", título e a ação da página.
 * `nav` nulo = tela que não é de um setor (a escolha de setor, uma etiqueta que a pessoa não pode abrir).
 */
export function Frame({
  tab,
  nav,
  title,
  subtitle,
  back,
  actions,
  width = "wide",
  children,
}: {
  tab: TabKey;
  nav: SectorNav | null;
  title: string;
  subtitle?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
  width?: "wide" | "medium" | "narrow";
  children: React.ReactNode;
}) {
  return (
    // O menu do setor fica sempre na largura cheia (não muda de uma aba para outra); só o conteúdo estreita.
    <div className="w-full max-w-5xl space-y-6 pt-2 pb-8">
      {nav && <SectorTabs active={tab} nav={nav} />}
      <div className={cn("w-full space-y-6", width === "medium" ? "max-w-3xl" : width === "narrow" ? "max-w-xl" : null)}>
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

/** Uma linha "rótulo ... valor" de um cartão de dados (custos, relatório). */
export function DataLine({ label, children, strong = false }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "border-t pt-2 font-medium")}>
      <dt className={strong ? "text-foreground" : "text-muted-foreground"}>{label}</dt>
      <dd className="text-foreground tabular-nums">{children}</dd>
    </div>
  );
}
