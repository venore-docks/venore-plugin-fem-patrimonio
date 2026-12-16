"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import type { ImportPreview } from "../../contracts/types";
import { assetsHref } from "../../shared/links";
import { confirmImportAction, previewImportAction } from "../actions";
import { Notice } from "../views/shared";
import { readSheetFile } from "./sheet-read";

// Importar equipamentos de uma planilha: escolher o arquivo já mostra a prévia (nada é gravado); o botão grava só as
// linhas sem erro. Quem tem erros para corrigir arruma a planilha e escolhe o arquivo de novo.

const SHOWN_VALID = 8;

export function ImportAssets({ sector, template, maxRows }: { sector: string; template: string; maxRows: number }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [table, setTable] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPreview(null);
    setTable(null);
    setFileName(file.name);
    startTransition(async () => {
      try {
        const read = await readSheetFile(file);
        const result = await previewImportAction({ sector, table: read });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setTable(read);
        setPreview(result.data);
      } catch (cause) {
        setError(cause instanceof Error && cause.message ? cause.message : "Não consegui ler o arquivo.");
      }
    });
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([template], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-equipamentos.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function confirm() {
    if (!table) return;
    startTransition(async () => {
      const result = await confirmImportAction({ sector, table });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { imported, skipped } = result.data;
      toast.success(`${imported === 1 ? "1 equipamento importado" : `${imported} equipamentos importados`}${skipped > 0 ? `; ${skipped === 1 ? "1 linha ficou" : `${skipped} linhas ficaram`} de fora` : ""}.`);
      router.push(assetsHref(sector));
      router.refresh();
    });
  }

  const failed = preview?.rows.filter((row) => row.errors.length > 0) ?? [];
  const valid = preview?.rows.filter((row) => row.errors.length === 0) ?? [];

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-lg border bg-card p-4 sm:p-6" aria-label="Arquivo">
        <p className="text-sm text-muted-foreground">
          Planilha .xlsx ou .csv, uma linha por equipamento, até {maxRows} linhas por vez. Categoria, local e equipe precisam existir com o mesmo nome; o local pode ir com o caminho inteiro (Unidade · Bloco · Sala).
          Datas em DD/MM/AAAA.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="text-sm">
            <span className="sr-only">Arquivo da planilha</span>
            <input
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              className="max-w-full text-sm text-foreground file:me-3 file:h-9 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:text-sm file:font-medium file:text-foreground"
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={downloadTemplate}>
            Baixar o modelo
          </button>
        </div>
        {busy && !preview && <p className="text-sm text-muted-foreground">Conferindo {fileName}…</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      {preview && (
        <section className="space-y-4" aria-label="Prévia">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {fileName}: {preview.valid} de {preview.total} {preview.total === 1 ? "linha entra" : "linhas entram"}
            </h2>
            <p className="text-sm text-muted-foreground">Nada foi gravado ainda. {failed.length > 0 ? "As linhas com erro ficam de fora; para incluí-las, corrija a planilha e escolha o arquivo de novo." : "Todas as linhas estão certas."}</p>
          </div>
          {preview.missingHeaders.length > 0 && <Notice tone="warning">Faltam colunas obrigatórias: {preview.missingHeaders.join(", ")}. Confira o cabeçalho com o modelo.</Notice>}
          {preview.unknownHeaders.length > 0 && <Notice>Colunas ignoradas (não são do cadastro nem campo extra de uma categoria): {preview.unknownHeaders.join(", ")}.</Notice>}

          {failed.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-foreground">{failed.length === 1 ? "1 linha com erro" : `${failed.length} linhas com erro`}</h3>
              <ul className="divide-y rounded-lg border bg-card">
                {failed.map((row) => (
                  <li key={row.line} className="space-y-1 px-4 py-3 text-sm">
                    <span className="block font-medium text-foreground">
                      Linha {row.line}
                      {row.assetNumber || row.name ? ` · ${[row.assetNumber, row.name].filter(Boolean).join(" · ")}` : ""}
                    </span>
                    {row.errors.map((message) => (
                      <span key={message} className="block text-muted-foreground">
                        {message}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {valid.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-foreground">{valid.length === 1 ? "1 equipamento entra" : `${valid.length} equipamentos entram`}</h3>
              <ul className="divide-y rounded-lg border bg-card">
                {valid.slice(0, SHOWN_VALID).map((row) => (
                  <li key={row.line} className="px-4 py-2 text-sm">
                    <span className="block truncate text-foreground">
                      {row.assetNumber} · {row.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{row.locationLabel}</span>
                  </li>
                ))}
                {valid.length > SHOWN_VALID && <li className="px-4 py-2 text-sm text-muted-foreground">e mais {valid.length - SHOWN_VALID}</li>}
              </ul>
            </div>
          )}

          {valid.length > 0 && (
            <Button type="button" disabled={busy} onClick={confirm}>
              {busy ? "Importando…" : valid.length === 1 ? "Importar 1 equipamento" : `Importar ${valid.length} equipamentos`}
            </Button>
          )}
        </section>
      )}
    </div>
  );
}
