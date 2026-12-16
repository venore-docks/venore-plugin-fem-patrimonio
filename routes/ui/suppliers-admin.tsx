"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import type { SupplierListItem } from "../../contracts/types";
import { deletePlaceAction, saveSupplierAction, type PatrimonioActionResult } from "../actions";
import { DeleteRecordButton } from "./delete-record-button";
import { UNDO_TOAST_MS } from "./use-run";

// Fornecedores e assistências da instituição: de quem se compra e para onde o equipamento vai em manutenção. Não se
// apagam, são desativados (grava direto e oferece "Desfazer" no aviso).

type Saved = PatrimonioActionResult<unknown>;

function useSave() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  function save(action: () => Promise<Saved>, message: string, options: { onDone?: () => void; undo?: () => Promise<Saved> } = {}) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const undo = options.undo;
      toast.success(message, undo ? { duration: UNDO_TOAST_MS, action: { label: "Desfazer", onClick: () => save(undo, "Desfeito.") } } : undefined);
      options.onDone?.();
      startTransition(() => router.refresh());
    });
  }
  return { busy, save };
}

function SupplierFields({ name, contact, onName, onContact, nameLabel }: { name: string; contact: string; onName: (value: string) => void; onContact: (value: string) => void; nameLabel: string }) {
  return (
    <>
      <label className="min-w-48 flex-1 space-y-1.5 text-sm">
        <span className="block font-medium text-foreground">{nameLabel}</span>
        <Input value={name} onChange={(event) => onName(event.target.value)} placeholder="Ex.: TecnoFix Assistência" maxLength={80} required />
      </label>
      <label className="min-w-48 flex-1 space-y-1.5 text-sm">
        <span className="block font-medium text-foreground">
          Contato <span className="font-normal text-muted-foreground">(opcional)</span>
        </span>
        <Input value={contact} onChange={(event) => onContact(event.target.value)} placeholder="Telefone, e-mail ou pessoa" maxLength={200} />
      </label>
    </>
  );
}

function SupplierRow({ supplier }: { supplier: SupplierListItem }) {
  const { busy, save } = useSave();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(supplier.name);
  const [contact, setContact] = useState(supplier.contact);

  if (editing) {
    return (
      <li className="px-4 py-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save(() => saveSupplierAction({ id: supplier.id, name, contact }), "Fornecedor salvo.", { onDone: () => setEditing(false) });
          }}
        >
          <SupplierFields name={name} contact={contact} onName={setName} onContact={setContact} nameLabel="Nome" />
          <Button type="submit" size="sm" disabled={busy}>
            Salvar
          </Button>
          <button type="button" className="h-8 text-sm text-muted-foreground hover:underline" onClick={() => setEditing(false)}>
            Cancelar
          </button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium text-foreground">{supplier.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{[supplier.contact || "Sem contato", supplier.active ? null : "Desativado"].filter(Boolean).join(" · ")}</span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
        Editar
      </Button>
      <button
        type="button"
        disabled={busy}
        className="text-sm text-muted-foreground hover:underline"
        onClick={() =>
          save(() => saveSupplierAction({ id: supplier.id, name: supplier.name, active: !supplier.active }), supplier.active ? "Fornecedor desativado. O que já aponta para ele continua igual." : "Fornecedor reativado.", {
            undo: () => saveSupplierAction({ id: supplier.id, name: supplier.name, active: supplier.active }),
          })
        }
      >
        {supplier.active ? "Desativar" : "Reativar"}
      </button>
      <DeleteRecordButton what="o fornecedor" name={supplier.name} done="Fornecedor apagado." action={() => deletePlaceAction({ kind: "supplier", id: supplier.id })} />
    </li>
  );
}

export function SuppliersAdmin({ suppliers }: { suppliers: SupplierListItem[] }) {
  const { busy, save } = useSave();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save(() => saveSupplierAction({ name, contact }), "Fornecedor criado.", {
            onDone: () => {
              setName("");
              setContact("");
            },
          });
        }}
      >
        <SupplierFields name={name} contact={contact} onName={setName} onContact={setContact} nameLabel="Novo fornecedor ou assistência" />
        <Button type="submit" disabled={busy}>
          Criar
        </Button>
      </form>
      {suppliers.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {suppliers.map((supplier) => (
            <SupplierRow key={supplier.id} supplier={supplier} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum fornecedor ainda. Eles aparecem no cadastro do equipamento (de quem foi comprado) e ao mandar um equipamento para manutenção.</p>
      )}
    </div>
  );
}
