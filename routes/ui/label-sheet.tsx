"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { DEFAULT_TEMPLATE_KEY, LABEL_TEMPLATES, MIN_QR_SYMBOL_MM, TEXT_LINE_RATIO, findTemplate, labelLayout, labelPosition, labelsPerPage, paginate, type LabelTemplate } from "../../shared/rules/label-layout";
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
export function LabelSheet({ labels, modules, logoUrl, fileName }: { labels: SheetLabel[]; modules: number; logoUrl: string | null; /** Nome do PDF baixado, sem extensão. */ fileName: string }) {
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

  return (
    <>
      <style>{`@media print { @page { size: ${template.page.width}mm ${template.page.height}mm; margin: 0; } html, body { margin: 0; padding: 0; } }`}</style>

      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Modelo" hint={template.description} className="min-w-56 flex-1">
            <select value={template.key} onChange={(event) => update({ template: event.target.value })} className={FIELD_CLASS}>
              {LABEL_TEMPLATES.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Linha extra" optional className="min-w-48 flex-1">
            <Input value={settings.line} onChange={(event) => update({ line: event.target.value.slice(0, LINE_MAX) })} maxLength={LINE_MAX} placeholder="Ex.: Não remova esta etiqueta" />
          </Field>
          {perPage > 1 && (
            <Field label="Etiquetas já usadas da folha" hint="A impressão começa depois delas." className="w-44">
              <Input type="number" inputMode="numeric" min={0} max={perPage - 1} value={String(skip)} onChange={(event) => update({ skip: Math.max(0, Math.min(perPage - 1, Math.trunc(Number(event.target.value)) || 0)) })} />
            </Field>
          )}
        </div>
        {logoUrl && (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={settings.blackLogo} onChange={(event) => update({ blackLogo: event.target.checked })} className="size-4" />
            Logo em preto
          </label>
        )}
        {layout.qrTooSmall && (
          <p role="alert" className="text-sm text-warning">
            Neste modelo o QR fica com {layout.qrSymbol.toFixed(1).replace(".", ",")} mm, abaixo dos {MIN_QR_SYMBOL_MM} mm recomendados: a câmera pode ter dificuldade. Prefira uma etiqueta maior.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          O PDF já sai no papel do modelo. Ao imprimir, use tamanho real (100%, sem “ajustar à página”). A prévia abaixo está em tamanho real.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void downloadPdf()} disabled={building}>
            <Download className="size-4" />
            {building ? "Gerando PDF…" : "Baixar PDF para imprimir"}
          </Button>
          <Button variant="ghost" onClick={() => window.print()}>
            <Printer className="size-4" />
            Imprimir pelo navegador
          </Button>
        </div>
      </div>

      <div className="flex flex-col items-start gap-6 overflow-x-auto print:block print:gap-0 print:overflow-visible">
        {pages.map((page, pageIndex) => (
          <section
            key={pageIndex}
            aria-label={`Página ${pageIndex + 1}`}
            className="relative shrink-0 border bg-background print:border-0 print:break-after-page"
            style={{ width: mm(template.page.width), height: mm(template.page.height) }}
          >
            {page.map((label, index) => {
              if (!label) return null;
              const position = labelPosition(template, index);
              return (
                <div
                  key={label.code}
                  className="absolute outline outline-1 outline-border/60 print:outline-0"
                  style={{
                    left: mm(position.left),
                    top: mm(position.top),
                  }}
                >
                  <LabelCell label={label} lines={[...label.lines, ...extraLine]} template={template} modules={modules} logoUrl={logoUrl} blackLogo={settings.blackLogo} />
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
