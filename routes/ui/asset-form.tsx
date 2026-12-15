"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Textarea } from "@venore/plugin-sdk/ui";
import { ACTIVE_STATUSES, STATUS_LABEL, type CategoryOption, type LocationOption } from "../../contracts/types";
import { assetHref, assetsHref } from "../../shared/links";
import { formatLabelCode } from "../../shared/rules/labels";
import { editAssetAction, registerAssetAction } from "../actions";
import { FIELD_CLASS, Field } from "./fields";
import { Notice } from "../views/shared";

export type AssetFormValues = {
  assetNumber: string;
  categoryId: string;
  brand: string;
  model: string;
  serial: string;
  custodianName: string;
  acquiredOn: string;
  warrantyUntil: string;
  purchasePrice: string;
  lampHours: string;
  lampLifeHours: string;
  notes: string;
};

type Props = {
  /** Endereço do setor. */
  sector: string;
  categories: CategoryOption[];
  /** Só no cadastro: local e situação iniciais (depois, mudam pela ficha, com registro próprio). */
  locations: LocationOption[];
  canSeeCosts: boolean;
  /** Correção: o equipamento e os valores atuais. Ausente = cadastro novo. */
  editing?: { assetId: string; values: AssetFormValues; hasLabel: boolean };
  /** Cadastro a partir de uma etiqueta lida. */
  scannedLabel?: string | null;
  /** O setor usa etiquetas: o formulário oferece o campo do código. */
  askLabel?: boolean;
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

// Cadastro e correção usam o mesmo formulário. Dá para preencher em pé, na sala, logo depois de colar a etiqueta.
export function AssetForm({ sector, categories, locations, canSeeCosts, askLabel: labelsOn = true, editing, scannedLabel }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [categoryId, setCategoryId] = useState(editing?.values.categoryId ?? "");
  const [error, setError] = useState<string | null>(null);
  const values = editing?.values;
  const tracksLampHours = categories.find((category) => category.id === categoryId)?.tracksLampHours ?? false;
  const askLabel = labelsOn && !scannedLabel && !editing?.hasLabel;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = {
      assetNumber: text(form, "assetNumber"),
      categoryId,
      brand: text(form, "brand"),
      model: text(form, "model"),
      serial: text(form, "serial"),
      custodianName: text(form, "custodianName"),
      acquiredOn: text(form, "acquiredOn"),
      warrantyUntil: text(form, "warrantyUntil"),
      purchasePrice: text(form, "purchasePrice"),
      lampHours: text(form, "lampHours"),
      lampLifeHours: text(form, "lampLifeHours"),
      notes: text(form, "notes"),
      labelCode: scannedLabel ?? text(form, "labelCode"),
    };
    setError(null);
    startTransition(async () => {
      const result = editing
        ? await editAssetAction({ ...fields, assetId: editing.assetId })
        : await registerAssetAction({ ...fields, sector, locationId: text(form, "locationId"), status: text(form, "status") });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(editing ? "Cadastro corrigido. A mudança ficou no histórico." : "Equipamento cadastrado.");
      router.push(assetHref(sector, result.data.assetId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-4 sm:p-6">
      {scannedLabel && (
        <Notice>
          Etiqueta <b className="font-mono">{formatLabelCode(scannedLabel)}</b> lida agora. Ela fica ligada a este equipamento.
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Número de patrimônio">
          <Input name="assetNumber" defaultValue={values?.assetNumber} placeholder="Ex.: PAT-0702" autoCapitalize="characters" maxLength={40} required />
        </Field>
        <Field label="Categoria">
          <select name="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={FIELD_CLASS} required>
            <option value="">Escolha…</option>
            {categories
              .filter((category) => category.active || category.id === values?.categoryId)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Marca">
          <Input name="brand" defaultValue={values?.brand} placeholder="Ex.: Epson" maxLength={60} required />
        </Field>
        <Field label="Modelo">
          <Input name="model" defaultValue={values?.model} placeholder="Ex.: PowerLite X49" maxLength={80} required />
        </Field>
        {!editing && (
          <Field label="Local">
            <select name="locationId" defaultValue="" className={FIELD_CLASS} required>
              <option value="">Escolha…</option>
              {locations
                .filter((location) => location.active)
                .map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.area ? `${location.area} · ${location.name}` : location.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {!editing && (
          <Field label="Situação">
            <select name="status" defaultValue="in_use" className={FIELD_CLASS}>
              {ACTIVE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Número de série" optional>
          <Input name="serial" defaultValue={values?.serial} maxLength={80} className="font-mono" />
        </Field>
        <Field label="Responsável" optional>
          <Input name="custodianName" defaultValue={values?.custodianName} placeholder="Quem usa no dia a dia" maxLength={80} />
        </Field>
        <Field label="Data de aquisição" optional>
          <Input type="date" name="acquiredOn" defaultValue={values?.acquiredOn} />
        </Field>
        <Field label="Garantia até" optional>
          <Input type="date" name="warrantyUntil" defaultValue={values?.warrantyUntil} />
        </Field>
        {canSeeCosts && (
          <Field label="Valor pago (R$)" optional>
            <Input name="purchasePrice" defaultValue={values?.purchasePrice} placeholder="0,00" inputMode="decimal" />
          </Field>
        )}
        {tracksLampHours && (
          <>
            <Field label="Horas de lâmpada" optional hint="Está no menu do projetor.">
              <Input type="number" name="lampHours" defaultValue={values?.lampHours} inputMode="numeric" min={0} />
            </Field>
            <Field label="Vida útil da lâmpada (h)" optional>
              <Input type="number" name="lampLifeHours" defaultValue={values?.lampLifeHours} placeholder="3500" inputMode="numeric" min={1} />
            </Field>
          </>
        )}
        {askLabel && (
          <Field label="Etiqueta" optional hint="Só se já colou uma etiqueta livre.">
            <Input name="labelCode" placeholder="Código da etiqueta colada" autoCapitalize="characters" autoComplete="off" maxLength={12} className="font-mono uppercase" />
          </Field>
        )}
      </div>
      <Field label="Observações" optional>
        <Textarea name="notes" defaultValue={values?.notes} rows={3} maxLength={1000} />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Salvando…" : editing ? "Salvar correção" : "Cadastrar"}
        </Button>
        <Link href={editing ? assetHref(sector, editing.assetId) : assetsHref(sector)} className="text-sm text-muted-foreground hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
