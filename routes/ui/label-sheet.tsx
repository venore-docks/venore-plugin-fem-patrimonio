"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, cn } from "@venore/plugin-sdk/ui";
import { DEFAULT_TEMPLATE_KEY, LABEL_TEMPLATES, MIN_QR_SYMBOL_MM, TEXT_LINE_RATIO, cropMarks, findTemplate, labelLayout, labelPosition, labelsPerPage, paginate, type CropMark, type LabelTemplate } from "../../shared/rules/label-layout";
import { FIELD_CLASS, Field } from "./fields";

// Folha de impressão das etiquetas, montada em milímetros: `@page` com a medida do papel e cada etiqueta posicionada
// pelo modelo escolhido. QR à esquerda (com a margem branca de 4 módulos); à direita, alinhados à esquerda, a logo da
// marca do portal (nunca sobre o QR), o código legível, um fio e as linhas da etiqueta (setor, número de patrimônio).
// O preto vem de dentro das imagens (QR e textos em SVG) e de `filter: brightness(0)` na logo: sai preto puro na
// impressora, em qualquer tema do portal. Se a logo entra ou não é decisão da instituição (/admin/patrimonio); as
// escolhas de quem imprime (modelo, logo em preto, linha extra, etiquetas já usadas da folha) ficam neste navegador.

export type SheetLine = { text: string; bold?: boolean; mono?: boolean };
export type SheetLabel = { code: string; display: string; qrSrc: string; lines: SheetLine[] };

type Settings = { template: string; blackLogo: boolean; line: string; skip: number };

const STORAGE_KEY = "patrimonio.etiquetas.impressao";
const LINE_MAX = 40;
const DEFAULT_SETTINGS: Settings = { template: DEFAULT_TEMPLATE_KEY, blackLogo: true, line: "", skip: 0 };
/** O modelo que entra ao trocar entre folha e rolo. */
const KIND_DEFAULT: Record<LabelTemplate["kind"], string> = { sheet: DEFAULT_TEMPLATE_KEY, roll: "rolo-50x30" };
const KIND_LABEL: Record<LabelTemplate["kind"], string> = { sheet: "Folha A4", roll: "Rolo térmico" };

const CHANGE_EVENT = "patrimonio:etiquetas-impressao";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Cópia em memória: vale quando o navegador não deixa gravar (a escolha dura até recarregar a página). */
let memory: string | null = null;

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? memory;
  } catch {
    return memory;
  }
}

