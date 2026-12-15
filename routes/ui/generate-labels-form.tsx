"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { batchHref } from "../../shared/links";
import { MAX_LABELS_PER_BATCH } from "../../shared/rules/labels";
import { generateLabelsAction } from "../actions";

// Gera um lote de etiquetas livres e abre a folha dele.
export function GenerateLabelsForm({ sector }: { sector: string }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState("24");
  const [busy, startTransition] = useTransition();

  function generate(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await generateLabelsAction({ sector, quantity });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Lote ${result.data.batchId} gerado com ${result.data.codes.length} etiquetas.`);
      router.push(batchHref(sector, result.data.batchId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={generate} className="flex flex-wrap items-end gap-3">
      <label className="space-y-1.5 text-sm">
        <span className="block font-medium text-foreground">Quantas etiquetas</span>
        <Input type="number" value={quantity} onChange={(event) => setQuantity(event.target.value)} min={1} max={MAX_LABELS_PER_BATCH} inputMode="numeric" className="w-28" required />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? "Gerando…" : "Gerar lote"}
      </Button>
    </form>
  );
}
