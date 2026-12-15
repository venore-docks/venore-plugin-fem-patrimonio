"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Textarea } from "@venore/plugin-sdk/ui";
import { ACTIVE_STATUSES, INTERVENTION_LABEL, INTERVENTION_TYPES, STATUS_LABEL } from "../../contracts/types";
import { assetHref } from "../../shared/links";
import { registerInterventionAction, reverseAssetEventAction } from "../actions";
import { ChoiceGroup, Field } from "./fields";
import { UNDO_TOAST_MS } from "./use-run";

type Props = { sector: string; assetId: string; tracksLampHours: boolean; lampHours: number | null; canSeeCosts: boolean };

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

// O que foi feito no equipamento. Grava direto e volta para a ficha, com "Desfazer" no aviso.
export function InterventionForm({ sector, assetId, tracksLampHours, lampHours, canSeeCosts }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function undo(eventId: string) {
    startTransition(async () => {
      const result = await reverseAssetEventAction({ eventId, reason: "Desfeito logo depois do registro" });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Desfeito. O estorno ficou no histórico.");
      router.refresh();
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await registerInterventionAction({
        assetId,
        type: text(form, "type"),
        description: text(form, "description"),
        statusAfter: text(form, "statusAfter"),
        lampHours: text(form, "lampHours"),
        labor: text(form, "labor"),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const eventId = result.data.eventId;
      toast.success("Intervenção registrada.", { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => undo(eventId) } });
      router.push(assetHref(sector, assetId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-4 sm:p-6">
      <ChoiceGroup legend="Tipo" name="type" required options={INTERVENTION_TYPES.map((type) => ({ value: type, label: INTERVENTION_LABEL[type] }))} />
      <Field label="O que foi feito">
        <Textarea name="description" rows={4} maxLength={1000} required placeholder="Ex.: lâmpada queimada; trocada pela do estoque. Testado por 20 minutos." />
      </Field>
      <ChoiceGroup
        legend="Como ficou o equipamento"
        name="statusAfter"
        defaultValue="in_use"
        options={ACTIVE_STATUSES.map((option) => ({ value: option, label: STATUS_LABEL[option] }))}
      />
      {tracksLampHours && (
        <Field label="Horas da lâmpada agora" optional hint="Trocou a lâmpada? Informe 0. Em branco, as horas ficam como estão.">
          <Input type="number" name="lampHours" placeholder={lampHours === null ? "" : String(lampHours)} inputMode="numeric" min={0} />
        </Field>
      )}
      {canSeeCosts && (
        <Field label="Mão de obra (R$)" optional hint="Serviço de terceiro, por exemplo.">
          <Input name="labor" placeholder="0,00" inputMode="decimal" />
        </Field>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Registrando…" : "Registrar intervenção"}
        </Button>
        <Link href={assetHref(sector, assetId)} className="text-sm text-muted-foreground hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
