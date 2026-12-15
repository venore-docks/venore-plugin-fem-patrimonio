"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { editStockItemHref } from "../../shared/links";
import { editStockItemAction, moveStockAction } from "../actions";
import { Field } from "./fields";
import type { StockItemFormValues } from "./stock-item-form";
import { useRun } from "./use-run";

type Kind = "out" | "in" | "adjust";

type Props = {
  sector: string;
  itemId: string;
  unit: string;
  quantity: number;
  active: boolean;
  /** Os campos atuais do item, para desativar/reativar sem mudar o resto. */
  values: StockItemFormValues;
  canMove: boolean;
  canEdit: boolean;
  canSeeCosts: boolean;
};

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

// Movimentar o item: saída (a mais comum, por isso é a ação principal), entrada e ajuste de contagem. Grava direto e
// oferece "Desfazer" no aviso (um estorno). Corrigir o cadastro e desativar ficam junto, como caminhos secundários.
export function StockMovementForm({ sector, itemId, unit, quantity, active, values, canMove, canEdit, canSeeCosts }: Props) {
  const [panel, setPanel] = useState<Kind | null>(null);
  const { busy, run } = useRun();
  if (!canMove && !canEdit) return null;
  const toggle = (next: Kind) => setPanel(panel === next ? null : next);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!panel) return;
    const form = new FormData(event.currentTarget);
    run(() => moveStockAction({ itemId, type: panel, quantity: text(form, "quantity"), unitCost: text(form, "unitCost"), counterpart: text(form, "counterpart"), note: text(form, "note") }), {
      message: (data) => `Registrado. Estoque: ${data.balance} ${unit}.`,
      undoMovementId: (data) => data.movementId,
      onDone: () => setPanel(null),
    });
  }

  function setActive(next: boolean) {
    run(() => editStockItemAction({ ...values, itemId, active: next }), { message: next ? "Item reativado." : "Item desativado." });
  }

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center gap-2">
        {canMove && active && (
          <>
            <Button type="button" size="sm" onClick={() => toggle("out")} aria-expanded={panel === "out"} disabled={quantity === 0}>
              Registrar saída
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => toggle("in")} aria-expanded={panel === "in"}>
              Registrar entrada
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => toggle("adjust")} aria-expanded={panel === "adjust"}>
              Ajustar contagem
            </Button>
          </>
        )}
        {canEdit && (
          <>
            <Link href={editStockItemHref(sector, itemId)} className="px-1 text-sm text-muted-foreground hover:underline">
              Corrigir cadastro
            </Link>
            <button type="button" disabled={busy} className="px-1 text-sm text-muted-foreground hover:underline" onClick={() => setActive(!active)}>
              {active ? "Desativar" : "Reativar"}
            </button>
          </>
        )}
      </div>

      {panel && (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={panel === "adjust" ? `Quantidade contada (${unit})` : `Quantidade (${unit})`} hint={panel === "adjust" ? `O sistema tem ${quantity}. Informe o que há de fato na prateleira.` : undefined}>
              <Input type="number" name="quantity" inputMode="numeric" min={panel === "adjust" ? 0 : 1} max={panel === "out" ? quantity : undefined} required autoFocus />
            </Field>
            {panel === "out" && (
              <Field label="Para quem ou para onde">
                <Input name="counterpart" placeholder="Ex.: Secretaria, Prof. Ana, Livraria X" maxLength={120} required />
              </Field>
            )}
            {panel === "in" && (
              <Field label="Origem" optional>
                <Input name="counterpart" placeholder="Ex.: fornecedor, gráfica, nota 1234" maxLength={120} />
              </Field>
            )}
            {panel === "in" && canSeeCosts && (
              <Field label="Custo unitário (R$)" optional>
                <Input name="unitCost" placeholder="0,00" inputMode="decimal" />
              </Field>
            )}
          </div>
          <Field label={panel === "adjust" ? "Motivo" : "Observação"} optional={panel !== "adjust"}>
            <Input name="note" placeholder={panel === "adjust" ? "Ex.: inventário de dezembro; 2 unidades danificadas" : ""} maxLength={200} required={panel === "adjust"} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              {panel === "out" ? "Registrar saída" : panel === "in" ? "Registrar entrada" : "Registrar ajuste"}
            </Button>
            <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => setPanel(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
