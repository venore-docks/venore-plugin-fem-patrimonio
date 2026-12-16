"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { BADGE_TONES, BADGE_TONE_LABEL, isBadgeTone, type BadgeSettings, type BadgeTone } from "../../shared/rules/badges";
import { saveBadgeSettingsAction } from "../actions";
import { FIELD_CLASS } from "./fields";
import { AssetNumberBadge, LabelBadge } from "../views/code-badge";

// /admin/patrimonio: a cor do selo da etiqueta e a do número de patrimônio nas listas e na ficha do equipamento.

function ToneSelect({ id, label, value, onChange }: { id: string; label: string; value: BadgeTone; onChange: (tone: BadgeTone) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => isBadgeTone(event.target.value) && onChange(event.target.value)} className={FIELD_CLASS}>
        {BADGE_TONES.map((tone) => (
          <option key={tone} value={tone}>
            {BADGE_TONE_LABEL[tone]}
          </option>
        ))}
      </select>
    </div>
  );
}

export function BadgeSettingsAdmin({ settings }: { settings: BadgeSettings }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [labelTone, setLabelTone] = useState(settings.labelTone);
  const [assetNumberTone, setAssetNumberTone] = useState(settings.assetNumberTone);
  const draft: BadgeSettings = { labelTone, assetNumberTone };
  const changed = labelTone !== settings.labelTone || assetNumberTone !== settings.assetNumberTone;

  function save() {
    startTransition(async () => {
      const result = await saveBadgeSettingsAction(draft);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Cores salvas.");
      startTransition(() => router.refresh());
    });
  }

  return (
    <section className="space-y-3" aria-labelledby="patrimonio-badges">
      <div className="space-y-1">
        <h2 id="patrimonio-badges" className="text-lg font-semibold tracking-tight text-foreground">
          Códigos do equipamento
        </h2>
        <p className="text-sm text-muted-foreground">A etiqueta e o número de patrimônio aparecem como selos nas listas e na ficha. A etiqueta é o código que o atendimento usa; escolha a cor de cada um.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ToneSelect id="badge-label" label="Selo da etiqueta" value={labelTone} onChange={setLabelTone} />
        <ToneSelect id="badge-number" label="Selo do número de patrimônio" value={assetNumberTone} onChange={setAssetNumberTone} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">Prévia</span>
        <LabelBadge code="EVCDP3" settings={draft} />
        <AssetNumberBadge value="004512" settings={draft} />
      </div>
      <Button type="button" onClick={save} disabled={busy || !changed}>
        {busy ? "Salvando…" : "Salvar cores"}
      </Button>
    </section>
  );
}
