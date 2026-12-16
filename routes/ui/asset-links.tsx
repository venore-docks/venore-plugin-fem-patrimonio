"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import type { AssetLinkView } from "../../contracts/types";
import { assetHref } from "../../shared/links";
import { LINK_LABEL } from "../../shared/rules/links";
import { addAssetLinkAction, removeAssetLinkAction, type PatrimonioActionResult } from "../actions";
import { FIELD_CLASS } from "./fields";
import { UNDO_TOAST_MS } from "./use-run";
import { formatAssetNumber } from "../../shared/rules/asset-number";

// Vínculos do equipamento com outros do mesmo setor. Desfazer grava direto e oferece "Desfazer" no aviso (que refaz
// o vínculo); nada se apaga: o vínculo desfeito fica guardado com quem desfez.

type Saved = PatrimonioActionResult<unknown>;

export function AssetLinks({ sector, assetId, links, canEdit }: { sector: string; assetId: string; links: AssetLinkView[]; canEdit: boolean }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("part_of");

  function save(action: () => Promise<Saved>, message: string, options: { onDone?: () => void; undo?: () => Promise<Saved> } = {}) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const undo = options.undo;
      toast.success(message, undo ? { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => save(undo, "Desfeito.") } } : undefined);
      options.onDone?.();
      startTransition(() => router.refresh());
    });
  }

  if (links.length === 0 && !canEdit) return null;
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="patrimonio-links">
      <h2 id="patrimonio-links" className="text-sm font-semibold text-foreground">
        Vínculos
      </h2>
      {links.length > 0 ? (
        <ul className="space-y-3 text-sm">
          {links.map((link) => (
            <li key={link.id} className="space-y-0.5">
              <span className="block text-xs text-muted-foreground">{LINK_LABEL[link.relation]}</span>
              <Link href={assetHref(sector, link.other.id)} className="block font-medium text-foreground hover:underline">
                {formatAssetNumber(link.other.assetNumber)} · {link.other.name}
              </Link>
              <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                <span>{[link.other.locationName, link.note].filter(Boolean).join(" · ")}</span>
                {canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    className="min-h-8 hover:underline"
                    onClick={() =>
                      save(() => removeAssetLinkAction({ sector, linkId: link.id }), "Vínculo desfeito.", {
                        // Refaz do mesmo lado: quem "faz parte" continua sendo a parte.
                        undo: () =>
                          link.relation === "has_part"
                            ? addAssetLinkAction({ assetId: link.other.id, otherCode: assetId, kind: "part_of", note: link.note })
                            : addAssetLinkAction({ assetId, otherCode: link.other.assetNumber, kind: link.relation, note: link.note }),
                      })
                    }
                  >
                    Desfazer vínculo
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum vínculo. Use para ligar partes de um conjunto (monitor, fonte, dock) ou equipamentos usados juntos.</p>
      )}
      {canEdit &&
        (adding ? (
          <form
            className="space-y-3 border-t pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              save(() => addAssetLinkAction({ assetId, otherCode: code, kind }), "Vínculo criado.", {
                onDone: () => {
                  setCode("");
                  setAdding(false);
                },
              });
            }}
          >
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Este equipamento</span>
              <select value={kind} onChange={(event) => setKind(event.target.value)} className={FIELD_CLASS}>
                <option value="part_of">faz parte de</option>
                <option value="related">é usado junto com</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Patrimônio ou etiqueta do outro</span>
              <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Etiqueta ou patrimônio" maxLength={40} autoComplete="off" required />
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" size="sm" disabled={busy}>
                Vincular
              </Button>
              <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => setAdding(false)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
            Vincular a outro equipamento
          </Button>
        ))}
    </section>
  );
}
