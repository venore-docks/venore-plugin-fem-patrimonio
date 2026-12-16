"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { CUSTOM_FIELD_TYPES, type CategoryOption, type CustomFieldType } from "../../contracts/types";
import { CUSTOM_LABEL_MAX, CUSTOM_TYPE_LABEL, MAX_CUSTOM_FIELDS } from "../../shared/rules/custom-fields";
import { saveCategoryFieldsAction } from "../actions";
import { FIELD_CLASS } from "./fields";

// Campos a mais de uma categoria (ex.: "Processador" num notebook). O administrador monta a lista; o cadastro do
// equipamento passa a pedir esses campos. Tirar um campo não apaga o que já foi gravado nos equipamentos.

type Draft = { id: number; key?: string; label: string; type: CustomFieldType; required: boolean; options: string };

let nextDraftId = 1;

export function CategoryFieldsEditor({ sector, category, onClose }: { sector: string; category: CategoryOption; onClose: () => void }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    category.customFields.map((field) => ({ id: nextDraftId++, key: field.key, label: field.label, type: field.type, required: field.required, options: field.options.join("\n") })),
  );

  const update = (id: number, patch: Partial<Draft>) => setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));
  const move = (index: number, delta: number) =>
    setDrafts((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });

  function save() {
    startTransition(async () => {
      const result = await saveCategoryFieldsAction({
        sector,
        categoryId: category.id,
        fields: drafts.map((draft) => ({ key: draft.key, label: draft.label, type: draft.type, required: draft.required, options: draft.options.split(/\r?\n/) })),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.data.fields ? `Campos de ${category.name} salvos.` : `${category.name} ficou sem campos extras.`);
      onClose();
      startTransition(() => router.refresh());
    });
  }

  return (
    <div className="space-y-3 border-t px-4 py-3">
      <p className="text-sm text-muted-foreground">Campos que o cadastro de {category.name} pede a mais. Tirar um campo não apaga o que já foi gravado.</p>
      {drafts.length === 0 && <p className="text-sm text-muted-foreground">Nenhum campo extra.</p>}
      <ol className="space-y-3">
        {drafts.map((draft, index) => (
          <li key={draft.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-40 flex-1 space-y-1 text-sm">
                <span className="block font-medium text-foreground">Nome do campo</span>
                <Input value={draft.label} onChange={(event) => update(draft.id, { label: event.target.value })} maxLength={CUSTOM_LABEL_MAX} placeholder="Ex.: Processador" />
              </label>
              <label className="min-w-32 space-y-1 text-sm">
                <span className="block font-medium text-foreground">Tipo</span>
                <select value={draft.type} onChange={(event) => update(draft.id, { type: event.target.value as CustomFieldType })} className={FIELD_CLASS}>
                  {CUSTOM_FIELD_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {CUSTOM_TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex h-8 items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={draft.required} onChange={(event) => update(draft.id, { required: event.target.checked })} className="size-4" />
                Obrigatório
              </label>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir ${draft.label || "campo"}`}>
                  <ArrowUp className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="sm" disabled={index === drafts.length - 1} onClick={() => move(index, 1)} aria-label={`Descer ${draft.label || "campo"}`}>
                  <ArrowDown className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))} aria-label={`Tirar ${draft.label || "campo"}`}>
                  <X className="size-4" />
                </Button>
              </span>
            </div>
            {draft.type === "choice" && (
              <label className="block space-y-1 text-sm">
                <span className="block font-medium text-foreground">Opções (uma por linha)</span>
                <textarea
                  value={draft.options}
                  onChange={(event) => update(draft.id, { options: event.target.value })}
                  rows={3}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-base text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:text-sm"
                  placeholder={"Ex.:\n8 GB\n16 GB"}
                />
              </label>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={drafts.length >= MAX_CUSTOM_FIELDS} onClick={() => setDrafts((current) => [...current, { id: nextDraftId++, label: "", type: "text", required: false, options: "" }])}>
          <Plus className="size-4" />
          Adicionar campo
        </Button>
        <Button type="button" size="sm" disabled={busy} onClick={save}>
          Salvar campos
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
