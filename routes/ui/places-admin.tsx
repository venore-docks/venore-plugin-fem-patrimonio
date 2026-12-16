"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, cn } from "@venore/plugin-sdk/ui";
import type { AreaListItem, LocationAdminItem, PlaceListItem, PlacesData } from "../../contracts/types";
import { formatWhen } from "../../shared/dates";
import { ROOT_PLACE_NAME, placeKey, similarPlaces } from "../../shared/rules/places";
import { plural } from "../../shared/rules/text";
import { deletePlaceAction, mergeLocationsAction, reverseMergeAction, saveAreaAction, saveLocationAction, saveUnitAction, type PatrimonioActionResult } from "../actions";
import { DeleteRecordButton } from "./delete-record-button";
import { FIELD_CLASS, Field } from "./fields";
import { UNDO_TOAST_MS } from "./use-run";

// Locais da instituição: FEM > Unidade > Bloco/área > Sala. A lista vale para todos os setores. Unidade e bloco são
// escolhidos de listas (quem administra os locais pode criar um item novo ali mesmo); o nome do local é comparado sem
// acento, maiúsculas, zeros à esquerda e abreviações, e a tela mostra os parecidos enquanto a pessoa digita. Nada se
// apaga: o que sai de uso é desativado, e a mescla de dois locais se desfaz pelo aviso ou pelo histórico de mesclas.

const LIST_CLASS = "divide-y overflow-hidden rounded-lg border bg-card";
const NEW = "__novo__";

function useSave() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  function save<T>(action: () => Promise<PatrimonioActionResult<T>>, message: string | ((data: T) => string), options: { onDone?: (data: T) => void; undo?: (data: T) => () => Promise<PatrimonioActionResult<unknown>> } = {}) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const text = typeof message === "function" ? message(result.data) : message;
      const undo = options.undo?.(result.data);
      toast.success(
        text,
        undo
          ? {
              duration: UNDO_TOAST_MS,
              action: {
                label: "Desfazer",
                onClick: () =>
                  startTransition(async () => {
                    const back = await undo();
                    if (!back.ok) toast.error(back.error);
                    else toast.success("Desfeito.");
                    startTransition(() => router.refresh());
                  }),
              },
            }
          : undefined,
      );
      options.onDone?.(result.data);
      startTransition(() => router.refresh());
    });
  }
  return { busy, save };
}

function SectionHeader({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="space-y-1">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Escolha de unidade e bloco (com "Criar..." para quem administra os locais)

type PlacePick = { unitId: string; areaId: string };

function PlacePicker({ data, value, onChange, idPrefix }: { data: PlacesData; value: PlacePick; onChange: (value: PlacePick) => void; idPrefix: string }) {
  const { busy, save } = useSave();
  const [creating, setCreating] = useState<"unit" | "area" | null>(null);
  const [name, setName] = useState("");
  const units = data.units.filter((unit) => unit.active || unit.id === value.unitId);
  const areas = data.areas.filter((area) => (area.unitId ?? "") === value.unitId && (area.active || area.id === value.areaId));

  function create() {
    if (creating === "unit") {
      save(() => saveUnitAction({ name }), "Unidade criada.", {
        onDone: ({ id }) => {
          onChange({ unitId: id, areaId: "" });
          setCreating(null);
          setName("");
        },
      });
    } else if (creating === "area") {
      save(() => saveAreaAction({ name, unitId: value.unitId || undefined }), "Bloco criado.", {
        onDone: ({ id }) => {
          onChange({ ...value, areaId: id });
          setCreating(null);
          setName("");
        },
      });
    }
  }

  return (
    <>
      <Field label="Unidade" className="min-w-44 flex-1">
        <select
          id={`${idPrefix}-unit`}
          value={value.unitId}
          onChange={(event) => {
            if (event.target.value === NEW) setCreating("unit");
            else onChange({ unitId: event.target.value, areaId: "" });
          }}
          className={FIELD_CLASS}
        >
          <option value="">{ROOT_PLACE_NAME} (sem unidade)</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name}
              {unit.active ? "" : " (desativada)"}
            </option>
          ))}
          {data.canManagePlaces && <option value={NEW}>Criar unidade…</option>}
        </select>
      </Field>
      <Field label="Bloco ou área" optional className="min-w-40 flex-1">
        <select
          id={`${idPrefix}-area`}
          value={value.areaId}
          onChange={(event) => {
            if (event.target.value === NEW) setCreating("area");
            else onChange({ ...value, areaId: event.target.value });
          }}
          className={FIELD_CLASS}
        >
          <option value="">Sem bloco</option>
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name}
              {area.active ? "" : " (desativado)"}
            </option>
          ))}
          {data.canManagePlaces && <option value={NEW}>Criar bloco…</option>}
        </select>
      </Field>
      {creating && (
        <div className="flex w-full flex-wrap items-end gap-3 rounded-lg border border-dashed p-3">
          <Field label={creating === "unit" ? "Nome da nova unidade" : "Nome do novo bloco ou área"} className="min-w-48 flex-1">
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoFocus placeholder={creating === "unit" ? "Ex.: Colégio Erasto Gaertner" : "Ex.: Bloco A"} />
          </Field>
          <Button type="button" variant="outline" disabled={busy || !name.trim()} onClick={create}>
            Criar
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setCreating(null);
              setName("");
            }}
          >
            Cancelar
          </Button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Novo local, com os parecidos

