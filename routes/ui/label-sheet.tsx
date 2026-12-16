"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Printer } from "lucide-react";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { DEFAULT_TEMPLATE_KEY, LABEL_TEMPLATES, MIN_QR_SYMBOL_MM, findTemplate, labelLayout, paginate, type LabelTemplate } from "../../shared/rules/label-layout";
import { FIELD_CLASS, Field } from "./fields";

// Folha de impressão das etiquetas, montada em milímetros: `@page` com a medida do papel e cada etiqueta posicionada
// pelo modelo escolhido. QR à esquerda (com a margem branca de 4 módulos), logo da marca do portal à direita, nunca
// sobre o QR, o código legível e uma linha opcional. O preto da etiqueta vem de dentro das imagens (QR e textos em
// SVG) e de `filter: brightness(0)` na logo: sai preto puro na impressora, em qualquer tema do portal. As escolhas
// ficam guardadas neste navegador.

export type SheetLabel = { code: string; display: string; qrSrc: string };

type Settings = { template: string; showLogo: boolean; blackLogo: boolean; line: string };

const STORAGE_KEY = "patrimonio.etiquetas.impressao";
const LINE_MAX = 40;
const DEFAULT_SETTINGS: Settings = { template: DEFAULT_TEMPLATE_KEY, showLogo: true, blackLogo: true, line: "" };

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
      showLogo: saved.showLogo ?? true,
      blackLogo: saved.blackLogo ?? true,
      line: String(saved.line ?? "").slice(0, LINE_MAX),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char] ?? char);
}

/** Uma linha de texto preto como imagem SVG, medida em milímetros (largura da coluna × altura da fonte). */
function textImage(text: string, widthMm: number, fontMm: number, options: { mono?: boolean; bold?: boolean } = {}): string {
  const height = fontMm * 1.25;
  const family = options.mono ? "ui-monospace, Consolas, Menlo, monospace" : "system-ui, Arial, sans-serif";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${height}">` +
    `<text x="${widthMm / 2}" y="${fontMm}" text-anchor="middle" font-family="${family}" font-weight="${options.bold ? 700 : 500}" font-size="${fontMm}" fill="black">${escapeXml(text)}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const mm = (value: number) => `${value}mm`;

function LabelCell({ label, template, modules, logoUrl, settings }: { label: SheetLabel; template: LabelTemplate; modules: number; logoUrl: string | null; settings: Settings }) {
  const layout = labelLayout(template, modules);
  const showLogo = settings.showLogo && logoUrl;
  return (
    <div className="flex items-center overflow-hidden" style={{ width: mm(template.label.width), height: mm(template.label.height), padding: mm(template.padding), gap: mm(0.5) }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada em data URL, na medida física */}
      <img src={label.qrSrc} alt={`QR da etiqueta ${label.display}`} style={{ width: mm(layout.qrSide), height: mm(layout.qrSide) }} className="shrink-0" />
      <div className="flex h-full flex-col items-center justify-center" style={{ width: mm(layout.textWidth), gap: mm(0.8) }}>
        {showLogo && (
          // eslint-disable-next-line @next/next/no-img-element -- logo da marca do portal; o tamanho é físico
          <img src={logoUrl} alt="" style={{ maxWidth: "100%", maxHeight: mm(layout.logoMaxHeight), objectFit: "contain", filter: settings.blackLogo ? "grayscale(1) brightness(0)" : "grayscale(1)" }} />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- texto em SVG para sair preto puro */}
        <img src={textImage(label.display, layout.textWidth, layout.codeFontSize, { mono: true, bold: true })} alt={label.display} style={{ width: mm(layout.textWidth) }} />
        {settings.line && (
          // eslint-disable-next-line @next/next/no-img-element -- texto em SVG para sair preto puro
          <img src={textImage(settings.line, layout.textWidth, layout.lineFontSize)} alt={settings.line} style={{ width: mm(layout.textWidth) }} />
        )}
      </div>
    </div>
  );
}

export function LabelSheet({ labels, modules, logoUrl }: { labels: SheetLabel[]; modules: number; logoUrl: string | null }) {
  // As escolhas ficam no navegador; no servidor (e no primeiro quadro) vale o padrão.
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  const settings = useMemo(() => parseSettings(stored), [stored]);

  const template = findTemplate(settings.template);
  const layout = labelLayout(template, modules);
  const pages = paginate(labels, template);
  const update = (patch: Partial<Settings>) => saveSettings({ ...settings, ...patch });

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
          <Field label="Linha sob a logo" optional className="min-w-48 flex-1">
            <Input value={settings.line} onChange={(event) => update({ line: event.target.value.slice(0, LINE_MAX) })} maxLength={LINE_MAX} placeholder="Ex.: Patrimônio FEM" />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {logoUrl ? (
            <>
              <label className="flex items-center gap-2 text-foreground">
                <input type="checkbox" checked={settings.showLogo} onChange={(event) => update({ showLogo: event.target.checked })} className="size-4" />
                Logo do portal
              </label>
              {settings.showLogo && (
                <label className="flex items-center gap-2 text-foreground">
                  <input type="checkbox" checked={settings.blackLogo} onChange={(event) => update({ blackLogo: event.target.checked })} className="size-4" />
                  Logo em preto
                </label>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">Sem logo: a marca do portal ainda não tem uma logo própria (Administração › Marca).</span>
          )}
        </div>
        {layout.qrTooSmall && (
          <p role="alert" className="text-sm text-warning">
            Neste modelo o QR fica com {layout.qrSymbol.toFixed(1).replace(".", ",")} mm, abaixo dos {MIN_QR_SYMBOL_MM} mm recomendados: a câmera pode ter dificuldade. Prefira uma etiqueta maior.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Na janela de impressão, escolha o tamanho de papel do modelo, margens “Nenhuma” e escala 100% (sem ajustar à página). A prévia abaixo está em tamanho real.
        </p>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" />
          Imprimir
        </Button>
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
              const column = index % template.columns;
              const row = Math.floor(index / template.columns);
              return (
                <div
                  key={label.code}
                  className="absolute outline outline-1 outline-border/60 print:outline-0"
                  style={{
                    left: mm(template.marginLeft + column * (template.label.width + template.gapX)),
                    top: mm(template.marginTop + row * (template.label.height + template.gapY)),
                  }}
                >
                  <LabelCell label={label} template={template} modules={modules} logoUrl={logoUrl} settings={settings} />
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
