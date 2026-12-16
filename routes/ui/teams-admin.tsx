"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { PersonPicker } from "./person-picker";
import type { TeamListItem } from "../../contracts/types";
import { addTeamMemberAction, removeTeamMemberAction, saveTeamAction, type PatrimonioActionResult } from "../actions";
import { UNDO_TOAST_MS } from "./use-run";

// Equipes da instituição: quem responde junto por equipamentos. Uma equipe não se apaga, é desativada. Tirar uma
// pessoa grava direto e oferece "Desfazer" no aviso.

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

function TeamCard({ team }: { team: TeamListItem }) {
  const { busy, save } = useSave();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(team.name);
  const [email, setEmail] = useState("");

  return (
    <li className="space-y-3 px-4 py-4">
      {renaming ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save(() => saveTeamAction({ id: team.id, name }), "Equipe salva.", { onDone: () => setRenaming(false) });
          }}
        >
          <label className="min-w-40 flex-1 space-y-1.5 text-sm">
            <span className="block font-medium text-foreground">Nome da equipe</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required />
          </label>
          <Button type="submit" size="sm" disabled={busy}>
            Salvar
          </Button>
          <button type="button" className="h-8 text-sm text-muted-foreground hover:underline" onClick={() => setRenaming(false)}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="block truncate text-sm font-medium text-foreground">{team.name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {[team.assetCount === 0 ? "Ainda não responde por nenhum equipamento" : team.assetCount === 1 ? "Responde por 1 equipamento" : `Responde por ${team.assetCount} equipamentos`, team.active ? null : "Desativada"].filter(Boolean).join(" · ")}
            </span>
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => setRenaming(true)}>
            Renomear
          </Button>
          <button
            type="button"
            disabled={busy}
            className="text-sm text-muted-foreground hover:underline"
            onClick={() =>
              save(() => saveTeamAction({ id: team.id, name: team.name, active: !team.active }), team.active ? "Equipe desativada. Os equipamentos dela continuam com ela." : "Equipe reativada.", {
                undo: () => saveTeamAction({ id: team.id, name: team.name, active: team.active }),
              })
            }
          >
            {team.active ? "Desativar" : "Reativar"}
          </button>
        </div>
      )}
      {team.members.length > 0 ? (
        <ul className="space-y-1">
          {team.members.map((member) => (
            <li key={member.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="min-w-0 flex-1 truncate text-foreground">
                {member.name} <span className="text-xs text-muted-foreground">{member.email}</span>
              </span>
              <button
                type="button"
                disabled={busy}
                className="min-h-9 rounded-md px-2 text-sm text-muted-foreground hover:underline"
                onClick={() =>
                  save(() => removeTeamMemberAction({ teamId: team.id, email: member.email }), `${member.name} saiu de ${team.name}.`, {
                    undo: () => addTeamMemberAction({ teamId: team.id, email: member.email }),
                  })
                }
              >
                Tirar
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Ninguém na equipe ainda.</p>
      )}
      {team.active && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save(() => addTeamMemberAction({ teamId: team.id, email }), "Pessoa incluída na equipe.", { onDone: () => setEmail("") });
          }}
        >
          <label className="min-w-56 flex-1 text-sm">
            <span className="sr-only">Pessoa que entra em {team.name}</span>
            <PersonPicker value={email} onChange={setEmail} exclude={team.members.map((member) => member.email)} label={`Pessoa que entra em ${team.name}`} />
          </label>
          <Button type="submit" variant="outline" size="sm" disabled={busy}>
            Incluir
          </Button>
        </form>
      )}
    </li>
  );
}

export function TeamsAdmin({ teams }: { teams: TeamListItem[] }) {
  const { busy, save } = useSave();
  const [name, setName] = useState("");
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save(() => saveTeamAction({ name }), "Equipe criada.", { onDone: () => setName("") });
        }}
      >
        <label className="min-w-56 flex-1 space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Nova equipe</span>
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Suporte de TI" maxLength={60} required />
        </label>
        <Button type="submit" disabled={busy}>
          Criar equipe
        </Button>
      </form>
      {teams.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {teams.map((team) => (
            <TeamCard key={team.id} team={team} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma equipe ainda. Uma equipe responde junto por equipamentos: cada pessoa dela os vê em Meus equipamentos.</p>
      )}
    </div>
  );
}