function saveSettings(settings: Settings) {
  memory = JSON.stringify(settings);
  try {
    window.localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    // Navegador sem armazenamento: fica a cópia em memória.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function parseSettings(stored: string | null): Settings {
  try {
    const saved = JSON.parse(stored ?? "null") as Partial<Settings> | null;
    if (!saved) return DEFAULT_SETTINGS;
    return {
      template: findTemplate(saved.template).key,
      blackLogo: saved.blackLogo ?? true,
      line: String(saved.line ?? "").slice(0, LINE_MAX),
      skip: Number.isInteger(saved.skip) && Number(saved.skip) > 0 ? Number(saved.skip) : 0,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char] ?? char);
}

/**
 * Uma linha de texto preto como imagem SVG, medida em milímetros (largura da coluna × altura da fonte), alinhada à
 * esquerda. Texto que passaria da coluna é apertado para caber (`textLength`), nunca cortado.
 */
function textImage(text: string, widthMm: number, fontMm: number, options: { mono?: boolean; bold?: boolean } = {}): string {
  const height = fontMm * TEXT_LINE_RATIO;
  const family = options.mono ? "ui-monospace, Consolas, Menlo, monospace" : "system-ui, Arial, sans-serif";
  const estimated = text.length * fontMm * (options.mono ? 0.62 : 0.56);
  const fit = estimated > widthMm ? ` textLength="${widthMm}" lengthAdjust="spacingAndGlyphs"` : "";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${height}">` +
    `<text x="0" y="${fontMm}" font-family="${family}" font-weight="${options.bold ? 700 : 500}" font-size="${fontMm}" fill="black"${fit}>${escapeXml(text)}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** O fio sob o código: um retângulo preto, esticado na medida. */
const RULE_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" preserveAspectRatio="none"><rect width="1" height="1" fill="black"/></svg>')}`;

const mm = (value: number) => `${value}mm`;

function LabelCell({ label, lines, template, modules, logoUrl, blackLogo }: { label: SheetLabel; lines: SheetLine[]; template: LabelTemplate; modules: number; logoUrl: string | null; blackLogo: boolean }) {
  const layout = labelLayout(template, modules, lines.length);
  return (
    <div className="flex items-center overflow-hidden" style={{ width: mm(template.label.width), height: mm(template.label.height), padding: mm(template.padding), gap: mm(0.5) }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada em data URL, na medida física */}
      <img src={label.qrSrc} alt={`QR da etiqueta ${label.display}`} style={{ width: mm(layout.qrSide), height: mm(layout.qrSide) }} className="shrink-0" />
      <div className="flex h-full flex-col items-start justify-center" style={{ width: mm(layout.textWidth), gap: mm(layout.gap) }}>
        {logoUrl && layout.logoMaxHeight >= 2 && (
          // eslint-disable-next-line @next/next/no-img-element -- logo da marca do portal; o tamanho é físico
          <img src={logoUrl} alt="" style={{ maxWidth: "100%", maxHeight: mm(layout.logoMaxHeight), objectFit: "contain", objectPosition: "left", filter: blackLogo ? "grayscale(1) brightness(0)" : "grayscale(1)" }} />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- texto em SVG para sair preto puro */}
        <img src={textImage(label.display, layout.textWidth, layout.codeFontSize, { mono: true, bold: true })} alt={label.display} style={{ width: mm(layout.textWidth) }} />
        {/* eslint-disable-next-line @next/next/no-img-element -- fio em SVG para sair preto puro */}
        {lines.length > 0 && <img src={RULE_IMAGE} alt="" style={{ width: mm(layout.textWidth), height: mm(layout.ruleHeight) }} />}
        {lines.map((line, index) => (
          // eslint-disable-next-line @next/next/no-img-element -- texto em SVG para sair preto puro
          <img key={index} src={textImage(line.text, layout.textWidth, layout.lineFontSize, { mono: line.mono, bold: line.bold })} alt={line.text} style={{ width: mm(layout.textWidth) }} />
        ))}
      </div>
    </div>
  );
}

/** `logoUrl` nulo: a instituição desligou a logo (/admin/patrimonio) ou a marca do portal não tem logo própria. */
export function LabelSheet({
  labels,
  modules,
  logoUrl,
  fileName,
  heading,
}: {
  labels: SheetLabel[];
  modules: number;
  logoUrl: string | null;
  /** Nome do PDF baixado, sem extensão. */
  fileName: string;
  /** Barra de cima: título, um trecho a mais no resumo (depois de etiquetas e folhas) e o "voltar" ao portal. */
  heading: { title: string; meta?: string; back?: { href: string; label: string } };
}) {
  const [building, setBuilding] = useState(false);
  // As escolhas ficam no navegador; no servidor (e no primeiro quadro) vale o padrão.
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  const settings = useMemo(() => parseSettings(stored), [stored]);

  const template = findTemplate(settings.template);
  const perPage = labelsPerPage(template);
  const extraLine: SheetLine[] = settings.line ? [{ text: settings.line }] : [];
  const mostLines = Math.max(0, ...labels.map((label) => label.lines.length)) + extraLine.length;
  const layout = labelLayout(template, modules, mostLines);
  // Folha já usada em parte: as primeiras posições ficam vazias.
  const skip = perPage > 1 ? Math.min(settings.skip, perPage - 1) : 0;
  const pages = paginate<SheetLabel | null>([...Array.from({ length: skip }, () => null), ...labels], template);
  const update = (patch: Partial<Settings>) => saveSettings({ ...settings, ...patch });
  const marks = cropMarks(template);
  const roll = template.kind === "roll";

  // O PDF sai com o papel do modelo (A4 nas folhas): abrir e imprimir em tamanho real, sem depender das margens do navegador.
  async function downloadPdf() {
    setBuilding(true);
    try {
      const { buildLabelPdf } = await import("./label-pdf");
      const bytes = await buildLabelPdf({ labels, template, modules, extraLines: extraLine, skip, logoUrl, blackLogo: settings.blackLogo });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileName}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast.error("Não deu para gerar o PDF. Tente de novo ou use Imprimir pelo navegador.");
    } finally {
      setBuilding(false);
    }
  }

  const sheets = pages.length;
  const paperName = template.page.width === 210 && template.page.height === 297 ? "A4" : `${template.page.width} × ${template.page.height} mm`;
  const summary = [
    plural(labels.length, "etiqueta", "etiquetas"),
    perPage > 1 ? plural(sheets, `folha ${paperName}`, `folhas ${paperName}`) : `rolo ${template.label.width} × ${template.label.height} mm`,
    ...(heading.meta ? [heading.meta] : []),
  ].join(" · ");

  return (
    <>
      <style>{`@media print { @page { size: ${template.page.width}mm ${template.page.height}mm; margin: 0; } html, body { margin: 0; padding: 0; } }`}</style>

      <div className="min-h-dvh bg-muted/40 text-foreground print:min-h-0 print:bg-transparent">
        <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur print:hidden">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
            <div className="min-w-0 space-y-0.5">
              {heading.back && (
                <a href={heading.back.href} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="size-3.5 rtl:rotate-180" />
                  {heading.back.label}
                </a>
              )}
              <h1 className="truncate text-lg font-semibold tracking-tight">{heading.title}</h1>
              <p className="text-sm text-muted-foreground">{summary}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => window.print()}>
                <Printer className="size-4" />
                Imprimir
              </Button>
              <Button onClick={() => void downloadPdf()} disabled={building}>
                <Download className="size-4" />
                {building ? "Gerando PDF…" : "Baixar PDF"}
              </Button>
            </div>
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start print:block print:max-w-none print:p-0">
          <aside className="space-y-5 rounded-lg border bg-card p-5 lg:sticky lg:top-24 print:hidden">
            <h2 className="text-sm font-semibold">Ajustes da impressão</h2>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1" role="radiogroup" aria-label="Onde imprimir">
              {(["sheet", "roll"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={template.kind === kind}
                  onClick={() => template.kind !== kind && update({ template: KIND_DEFAULT[kind], skip: 0 })}
                  className={cn("min-h-9 rounded-sm px-2 text-sm font-medium transition-colors", template.kind === kind ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {KIND_LABEL[kind]}
                </button>
              ))}
            </div>
            <Field label={roll ? "Tamanho da etiqueta" : "Papel"} hint={template.description}>
              <select value={template.key} onChange={(event) => update({ template: event.target.value, skip: 0 })} className={FIELD_CLASS}>
                {LABEL_TEMPLATES.filter((option) => option.kind === template.kind).map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linha extra" optional hint="Sai em todas as etiquetas, abaixo do setor.">
              <Input value={settings.line} onChange={(event) => update({ line: event.target.value.slice(0, LINE_MAX) })} maxLength={LINE_MAX} placeholder="Ex.: Não remova esta etiqueta" />
            </Field>
            {perPage > 1 && <StartPicker template={template} skip={skip} onChange={(value) => update({ skip: value })} />}
            {logoUrl && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={settings.blackLogo} onChange={(event) => update({ blackLogo: event.target.checked })} className="size-4" />
                Logo em preto
              </label>
            )}
            {layout.qrTooSmall && (
              <p role="alert" className="text-sm text-warning">
                Neste modelo o QR fica com {layout.qrSymbol.toFixed(1).replace(".", ",")} mm, abaixo dos {MIN_QR_SYMBOL_MM} mm recomendados: a câmera pode ter dificuldade. Prefira uma etiqueta maior.
              </p>
            )}
            <div className="space-y-1.5 border-t pt-4 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Para sair no lugar certo</p>
              {roll ? (
                <>
                  <p>O PDF tem uma página por etiqueta, no tamanho dela. Na impressora térmica, escolha o papel de {template.label.width} × {template.label.height} mm e escala 100%.</p>
                  <p>Se a impressão sair deslocada, calibre o sensor de etiquetas da impressora antes do lote.</p>
                </>
              ) : (
                <>
                  <p>Abra o PDF e imprima em tamanho real (100%), sem “ajustar à página”.</p>
                  {template.cut ? (
                    <p>As marcas na margem mostram onde cortar: alinhe a guilhotina pelas marcas de cada lado.</p>
                  ) : (
                    <p>Use a folha picotada do tamanho escolhido. Na dúvida, imprima a primeira folha em papel comum e confira contra ela.</p>
                  )}
                </>
              )}
            </div>
          </aside>

          <section aria-label="Prévia da impressão" className={cn("min-w-0 print:block", roll ? "grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4" : "space-y-6 print:space-y-0")}>
            {pages.map((page, pageIndex) => (
              <Paper key={pageIndex} template={template} marks={marks} caption={perPage > 1 ? `Folha ${pageIndex + 1} de ${sheets}` : null}>
                {page.map((label, index) => {
                  if (!label) return null;
                  const position = labelPosition(template, index);
                  return (
                    <div key={label.code} className="absolute outline-1 outline-muted-foreground/25 outline-dashed print:outline-0" style={{ left: mm(position.left), top: mm(position.top) }}>
                      <LabelCell label={label} lines={[...label.lines, ...extraLine]} template={template} modules={modules} logoUrl={logoUrl} blackLogo={settings.blackLogo} />
                    </div>
                  );
                })}
              </Paper>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}

/** O papel é branco de verdade, em qualquer tema: o fundo vem de uma imagem SVG branca (como o preto do texto). */
const PAPER_IMAGE = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" preserveAspectRatio="none"><rect width="1" height="1" fill="white"/></svg>')}")`;
const PX_PER_MM = 96 / 25.4;

/** Uma folha da prévia, reduzida para caber na coluna (na impressão, sempre em tamanho real). */
function Paper({ template, marks, caption, children }: { template: LabelTemplate; marks: CropMark[]; caption: string | null; children: React.ReactNode }) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const width = useContainerWidth(box);
  const pageWidth = template.page.width * PX_PER_MM;
  const pageHeight = template.page.height * PX_PER_MM;
  // A folha A4 encolhe para caber; a etiqueta de rolo (pequena) aparece ampliada, até 2,5×.
  const scale = width > 0 ? Math.min(width / pageWidth, 2.5) : 1;
  return (
    <figure ref={setBox} className="m-0 space-y-2 print:space-y-0">
      {caption && <figcaption className="text-xs text-muted-foreground print:hidden">{caption}</figcaption>}
      <div
        className="relative overflow-hidden rounded-sm shadow-lg ring-1 ring-border print:!h-auto print:!w-auto print:break-after-page print:overflow-visible print:rounded-none print:shadow-none print:ring-0"
        style={{ width: pageWidth * scale, height: pageHeight * scale }}
      >
        <div
          className="absolute start-0 top-0 origin-top-left print:static print:!transform-none"
          style={{ width: mm(template.page.width), height: mm(template.page.height), transform: `scale(${scale})`, backgroundImage: PAPER_IMAGE }}
        >
          {children}
          {marks.length > 0 && (
            // Marcas de corte em preto puro (SVG), na margem: saem na tela e no papel.
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${template.page.width} ${template.page.height}`}>
              {marks.map((mark, index) => (
                <line key={index} x1={mark.x1} y1={mark.y1} x2={mark.x2} y2={mark.y2} stroke="black" strokeWidth={0.1} />
              ))}
            </svg>
          )}
        </div>
      </div>
    </figure>
  );
}

function useContainerWidth(element: HTMLElement | null): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return width;
}

/** Folha de etiquetas já usada em parte: clicar na posição onde a impressão começa (as anteriores ficam em branco). */
function StartPicker({ template, skip, onChange }: { template: LabelTemplate; skip: number; onChange: (value: number) => void }) {
  const total = labelsPerPage(template);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">Começar na etiqueta</span>
        <span className="text-xs text-muted-foreground">{skip === 0 ? "folha nova" : `pula ${plural(skip, "usada", "usadas")}`}</span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${template.columns}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Posição da primeira etiqueta na folha">
        {Array.from({ length: total }, (_, index) => {
          const used = index < skip;
          const first = index === skip;
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={first}
              aria-label={`Etiqueta ${index + 1}`}
              onClick={() => onChange(index)}
              className={cn(
                "h-5 rounded-sm border text-[0.625rem] leading-none transition-colors",
                first ? "border-primary bg-primary text-primary-foreground" : used ? "border-dashed bg-muted text-muted-foreground/60" : "bg-background hover:border-ring",
              )}
            >
              {first ? index + 1 : null}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Na folha já usada em parte, clique na primeira etiqueta livre.</p>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
