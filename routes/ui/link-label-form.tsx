"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { assetHref } from "../../shared/links";
import { linkLabelAction } from "../actions";
import { FIELD_CLASS, Field } from "./fields";

// Etiqueta livre num equipamento que já estava cadastrado sem etiqueta.
export function LinkLabelForm({ sector, labelCode, assets }: { sector: string; labelCode: string; assets: { id: string; label: string }[] }) {
  const router = useRouter();
  const [assetId, setAssetId] = useState("");
  const [busy, startTransition] = useTransition();

  function link(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await linkLabelAction({ assetId, labelCode });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Etiqueta ligada ao equipamento.");
      router.push(assetHref(sector, result.data.assetId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={link} className="space-y-4">
      <Field label="Equipamento sem etiqueta">
        <select value={assetId} onChange={(event) => setAssetId(event.target.value)} className={FIELD_CLASS} required>
          <option value="">Escolha…</option>
          {assets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.label}
            </option>
          ))}
        </select>
      </Field>
      <Button type="submit" variant="outline" disabled={busy || !assetId}>
        Usar esta etiqueta nele
      </Button>
    </form>
  );
}
