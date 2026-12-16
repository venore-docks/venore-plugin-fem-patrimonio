"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { PersonPicker } from "./person-picker";
import type { AgentGrant, MemberView } from "../../contracts/types";
import { GRANT_INFO } from "../../shared/features";
import { removeAgentAction, saveAgentAction, type PatrimonioActionResult } from "../actions";

// Agentes do setor: quem o administrador do setor incluiu e o que liberou para cada um. Consultar o setor todo agente
// já pode; o resto é marcado aqui. Tirar um agente grava direto e dá para desfazer no aviso (a pessoa volta com as
// mesmas liberações).

type Props = {
  sector: string;
  members: MemberView[];
  /** As liberações que existem neste setor (dependem dos recursos ligados). */
  grants: AgentGrant[];
};

const LIST_CLASS = "divide-y overflow-hidden rounded-lg border bg-card";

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

function GrantChecks({ grants, selected, onToggle }: { grants: AgentGrant[]; selected: AgentGrant[]; onToggle: (grant: AgentGrant) => void }) {
  return (
    <fieldset className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      <legend className="mb-2 font-medium text-foreground">Liberações</legend>
      {grants.map((grant) => (
        <label key={grant} className="flex items-start gap-2 text-foreground">
          <input type="checkbox" checked={selected.includes(grant)} onChange={() => onToggle(grant)} className="mt-0.5 size-4 shrink-0" />
          {GRANT_INFO[grant].label}
        </label>
      ))}
    </fieldset>
  );
}

function toggled(list: AgentGrant[], grant: AgentGrant): AgentGrant[] {
  return list.includes(grant) ? list.filter((item) => item !== grant) : [...list, grant];
}

function AgentRow({ sector, member, grants }: { sector: string; member: MemberView; grants: AgentGrant[] }) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<AgentGrant[]>(member.grants);
  const { busy, save } = useSave();
  const summary = member.grants.length === 0 ? "Só consulta" : member.grants.map((grant) => GRANT_INFO[grant].label).join(" · ");

  function remove() {
    save(() => removeAgentAction({ sector, email: member.email }), `${member.name} saiu do setor.`, {
      undo: () => save(() => saveAgentAction({ sector, email: member.email, grants: member.grants }), `${member.name} voltou ao setor.`),
    });
  }

  return (
    <li className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-sm font-medium text-foreground">{member.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {member.email} · {summary}
          </span>
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(!editing)} aria-expanded={editing}>
          Liberações
        </Button>
        <button type="button" disabled={busy} className="text-sm text-muted-foreground hover:underline" onClick={remove}>
          Tirar do setor
        </button>
      </div>
      {editing && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            save(() => saveAgentAction({ sector, email: member.email, grants: selected }), "Liberações salvas.", { onDone: () => setEditing(false) });
          }}
        >
          <GrantChecks grants={grants} selected={selected} onToggle={(grant) => setSelected(toggled(selected, grant))} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={busy}>
              Salvar
            </Button>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:underline"
              onClick={() => {
                setSelected(member.grants);
                setEditing(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

export function AgentsAdmin({ sector, members, grants }: Props) {
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<AgentGrant[]>([]);
  const { busy, save } = useSave();
  const admins = members.filter((member) => member.role === "admin");
  const agents = members.filter((member) => member.role === "agent");

  return (
    <section className="space-y-3" aria-labelledby="patrimonio-agents">
      <div className="space-y-1">
        <h2 id="patrimonio-agents" className="text-lg font-semibold tracking-tight text-foreground">
          Agentes
        </h2>
        <p className="text-sm text-muted-foreground">
          Quem trabalha neste setor. Todo agente consulta o setor; o que mais cada um faz é você quem libera. Administram o setor: {admins.map((member) => member.name).join(", ") || "ninguém"}.
        </p>
      </div>

      <form
        className="space-y-4 rounded-lg border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          save(() => saveAgentAction({ sector, email, grants: selected }), "Agente incluído.", {
            onDone: () => {
              setEmail("");
              setSelected([]);
            },
          });
        }}
      >
        <label className="block space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Incluir agente</span>
          <PersonPicker value={email} onChange={setEmail} exclude={members.map((member) => member.email)} label="Agente do setor" />
        </label>
        <GrantChecks grants={grants} selected={selected} onToggle={(grant) => setSelected(toggled(selected, grant))} />
        <Button type="submit" variant="outline" disabled={busy}>
          Incluir
        </Button>
      </form>

      {agents.length > 0 ? (
        <ul className={LIST_CLASS}>
          {agents.map((member) => (
            <AgentRow key={member.email} sector={sector} member={member} grants={grants} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nenhum agente ainda. Por enquanto, só os administradores usam o setor.</p>
      )}
    </section>
  );
}
