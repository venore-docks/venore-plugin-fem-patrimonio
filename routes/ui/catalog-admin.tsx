"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import type { CategoryOption, LocationOption } from "../../contracts/types";
import { saveCategoryAction, saveLocationAction, type PatrimonioActionResult } from "../actions";

// Gestão do setor: locais (da instituição toda) e categorias (do setor). Nada é apagado (o histórico aponta para eles): o que
// saiu de uso é desativado e deixa de aparecer nas escolhas. Desativar e reativar gravam direto; dá para voltar atrás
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

function LocationRow({ sector, location }: { sector: string; location: LocationOption }) {
  const [editing, setEditing] = useState(false);
  const { busy, save } = useSave();

  if (editing) {
    return (
      <li className="px-4 py-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            save(() => saveLocationAction({ sector, id: location.id, name: text(form, "name"), area: text(form, "area") }), "Local salvo.", () => setEditing(false));
          }}
        >
          <label className="min-w-40 flex-1 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Nome</span>
            <Input name="name" defaultValue={location.name} maxLength={80} required />
          </label>
          <label className="min-w-32 flex-1 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Bloco ou área</span>
            <Input name="area" defaultValue={location.area} maxLength={60} />
          </label>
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
    <li className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium text-foreground">{location.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{[location.area, location.active ? null : "Desativado"].filter(Boolean).join(" · ") || "Sem bloco"}</span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
        Editar
      </Button>
      <button
        type="button"
        disabled={busy}
        className="text-sm text-muted-foreground hover:underline"
        onClick={() => save(() => saveLocationAction({ sector, id: location.id, name: location.name, area: location.area, active: !location.active }), location.active ? "Local desativado." : "Local reativado.")}
      >
        {location.active ? "Desativar" : "Reativar"}
      </button>
    </li>
  );
}

function CategoryRow({ sector, lamp, category }: { sector: string; lamp: boolean; category: CategoryOption }) {
  const [editing, setEditing] = useState(false);
  const { busy, save } = useSave();

  if (editing) {
    return (
      <li className="px-4 py-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            save(() => saveCategoryAction({ sector, id: category.id, name: text(form, "name"), tracksLampHours: lamp ? form.get("tracksLampHours") === "on" : undefined }), "Categoria salva.", () => setEditing(false));
          }}
        >
          <label className="min-w-40 flex-1 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Nome</span>
            <Input name="name" defaultValue={category.name} maxLength={60} required />
          </label>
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
    <li className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium text-foreground">{category.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[category.tracksLampHours ? "Controla horas de lâmpada" : null, category.active ? null : "Desativada"].filter(Boolean).join(" · ") || "Sem campos extras"}
        </span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
        Editar
      </Button>
      <button
        type="button"
        disabled={busy}
        className="text-sm text-muted-foreground hover:underline"
        onClick={() => save(() => saveCategoryAction({ sector, id: category.id, name: category.name, active: !category.active }), category.active ? "Categoria desativada." : "Categoria reativada.")}
      >
        {category.active ? "Desativar" : "Reativar"}
      </button>
    </li>
  );
}

export function LocationsAdmin({ sector, locations }: { sector: string; locations: LocationOption[] }) {
  const { busy, save } = useSave();
  return (
    <section className="space-y-3" aria-labelledby="patrimonio-admin-locations">
      <div className="space-y-1">
        <h2 id="patrimonio-admin-locations" className="text-lg font-semibold tracking-tight text-foreground">
          Locais
        </h2>
        <p className="text-sm text-muted-foreground">Salas, laboratórios e depósitos. A lista é uma só para a instituição: o que você muda aqui vale para todos os setores.</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const element = event.currentTarget;
          const form = new FormData(element);
          save(() => saveLocationAction({ sector, name: text(form, "name"), area: text(form, "area") }), "Local criado.", () => element.reset());
        }}
      >
        <label className="min-w-40 flex-1 space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Novo local</span>
          <Input name="name" placeholder="Ex.: Sala 101" maxLength={80} required />
        </label>
        <label className="min-w-32 flex-1 space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Bloco ou área</span>
          <Input name="area" placeholder="Ex.: Bloco A" maxLength={60} />
        </label>
        <Button type="submit" variant="outline" disabled={busy}>
          Adicionar
        </Button>
      </form>
      {locations.length > 0 ? (
        <ul className={LIST_CLASS}>
          {locations.map((location) => (
            <LocationRow key={location.id} sector={sector} location={location} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum local ainda. O cadastro de equipamentos precisa de pelo menos um.</p>
      )}
    </section>
  );
}

export function CategoriesAdmin({ sector, lamp, categories }: { sector: string; lamp: boolean; categories: CategoryOption[] }) {
  const { busy, save } = useSave();
  return (
    <section className="space-y-3" aria-labelledby="patrimonio-admin-categories">
      <div className="space-y-1">
        <h2 id="patrimonio-admin-categories" className="text-lg font-semibold tracking-tight text-foreground">
          Categorias
        </h2>
        <p className="text-sm text-muted-foreground">{lamp ? "Os tipos de equipamento deste setor. A categoria que controla horas de lâmpada ganha esses campos na ficha e na intervenção." : "Os tipos de equipamento deste setor."}</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const element = event.currentTarget;
          const form = new FormData(element);
          save(() => saveCategoryAction({ sector, name: text(form, "name"), tracksLampHours: form.get("tracksLampHours") === "on" }), "Categoria criada.", () => element.reset());
        }}
      >
        <label className="min-w-40 flex-1 space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Nova categoria</span>
          <Input name="name" placeholder="Ex.: Projetor" maxLength={60} required />
        </label>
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
            <CategoryRow key={category.id} sector={sector} lamp={lamp} category={category} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhuma categoria ainda. O cadastro de equipamentos precisa de pelo menos uma.</p>
      )}
    </section>
  );
}
