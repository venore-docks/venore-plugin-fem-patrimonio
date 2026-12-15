"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Textarea } from "@venore/plugin-sdk/ui";
import type { LocationOption } from "../../contracts/types";
import { stockHref, stockItemHref } from "../../shared/links";
import { editStockItemAction, registerStockItemAction } from "../actions";
import { FIELD_CLASS, Field } from "./fields";

export type StockItemFormValues = { name: string; code: string; unit: string; locationId: string; minQuantity: string; notes: string };

type Props = {
  sector: string;
  locations: LocationOption[];
  canSeeCosts: boolean;
  /** Correção: o item e os valores atuais. Ausente = cadastro novo. */
  editing?: { itemId: string; values: StockItemFormValues };
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

// Cadastro e correção de um item de estoque. No cadastro, o que já existe na prateleira entra como saldo inicial;
// depois, o saldo só muda por entrada, saída ou ajuste.
export function StockItemForm({ sector, locations, canSeeCosts, editing }: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const values = editing?.values;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fields = {
      name: text(form, "name"),
      code: text(form, "code"),
      unit: text(form, "unit"),
      locationId: text(form, "locationId"),
      minQuantity: text(form, "minQuantity"),
      notes: text(form, "notes"),
    };
    setError(null);
    startTransition(async () => {
      const result = editing
        ? await editStockItemAction({ ...fields, itemId: editing.itemId })
        : await registerStockItemAction({ ...fields, sector, initialQuantity: text(form, "initialQuantity"), unitCost: text(form, "unitCost") });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(editing ? "Item salvo." : "Item cadastrado.");
      router.push(stockItemHref(sector, result.data.itemId));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-lg border bg-card p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome" className="sm:col-span-2">
          <Input name="name" defaultValue={values?.name} placeholder="Ex.: Papel A4 75 g (resma)" maxLength={120} required />
        </Field>
        <Field label="Código" optional hint="O código que vocês já usam: referência, SKU, ISBN.">
          <Input name="code" defaultValue={values?.code} maxLength={40} className="font-mono" />
        </Field>
        <Field label="Unidade" hint="Como se conta: un, cx, resma, kg, exemplar.">
          <Input name="unit" defaultValue={values?.unit ?? "un"} maxLength={12} required />
        </Field>
        <Field label="Onde fica" optional>
          <select name="locationId" defaultValue={values?.locationId ?? ""} className={FIELD_CLASS}>
            <option value="">Sem local</option>
            {locations
              .filter((location) => location.active || location.id === values?.locationId)
              .map((location) => (
                <option key={location.id} value={location.id}>
                  {location.area ? `${location.area} · ${location.name}` : location.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Estoque mínimo" optional hint="Ao chegar nesta quantidade, o item aparece em “No mínimo”.">
          <Input type="number" name="minQuantity" defaultValue={values?.minQuantity} inputMode="numeric" min={0} />
        </Field>
        {!editing && (
          <Field label="Quantidade em estoque hoje" optional hint="Entra como saldo inicial.">
            <Input type="number" name="initialQuantity" inputMode="numeric" min={0} />
          </Field>
        )}
        {!editing && canSeeCosts && (
          <Field label="Custo unitário (R$)" optional>
            <Input name="unitCost" placeholder="0,00" inputMode="decimal" />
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
        <Link href={editing ? stockItemHref(sector, editing.itemId) : stockHref(sector)} className="text-sm text-muted-foreground hover:underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
