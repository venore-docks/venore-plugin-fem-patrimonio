"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { PersonPicker } from "./person-picker";
import type { SectorAdminView, SectorFeature } from "../../contracts/types";
import { FEATURE_INFO, SECTOR_FEATURES } from "../../shared/features";
import { addSectorAdminAction, removeSectorAdminAction, saveSectorAction, type PatrimonioActionResult } from "../actions";

// /admin/patrimonio: criar setores, escolher os recursos de cada um e definir quem o administra. Só isso. Agentes,
// categorias, locais e relatórios são do administrador do setor, em /patrimonio. Setor não se apaga: é desativado.

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

function useSave() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  function save<T>(action: () => Promise<PatrimonioActionResult<T>>, message: string, options: { onDone?: () => void; undo?: () => void } = {}) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(message, options.undo ? { duration: 10_000, action: { label: "Desfazer", onClick: options.undo } } : undefined);
      options.onDone?.();
      startTransition(() => router.refresh());
    });
  }
  return { busy, save };
}

/** Recursos do setor. Marcar um que depende de outro marca os dois; desmarcar a base desmarca os dependentes. */
function FeatureChecks({ selected, onChange }: { selected: SectorFeature[]; onChange: (next: SectorFeature[]) => void }) {
  function toggle(feature: SectorFeature) {
    if (selected.includes(feature)) {
      onChange(selected.filter((item) => item !== feature && FEATURE_INFO[item].requires !== feature));
      return;
    }
    const requires = FEATURE_INFO[feature].requires;
    onChange([...selected, feature, ...(requires && !selected.includes(requires) ? [requires] : [])]);
  }
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-2 font-medium text-foreground">Recursos do setor</legend>
      {SECTOR_FEATURES.map((feature) => (
        <label key={feature} className="flex items-start gap-2">
          <input type="checkbox" checked={selected.includes(feature)} onChange={() => toggle(feature)} className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="text-foreground">{FEATURE_INFO[feature].label}</span>
            <span className="block text-xs text-muted-foreground">{FEATURE_INFO[feature].description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function SectorCard({ sector }: { sector: SectorAdminView }) {
  const [editing, setEditing] = useState(false);
  const [features, setFeatures] = useState<SectorFeature[]>(sector.features);
  const [email, setEmail] = useState("");
  const { busy, save } = useSave();
  const current = { id: sector.id, name: sector.name, description: sector.description, features: sector.features };

  return (
    <li className="space-y-4 px-4 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="text-sm font-semibold text-foreground">
            {sector.name}
            {!sector.active && <span className="font-normal text-muted-foreground"> · desativado</span>}
          </h3>
          <p className="text-xs text-muted-foreground">{sector.features.map((feature) => FEATURE_INFO[feature].label).join(" · ")}</p>
          <p className="text-xs text-muted-foreground">
            /patrimonio/{sector.slug} · {sector.agentCount === 1 ? "1 agente" : `${sector.agentCount} agentes`}
            {sector.description && ` · ${sector.description}`}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(!editing)} aria-expanded={editing}>
          Editar
        </Button>
        <button
          type="button"
          disabled={busy}
          className="text-sm text-muted-foreground hover:underline"
          onClick={() =>
            save(() => saveSectorAction({ ...current, active: !sector.active }), sector.active ? "Setor desativado: ninguém mais o vê em /patrimonio." : "Setor reativado.", {
              undo: () => save(() => saveSectorAction({ ...current, active: sector.active }), "Desfeito."),
            })
          }
        >
          {sector.active ? "Desativar" : "Reativar"}
        </button>
      </div>

      {editing && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            save(() => saveSectorAction({ id: sector.id, name: text(form, "name"), description: text(form, "description"), features }), "Setor salvo.", { onDone: () => setEditing(false) });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Nome</span>
              <Input name="name" defaultValue={sector.name} maxLength={60} required />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">
                Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
              </span>
              <Input name="description" defaultValue={sector.description} maxLength={200} />
            </label>
          </div>
          <FeatureChecks selected={features} onChange={setFeatures} />
          <p className="text-xs text-muted-foreground">Desligar um recurso esconde as telas dele no setor; os dados continuam guardados e voltam se o recurso for religado.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Salvar
            </Button>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:underline"
              onClick={() => {
                setFeatures(sector.features);
                setEditing(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Administradores</p>
        {sector.admins.length > 0 ? (
          <ul className="space-y-1">
            {sector.admins.map((admin) => (
              <li key={admin.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="min-w-0 flex-1 truncate text-foreground">
                  {admin.name} <span className="text-xs text-muted-foreground">{admin.email}</span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  className="text-sm text-muted-foreground hover:underline"
                  onClick={() =>
                    save(() => removeSectorAdminAction({ sectorId: sector.id, email: admin.email }), `${admin.name} não administra mais ${sector.name}.`, {
                      undo: () => save(() => addSectorAdminAction({ sectorId: sector.id, email: admin.email }), "Desfeito."),
                    })
                  }
                >
                  Tirar
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-warning">Sem administrador: ninguém consegue usar este setor ainda.</p>
        )}
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save(() => addSectorAdminAction({ sectorId: sector.id, email }), "Administrador incluído.", { onDone: () => setEmail("") });
          }}
        >
          <label className="min-w-56 flex-1 space-y-1.5 text-sm">
            <span className="sr-only">E-mail do novo administrador de {sector.name}</span>
            <PersonPicker value={email} onChange={setEmail} exclude={sector.admins.map((admin) => admin.email)} label={`Administrador de ${sector.name}`} />
          </label>
          <Button type="submit" variant="outline" size="sm" disabled={busy}>
            Incluir administrador
          </Button>
        </form>
      </div>
    </li>
  );
}

export function SectorsAdmin({ sectors }: { sectors: SectorAdminView[] }) {
  const [features, setFeatures] = useState<SectorFeature[]>([]);
  const { busy, save } = useSave();

  return (
    <div className="space-y-8">
      <section className="space-y-3" aria-labelledby="patrimonio-sectors">
        <h2 id="patrimonio-sectors" className="text-lg font-semibold tracking-tight text-foreground">
          Setores
        </h2>
        {sectors.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {sectors.map((sector) => (
              <SectorCard key={sector.id} sector={sector} />
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum setor ainda. Crie o primeiro abaixo e inclua quem vai administrá-lo.</p>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="patrimonio-new-sector">
        <div className="space-y-1">
          <h2 id="patrimonio-new-sector" className="text-lg font-semibold tracking-tight text-foreground">
            Novo setor
          </h2>
          <p className="text-sm text-muted-foreground">Os recursos definem o que o setor tem em /patrimonio. Dá para mudar depois.</p>
        </div>
        <form
          className="space-y-4 rounded-lg border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget;
            const form = new FormData(element);
            save(() => saveSectorAction({ name: text(form, "name"), description: text(form, "description"), features }), "Setor criado. Inclua quem vai administrá-lo.", {
              onDone: () => {
                element.reset();
                setFeatures([]);
              },
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">Nome</span>
              <Input name="name" placeholder="Ex.: Almoxarifado" maxLength={60} required />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="block font-medium text-foreground">
                Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
              </span>
              <Input name="description" placeholder="Ex.: material de consumo do colégio" maxLength={200} />
            </label>
          </div>
          <FeatureChecks selected={features} onChange={setFeatures} />
          <Button type="submit" disabled={busy || features.length === 0}>
            Criar setor
          </Button>
        </form>
      </section>
    </div>
  );
}
