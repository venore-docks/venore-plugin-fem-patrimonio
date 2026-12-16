"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, MediaPickerField, type PickableMedia } from "@venore/plugin-sdk/ui";
import { saveLabelLogoAction, saveLabelLogoMediaAction } from "../actions";

// /admin/patrimonio: a logo da etiqueta impressa. A imagem é enviada (ou escolhida) na biblioteca de mídia do core;
// sem imagem, vale a logo da marca do portal. A caixa liga e desliga a logo sem perder a imagem.
export function LabelPrintSettingsAdmin({ labelLogo, media, hasBrandLogo }: { labelLogo: boolean; media: PickableMedia | null; hasBrandLogo: boolean }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [checked, setChecked] = useState(labelLogo);
  const [current, setCurrent] = useState<PickableMedia | null>(media);

  function toggle(next: boolean) {
    setChecked(next);
    startTransition(async () => {
      const result = await saveLabelLogoAction({ labelLogo: next });
      if (!result.ok) {
        setChecked(!next);
        toast.error(result.error);
        return;
      }
      toast.success(next ? "A etiqueta sai com a logo." : "A etiqueta sai sem a logo.");
      startTransition(() => router.refresh());
    });
  }

  function choose(next: PickableMedia | null) {
    const previous = current;
    setCurrent(next);
    startTransition(async () => {
      const result = await saveLabelLogoMediaAction({ mediaId: next?.id ?? null });
      if (!result.ok) {
        setCurrent(previous);
        toast.error(result.error);
        return;
      }
      toast.success(next ? "Logo da etiqueta salva." : "A etiqueta volta a usar a logo da marca do portal.");
      startTransition(() => router.refresh());
    });
  }

  return (
    <section className="space-y-3" aria-labelledby="patrimonio-label-print">
      <div className="space-y-1">
        <h2 id="patrimonio-label-print" className="text-lg font-semibold tracking-tight text-foreground">
          Etiqueta impressa
        </h2>
        <p className="text-sm text-muted-foreground">A etiqueta leva o QR, o código, o setor e o número de patrimônio. O prefixo do código é definido em cada categoria, pelo administrador do setor.</p>
      </div>
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={checked} disabled={busy} onChange={(event) => toggle(event.target.checked)} className="size-4" />
        Imprimir a logo na etiqueta
      </label>
      {checked && (
        <div className="space-y-2">
          {current ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.url} alt="Logo da etiqueta" className="h-12 max-w-40 rounded border border-border bg-background object-contain p-1" />
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => choose(null)}>
                Tirar e usar a logo da marca
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {hasBrandLogo
                ? "Sem imagem enviada, a etiqueta usa a logo da marca do portal."
                : "Sem imagem enviada e sem logo própria na marca do portal (Administração › Marca), a etiqueta sai sem logo."}
            </p>
          )}
          <MediaPickerField key={current?.id ?? "vazio"} name="labelLogoMediaId" label="Logo da etiqueta (prefira PNG ou SVG em preto, fundo transparente)" initialMedia={current} onSelect={(picked) => picked && picked.id !== current?.id && choose(picked)} />
        </div>
      )}
    </section>
  );
}
