"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import type { CategoryOption } from "../../contracts/types";
import { deleteCategoryAction, saveCategoryAction, type PatrimonioActionResult } from "../actions";
import { DeleteRecordButton } from "./delete-record-button";
import { CategoryFieldsEditor } from "./category-fields";

// Gestão do setor: as categorias (os locais, que são da instituição toda, ficam em places-admin.tsx). Nada é apagado (o
// histórico aponta para elas): o que saiu de uso é desativado e deixa de aparecer nas escolhas. Desativar e reativar gravam direto; dá para voltar atrás
// no mesmo botão.

function useSave() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  function save(action: () => Promise<PatrimonioActionResult<{ id: string }>>, message: string, onDone?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(message);
      onDone?.();
      startTransition(() => router.refresh());
    });
  }
  return { busy, save };
}

const LIST_CLASS = "divide-y overflow-hidden rounded-lg border bg-card";
const text = (form: FormData, name: string) => String(form.get(name) ?? "");

function CategoryRow({ sector, lamp, labels, category }: { sector: string; lamp: boolean; labels: boolean; category: CategoryOption }) {
  const [editing, setEditing] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const { busy, save } = useSave();
  const fieldCount = category.customFields.length;

  if (editing) {
    return (
      <li className="px-4 py-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            save(
              () => saveCategoryAction({ sector, id: category.id, name: text(form, "name"), labelPrefix: labels ? text(form, "labelPrefix") : undefined, tracksLampHours: lamp ? form.get("tracksLampHours") === "on" : undefined }),
              "Categoria salva.",
              () => setEditing(false),
            );
          }}
        >
          <label className="min-w-40 flex-1 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Nome</span>
            <Input name="name" defaultValue={category.name} maxLength={60} required />
          </label>
          {labels && (
            <label className="w-32 space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Prefixo da etiqueta</span>
              <Input name="labelPrefix" defaultValue={category.labelPrefix ?? ""} maxLength={3} placeholder="3 letras" autoCapitalize="characters" className="font-mono uppercase" />
            </label>
          )}
          {lamp && (
            <label className="flex h-10 items-center gap-2 text-sm text-foreground">
              <input type="checkbox" name="tracksLampHours" defaultChecked={category.tracksLampHours} className="size-4" />
              Controla horas de lâmpada
            </label>
          )}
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
    <li>
     <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium text-foreground">{category.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[
            labels ? (category.labelPrefix ? `Etiquetas ${category.labelPrefix}` : "Sem prefixo de etiqueta") : null,
            category.tracksLampHours ? "Controla horas de lâmpada" : null,
            fieldCount ? `${fieldCount} ${fieldCount === 1 ? "campo extra" : "campos extras"}: ${category.customFields.map((field) => field.label).join(", ")}` : "Sem campos extras",
            category.active ? null : "Desativada",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
        Editar
      </Button>
      <button type="button" className="text-sm text-muted-foreground hover:underline" aria-expanded={fieldsOpen} onClick={() => setFieldsOpen((open) => !open)}>
        Campos extras
      </button>
      <button
        type="button"
        disabled={busy}
        className="text-sm text-muted-foreground hover:underline"
        onClick={() => save(() => saveCategoryAction({ sector, id: category.id, name: category.name, active: !category.active }), category.active ? "Categoria desativada." : "Categoria reativada.")}
      >
        {category.active ? "Desativar" : "Reativar"}
      </button>
      <DeleteRecordButton what="a categoria" name={category.name} done="Categoria apagada." action={() => deleteCategoryAction({ sector, categoryId: category.id })} />
     </div>
      {fieldsOpen && <CategoryFieldsEditor sector={sector} category={category} onClose={() => setFieldsOpen(false)} />}
    </li>
  );
}

export function CategoriesAdmin({ sector, lamp, labels, categories }: { sector: string; lamp: boolean; labels: boolean; categories: CategoryOption[] }) {
  const { busy, save } = useSave();
  return (
    <section className="space-y-3" aria-labelledby="patrimonio-admin-categories">
      <div className="space-y-1">
        <h2 id="patrimonio-admin-categories" className="text-lg font-semibold tracking-tight text-foreground">
          Categorias
        </h2>
        <p className="text-sm text-muted-foreground">
          Os tipos de equipamento deste setor.
          {labels ? " O prefixo são as 3 letras que começam o código das etiquetas da categoria (com PRJ, saem PRJ AAA, PRJ AAC…): único na instituição e fixo depois do primeiro lote." : ""}
          {lamp ? " A categoria que controla horas de lâmpada ganha esses campos na ficha e na intervenção." : ""}
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const element = event.currentTarget;
          const form = new FormData(element);
          save(() => saveCategoryAction({ sector, name: text(form, "name"), labelPrefix: labels ? text(form, "labelPrefix") : undefined, tracksLampHours: form.get("tracksLampHours") === "on" }), "Categoria criada.", () => element.reset());
        }}
      >
        <label className="min-w-40 flex-1 space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Nova categoria</span>
          <Input name="name" placeholder="Ex.: Projetor" maxLength={60} required />
        </label>
        {labels && (
          <label className="w-32 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Prefixo da etiqueta</span>
            <Input name="labelPrefix" maxLength={3} placeholder="3 letras" autoCapitalize="characters" className="font-mono uppercase" />
          </label>
        )}
        {lamp && (
          <label className="flex h-10 items-center gap-2 text-sm text-foreground">
            <input type="checkbox" name="tracksLampHours" className="size-4" />
            Controla horas de lâmpada
          </label>
        )}
        <Button type="submit" variant="outline" disabled={busy}>
          Adicionar
        </Button>
      </form>
      {categories.length > 0 ? (
        <ul className={LIST_CLASS}>
          {categories.map((category) => (
            <CategoryRow key={category.id} sector={sector} lamp={lamp} labels={labels} category={category} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhuma categoria ainda. O cadastro de equipamentos precisa de pelo menos uma.</p>
      )}
    </section>
  );
}
