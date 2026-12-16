"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Textarea } from "@venore/plugin-sdk/ui";
import { PersonPicker } from "./person-picker";
import { ACTIVE_STATUSES, STATUS_LABEL, type CategoryOption, type CustomFieldDef, type LocationOption, type SupplierOption, type TeamOption } from "../../contracts/types";
import { assetHref, assetsHref } from "../../shared/links";
import { formatAssetNumber } from "../../shared/rules/asset-number";
import { formatLabelCode } from "../../shared/rules/labels";
import { editAssetAction, registerAssetAction } from "../actions";
import { FIELD_CLASS, Field } from "./fields";
import { Notice } from "../views/shared";

export type AssetFormValues = {
  assetNumber: string;
  legacyTag: string;
  categoryId: string;
  brand: string;
  model: string;
  serial: string;
  custodianName: string;
  responsibleEmail: string;
  /** Nome de quem já é o responsável (só para mostrar; o que vale é o e-mail). */
  responsibleName?: string;
  teamId: string;
  customValues: Record<string, string>;
  purchaseSupplierId: string;
  invoiceNumber: string;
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
  /** Equipes da instituição (responsável pelo equipamento). */
  teams: TeamOption[];
  /** Fornecedores da instituição (de quem o equipamento foi comprado). */
  suppliers: SupplierOption[];
  canSeeCosts: boolean;
  /** Correção: o equipamento e os valores atuais. Ausente = cadastro novo. */
  editing?: { assetId: string; values: AssetFormValues; labelCode: string | null };
  /** Cadastro a partir de uma etiqueta lida. */
  scannedLabel?: string | null;
  /** O setor usa etiquetas: o formulário oferece o campo do código. */
  askLabel?: boolean;
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const CUSTOM_PREFIX = "custom.";

/** Um campo a mais da categoria, no tipo certo. O valor vai com o nome "custom.<chave>". */
function CustomField({ field, value }: { field: CustomFieldDef; value: string | undefined }) {
  const name = `${CUSTOM_PREFIX}${field.key}`;
  return (
    <Field label={field.label} optional={!field.required}>
      {field.type === "choice" ? (
        <select name={name} defaultValue={value ?? ""} className={FIELD_CLASS} required={field.required}>
          <option value="">Escolha…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : field.type === "date" ? (
        <Input type="date" name={name} defaultValue={value} required={field.required} />
      ) : field.type === "number" ? (
        <Input name={name} defaultValue={value?.replace(".", ",")} inputMode="decimal" required={field.required} />
      ) : (
        <Input name={name} defaultValue={value} maxLength={200} required={field.required} />
      )}
    </Field>
  );
}

// Cadastro e correção usam o mesmo formulário. Dá para preencher em pé, na sala, logo depois de colar a etiqueta.
export function AssetForm({ sector, categories, locations, teams, suppliers, canSeeCosts, askLabel: labelsOn = true, editing, scannedLabel }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  // Etiqueta lida: a categoria já vem escolhida pelo prefixo do código (o servidor confere pelo lote da etiqueta).
  const scannedCategory = scannedLabel ? categories.find((category) => category.labelPrefix && scannedLabel.startsWith(category.labelPrefix)) : undefined;
  const [categoryId, setCategoryId] = useState(editing?.values.categoryId ?? scannedCategory?.id ?? "");
  const [responsibleEmail, setResponsibleEmail] = useState(editing?.values.responsibleEmail ?? "");
  const [error, setError] = useState<string | null>(null);
  const values = editing?.values;
  const selectedCategory = categories.find((category) => category.id === categoryId);
  const tracksLampHours = selectedCategory?.tracksLampHours ?? false;
  const customFields = selectedCategory?.customFields ?? [];
  const askLabel = labelsOn && !scannedLabel;
  const currentLabel = editing?.labelCode ?? null;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = {
      assetNumber: text(form, "assetNumber"),
      legacyTag: text(form, "legacyTag"),
      categoryId,
      brand: text(form, "brand"),
      model: text(form, "model"),
      serial: text(form, "serial"),
      custodianName: text(form, "custodianName"),
      responsibleEmail: text(form, "responsibleEmail"),
      teamId: text(form, "teamId"),
      customValues: Object.fromEntries(customFields.map((field) => [field.key, text(form, `${CUSTOM_PREFIX}${field.key}`)])),
      purchaseSupplierId: text(form, "purchaseSupplierId"),
      invoiceNumber: text(form, "invoiceNumber"),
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
      toast.success(editing ? "Cadastro salvo. A mudança ficou no histórico." : "Equipamento cadastrado.");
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
        <Field label="Número de patrimônio" hint="Os 6 dígitos da plaqueta (000 000).">
          <Input name="assetNumber" defaultValue={formatAssetNumber(values?.assetNumber)} placeholder="Ex.: 004 512" inputMode="numeric" autoComplete="off" maxLength={40} className="font-mono" required />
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
                    {location.label}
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
        <Field label="Etiqueta patrimonial antiga" optional hint="O código da etiqueta sem QR que já estava colada no bem. Digitado em Ler etiqueta, abre esta ficha.">
          <Input name="legacyTag" defaultValue={values?.legacyTag} maxLength={30} inputMode="text" autoCapitalize="characters" spellCheck={false} className="font-mono" />
        </Field>
        <Field label="Número de série" optional>
          <Input name="serial" defaultValue={values?.serial} maxLength={80} className="font-mono" />
        </Field>
        <Field label="Responsável" optional hint="E-mail da conta da pessoa no portal. Ela vê o equipamento em Meus equipamentos.">
          <PersonPicker name="responsibleEmail" value={responsibleEmail} onChange={setResponsibleEmail} initialName={values?.responsibleName || null} label="Responsável pelo equipamento" />
        </Field>
        {/* Equipes saíram de uso (quem atua no equipamento é a pessoa do setor). O campo só aparece para o equipamento que
            ainda tem uma equipe gravada, para poder tirá-la. */}
        {values?.teamId && (
          <Field label="Equipe responsável" optional hint="Equipes não são mais usadas: escolha Nenhuma para tirar.">
            <select name="teamId" defaultValue={values.teamId} className={FIELD_CLASS}>
              <option value="">Nenhuma</option>
              {teams
                .filter((team) => team.id === values.teamId)
                .map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field label="Quem usa" optional hint="Texto livre, para quem não tem conta no portal.">
          <Input name="custodianName" defaultValue={values?.custodianName} placeholder="Quem usa no dia a dia" maxLength={80} />
        </Field>
        <Field label="Data de aquisição" optional>
          <Input type="date" name="acquiredOn" defaultValue={values?.acquiredOn} />
        </Field>
        <Field label="Fornecedor" optional hint="De quem foi comprado.">
          <select name="purchaseSupplierId" defaultValue={values?.purchaseSupplierId ?? ""} className={FIELD_CLASS}>
            <option value="">Não informado</option>
            {suppliers
              .filter((supplier) => supplier.active || supplier.id === values?.purchaseSupplierId)
              .map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Nota fiscal" optional>
          <Input name="invoiceNumber" defaultValue={values?.invoiceNumber} placeholder="Número da nota" maxLength={40} />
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
        {customFields.map((field) => (
          <CustomField key={`${categoryId}-${field.key}`} field={field} value={values?.customValues[field.key]} />
        ))}
        {askLabel && (
          <Field
            label="Etiqueta"
            optional
            hint={currentLabel ? "Para trocar, digite o código de uma etiqueta livre do setor. A atual volta a ficar livre e a troca fica no histórico." : "Só se já colou uma etiqueta livre."}
          >
            <Input name="labelCode" defaultValue={formatLabelCode(currentLabel)} placeholder="Código da etiqueta colada" autoCapitalize="characters" autoComplete="off" maxLength={12} className="font-mono uppercase" />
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
          {busy ? "Salvando…" : editing ? "Salvar" : "Cadastrar"}
        </Button>
        <Link href={editing ? assetHref(sector, editing.assetId) : assetsHref(sector)} className="text-sm text-muted-foreground hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