function NewLocation({ data, onShow }: { data: PlacesData; onShow: (locationId: string) => void }) {
  const { busy, save } = useSave();
  const [pick, setPick] = useState<PlacePick>({ unitId: "", areaId: "" });
  const [name, setName] = useState("");
  const similar = useMemo(() => similarPlaces(name, data.locations), [name, data.locations]);
  const scopeOf = (location: LocationAdminItem) => `${location.unitId ?? ""}/${location.areaId ?? ""}`;
  const typedScope = `${pick.unitId}/${pick.areaId}`;
  const exact = similar.find((location) => scopeOf(location) === typedScope && placeKey(location.name) === placeKey(name));

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save(() => saveLocationAction({ name, unitId: pick.unitId || undefined, areaId: pick.areaId || undefined }), "Local criado.", { onDone: () => setName("") });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <PlacePicker data={data} value={pick} onChange={setPick} idPrefix="novo-local" />
        <Field label="Novo local" className="min-w-44 flex-1">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Sala 204" maxLength={80} required autoComplete="off" />
        </Field>
        <Button type="submit" variant="outline" disabled={busy || !name.trim() || Boolean(exact)}>
          Adicionar
        </Button>
      </div>
      {similar.length > 0 && (
        <div role="status" className="space-y-1.5 rounded-lg border border-dashed p-3 text-sm">
          <p className="text-foreground">{exact ? "Este local já existe:" : "Já existe algo parecido:"}</p>
          <ul className="space-y-1">
            {similar.map((location) => (
              <li key={location.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">{location.label}</span>
                <button
                  type="button"
                  className="min-h-9 rounded-md px-2 text-sm font-medium text-foreground underline-offset-4 hover:underline"
                  onClick={() => {
                    setName("");
                    onShow(location.id);
                  }}
                >
                  Usar este
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Lista de locais

function LocationRow({ data, location, highlighted }: { data: PlacesData; location: LocationAdminItem; highlighted: boolean }) {
  const { busy, save } = useSave();
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState<PlacePick>({ unitId: location.unitId ?? "", areaId: location.areaId ?? "" });
  const [name, setName] = useState(location.name);
  const [mergeTo, setMergeTo] = useState("");
  const counts = [location.assetCount ? plural(location.assetCount, "equipamento", "equipamentos") : null, location.stockCount ? plural(location.stockCount, "item de estoque", "itens de estoque") : null]
    .filter(Boolean)
    .join(", ");
  const state = location.mergedIntoLabel ? `Mesclado em ${location.mergedIntoLabel}` : location.active ? null : "Desativado";

  if (editing) {
    return (
      <li className="space-y-3 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <PlacePicker data={data} value={pick} onChange={setPick} idPrefix={`local-${location.id}`} />
          <Field label="Nome" className="min-w-44 flex-1">
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy || !name.trim()}
            onClick={() => save(() => saveLocationAction({ id: location.id, name, unitId: pick.unitId || undefined, areaId: pick.areaId || undefined }), "Local salvo.", { onDone: () => setEditing(false) })}
          >
            Salvar
          </Button>
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        </div>
        {data.canManagePlaces && (
          <div className="flex flex-wrap items-end gap-3 border-t pt-3">
            <Field label="Mesclar em outro local" hint="Tudo o que está aqui vai para o local escolhido e este sai das escolhas. Fica no histórico de cada equipamento e dá para desfazer." className="min-w-56 flex-1">
              <select value={mergeTo} onChange={(event) => setMergeTo(event.target.value)} className={FIELD_CLASS}>
                <option value="">Escolha o local que fica…</option>
                {data.locations
                  .filter((other) => other.active && other.id !== location.id)
                  .map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.label}
                    </option>
                  ))}
              </select>
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !mergeTo}
              onClick={() =>
                save(
                  () => mergeLocationsAction({ fromId: location.id, toId: mergeTo }),
                  (result) => `Locais mesclados: ${plural(result.assets, "equipamento movido", "equipamentos movidos")}${result.stockItems ? `, ${plural(result.stockItems, "item de estoque", "itens de estoque")}` : ""}.`,
                  { onDone: () => setEditing(false), undo: (result) => () => reverseMergeAction({ mergeId: result.mergeId, reason: "Desfeito logo depois da mescla" }) },
                )
              }
            >
              Mesclar
            </Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <li id={`local-${location.id}`} className={cn("flex items-center gap-3 px-4 py-3 transition-colors", highlighted && "bg-muted")}>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className={cn("block truncate text-sm font-medium", location.active ? "text-foreground" : "text-muted-foreground")}>{location.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{[counts || "Vazio", state].filter(Boolean).join(" · ")}</span>
      </span>
      {!location.mergedIntoLabel && (
        <>
          <button type="button" className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground" onClick={() => setEditing(true)}>
            Editar
          </button>
          <button
            type="button"
            disabled={busy}
            className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
            onClick={() =>
              save(
                () => saveLocationAction({ id: location.id, name: location.name, unitId: location.unitId ?? undefined, areaId: location.areaId ?? undefined, active: !location.active }),
                location.active ? "Local desativado." : "Local reativado.",
                {
                  undo: () => () =>
                    saveLocationAction({ id: location.id, name: location.name, unitId: location.unitId ?? undefined, areaId: location.areaId ?? undefined, active: location.active }),
                },
              )
            }
          >
            {location.active ? "Desativar" : "Reativar"}
          </button>
          {/* Sempre à vista: se o local já foi usado, o servidor diz onde e sugere desativar. */}
          <DeleteRecordButton
            what="o local"
            name={location.name}
            done="Local apagado."
            blocked={
              location.assetCount + location.stockCount > 0
                ? `Não dá para apagar: o local tem ${[location.assetCount ? plural(location.assetCount, "equipamento", "equipamentos") : null, location.stockCount ? plural(location.stockCount, "item de estoque", "itens de estoque") : null].filter(Boolean).join(" e ")}. Desative-o para tirá-lo das escolhas, ou mescle com o local certo. Se o que está nele é cadastro de teste, apague antes pela ficha de cada um.`
                : null
            } action={() => deletePlaceAction({ kind: "location", id: location.id })} />
        </>
      )}
    </li>
  );
}

/** Os locais agrupados por "Unidade · Bloco", na ordem da lista (que já vem ordenada pelo rótulo). */
function groupLocations(locations: LocationAdminItem[]): { title: string; items: LocationAdminItem[] }[] {
  const groups = new Map<string, LocationAdminItem[]>();
  for (const location of locations) {
    const title = [location.unitName ?? ROOT_PLACE_NAME, location.areaName].filter(Boolean).join(" · ");
    groups.set(title, [...(groups.get(title) ?? []), location]);
  }
  return [...groups.entries()].map(([title, items]) => ({ title, items }));
}

function LocationList({ data, highlighted }: { data: PlacesData; highlighted: string | null }) {
  const [showInactive, setShowInactive] = useState(false);
  const visible = data.locations.filter((location) => showInactive || location.active || location.id === highlighted);
  const inactive = data.locations.length - data.locations.filter((location) => location.active).length;
  return (
    <div className="space-y-4">
      {groupLocations(visible).map((group) => (
        <div key={group.title} className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">{group.title}</h3>
          <ul className={LIST_CLASS}>
            {group.items.map((location) => (
              <LocationRow key={`${location.id}-${location.name}-${location.unitId}-${location.areaId}`} data={data} location={location} highlighted={location.id === highlighted} />
            ))}
          </ul>
        </div>
      ))}
      {visible.length === 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum local ainda. O cadastro de equipamentos precisa de pelo menos um.</p>}
      {inactive > 0 && (
        <button type="button" className="min-h-9 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground" onClick={() => setShowInactive((value) => !value)}>
          {showInactive ? "Esconder os desativados" : `Mostrar ${plural(inactive, "desativado", "desativados")}`}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Unidades e blocos (quem administra os locais)

function ListItemRow({ item, detail, kind, onSave }: { item: PlaceListItem; detail?: string | null; kind: "unit" | "area"; onSave: (values: { name: string; active: boolean }) => () => Promise<PatrimonioActionResult<{ id: string }>> }) {
  const { busy, save } = useSave();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  if (editing) {
    return (
      <li className="flex flex-wrap items-end gap-2 p-3">
        <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className="min-w-40 flex-1" aria-label="Nome" />
        <Button type="button" variant="outline" disabled={busy || !name.trim()} onClick={() => save(onSave({ name, active: item.active }), "Salvo.", { onDone: () => setEditing(false) })}>
          Salvar
        </Button>
        <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
          Cancelar
        </Button>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className={cn("block truncate text-sm font-medium", item.active ? "text-foreground" : "text-muted-foreground")}>{item.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{[detail, item.active ? null : "Desativado"].filter(Boolean).join(" · ") || " "}</span>
      </span>
      <button type="button" className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground" onClick={() => setEditing(true)}>
        Renomear
      </button>
      <button
        type="button"
        disabled={busy}
        className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => save(onSave({ name: item.name, active: !item.active }), item.active ? "Desativado." : "Reativado.", { undo: () => onSave({ name: item.name, active: item.active }) })}
      >
        {item.active ? "Desativar" : "Reativar"}
      </button>
      <DeleteRecordButton what={kind === "unit" ? "a unidade" : "o bloco"} name={item.name} done={kind === "unit" ? "Unidade apagada." : "Bloco apagado."} action={() => deletePlaceAction({ kind, id: item.id })} />
    </li>
  );
}

function UnitsAndAreas({ data }: { data: PlacesData }) {
  const { busy, save } = useSave();
  const [unitName, setUnitName] = useState("");
  const [areaName, setAreaName] = useState("");
  const [areaUnit, setAreaUnit] = useState("");
  return (
    <section className="space-y-6" aria-labelledby="patrimonio-places-lists">
      <SectionHeader id="patrimonio-places-lists" title="Unidades e blocos" description="As listas que aparecem ao cadastrar um local. Desativar tira da lista; os locais que já estão nela continuam como estão." />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              save(() => saveUnitAction({ name: unitName }), "Unidade criada.", { onDone: () => setUnitName("") });
            }}
          >
            <Field label="Nova unidade" className="min-w-40 flex-1">
              <Input value={unitName} onChange={(event) => setUnitName(event.target.value)} maxLength={80} placeholder="Ex.: Faculdade Fidelis" required />
            </Field>
            <Button type="submit" variant="outline" disabled={busy || !unitName.trim()}>
              Adicionar
            </Button>
          </form>
          <ul className={LIST_CLASS}>
            {data.units.map((unit) => (
              <ListItemRow key={`${unit.id}-${unit.name}-${unit.active}`} item={unit} kind="unit" onSave={(values) => () => saveUnitAction({ id: unit.id, ...values })} />
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              save(() => saveAreaAction({ name: areaName, unitId: areaUnit || undefined }), "Bloco criado.", { onDone: () => setAreaName("") });
            }}
          >
            <Field label="Unidade do bloco" className="min-w-36 flex-1">
              <select value={areaUnit} onChange={(event) => setAreaUnit(event.target.value)} className={FIELD_CLASS}>
                <option value="">{ROOT_PLACE_NAME} (sem unidade)</option>
                {data.units
                  .filter((unit) => unit.active)
                  .map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Novo bloco ou área" className="min-w-36 flex-1">
              <Input value={areaName} onChange={(event) => setAreaName(event.target.value)} maxLength={60} placeholder="Ex.: Bloco A" required />
            </Field>
            <Button type="submit" variant="outline" disabled={busy || !areaName.trim()}>
              Adicionar
            </Button>
          </form>
          <ul className={LIST_CLASS}>
            {data.areas.map((area: AreaListItem) => (
              <ListItemRow key={`${area.id}-${area.name}-${area.active}`} item={area} kind="area" detail={area.unitName ?? ROOT_PLACE_NAME} onSave={(values) => () => saveAreaAction({ id: area.id, ...values })} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Mesclas

function Merges({ data }: { data: PlacesData }) {
  const { busy, save } = useSave();
  if (data.merges.length === 0) return null;
  return (
    <section className="space-y-3" aria-labelledby="patrimonio-places-merges">
      <SectionHeader id="patrimonio-places-merges" title="Mesclas" description="Cada mescla move o que estava no local de origem para o destino. Desfazer devolve o que ainda está onde a mescla deixou." />
      <ul className={LIST_CLASS}>
        {data.merges.map((merge) => (
          <li key={merge.id} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-sm text-foreground">
                {merge.isReversal ? "Desfeita: " : ""}
                {merge.fromLabel} → {merge.toLabel}
              </span>
              <span className="block text-xs text-muted-foreground">
                {[formatWhen(merge.at), merge.actorName, plural(merge.assetCount, "equipamento", "equipamentos"), merge.stockCount ? plural(merge.stockCount, "item de estoque", "itens de estoque") : null, merge.reversed ? "Desfeita" : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {data.canManagePlaces && !merge.reversed && !merge.isReversal && (
              <button
                type="button"
                disabled={busy}
                className="min-h-9 shrink-0 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground"
                onClick={() =>
                  save(
                    () => reverseMergeAction({ mergeId: merge.id, reason: "Mescla desfeita" }),
                    (result) => `Mescla desfeita: ${plural(result.assets, "equipamento voltou", "equipamentos voltaram")}.${result.skipped ? ` ${plural(result.skipped, "já tinha mudado de lugar e ficou onde está", "já tinham mudado de lugar e ficaram onde estão")}.` : ""}`,
                  )
                }
              >
                Desfazer
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export function PlacesAdmin({ data }: { data: PlacesData }) {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const byId = new Map(data.locations.map((location) => [location.id, location]));

  function show(locationId: string) {
    setHighlighted(locationId);
    requestAnimationFrame(() => document.getElementById(`local-${locationId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }

  return (
    <div className="space-y-10">
      {data.duplicates.length > 0 && (
        <section className="space-y-2 rounded-lg border border-dashed p-4" aria-labelledby="patrimonio-places-duplicates">
          <h2 id="patrimonio-places-duplicates" className="text-sm font-semibold text-foreground">
            Possíveis duplicados
          </h2>
          <p className="text-sm text-muted-foreground">
            Estes locais têm o mesmo nome no mesmo lugar (só muda acento, zero à esquerda ou abreviação). {data.canManagePlaces ? "Abra um deles em Editar e mescle no outro." : "Peça a quem administra os locais para mesclar."}
          </p>
          <ul className="space-y-1 text-sm">
            {data.duplicates.map((group) => (
              <li key={group.locationIds.join("|")} className="flex flex-wrap gap-x-3 gap-y-1">
                {group.locationIds.map((id) => (
                  <button key={id} type="button" className="min-h-9 rounded-md px-1 text-foreground underline-offset-4 hover:underline" onClick={() => show(id)}>
                    {byId.get(id)?.label ?? id}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="patrimonio-places-locations">
        <SectionHeader
          id="patrimonio-places-locations"
          title="Locais"
          description="Salas, laboratórios e depósitos. A lista é uma só para a instituição: o que muda aqui vale para todos os setores."
        />
        <NewLocation data={data} onShow={show} />
        <LocationList data={data} highlighted={highlighted} />
      </section>

      {data.canManagePlaces && <UnitsAndAreas data={data} />}
      <Merges data={data} />
    </div>
  );
}
