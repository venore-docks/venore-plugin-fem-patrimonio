"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { batchHref } from "../../shared/links";
import { MAX_LABELS_PER_BATCH, formatLabelCode } from "../../shared/rules/labels";
import { generateLabelsAction } from "../actions";
import { FIELD_CLASS } from "./fields";

// Gera um lote de etiquetas livres de uma categoria e abre a folha dele. O código é o prefixo da categoria e a
// sequência, continuando do último lote.
export function GenerateLabelsForm({ sector, categories }: { sector: string; categories: { id: string; name: string; labelPrefix: string }[] }) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [quantity, setQuantity] = useState("24");
  const [busy, startTransition] = useTransition();

  function generate(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await generateLabelsAction({ sector, categoryId, quantity });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { codes, batchId } = result.data;
      toast.success(`Lote ${batchId} gerado: ${formatLabelCode(codes[0])}${codes.length > 1 ? ` a ${formatLabelCode(codes[codes.length - 1])}` : ""}.`);
      router.push(batchHref(sector, batchId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={generate} className="flex flex-wrap items-end gap-3">
      <label className="min-w-48 flex-1 space-y-1.5 text-sm">
        <span className="block font-medium text-foreground">Categoria</span>
        <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={FIELD_CLASS} required>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name} ({category.labelPrefix})
            </option>
          ))}
        </select>
      </label>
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
