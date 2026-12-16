"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveLabelLogoAction } from "../actions";

// /admin/patrimonio: a logo da marca do portal entra (ou não) na etiqueta impressa. Grava ao marcar; para voltar atrás,
// é só desmarcar.
export function LabelPrintSettingsAdmin({ labelLogo, hasBrandLogo }: { labelLogo: boolean; hasBrandLogo: boolean }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [checked, setChecked] = useState(labelLogo);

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
        Imprimir a logo da marca do portal na etiqueta
      </label>
      {!hasBrandLogo && <p className="text-sm text-muted-foreground">A marca do portal ainda não tem uma logo própria (Administração › Marca): enquanto não tiver, a etiqueta sai sem logo.</p>}
    </section>
  );
}
