"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { PersonPicker } from "./person-picker";
import type { Person } from "../../contracts/types";
import { addPlaceAdminAction, removePlaceAdminAction, type PatrimonioActionResult } from "../actions";
import { UNDO_TOAST_MS } from "./use-run";

// /admin/patrimonio: quem administra os locais da instituição (cria unidades e blocos e mescla locais duplicados).
// Quem administra um setor já cria e corrige locais; este papel é para quem cuida da lista inteira.

export function PlaceAdmins({ admins }: { admins: Person[] }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [email, setEmail] = useState("");

  function save(action: () => Promise<PatrimonioActionResult<{ email: string }>>, message: string, options: { onDone?: () => void; undo?: () => Promise<PatrimonioActionResult<{ email: string }>> } = {}) {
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

  return (
    <section className="space-y-3" aria-labelledby="patrimonio-place-admins">
      <div className="space-y-1">
        <h2 id="patrimonio-place-admins" className="text-lg font-semibold tracking-tight text-foreground">
          Administradores de locais
        </h2>
        <p className="text-sm text-muted-foreground">
          Cuidam da lista de locais da instituição: criam unidades e blocos e mesclam locais duplicados. Entram em /patrimonio/locais mesmo sem atuar em um setor.
        </p>
      </div>
      {admins.length > 0 ? (
        <ul className="space-y-1">
          {admins.map((admin) => (
            <li key={admin.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="min-w-0 flex-1 truncate text-foreground">
                {admin.name} <span className="text-xs text-muted-foreground">{admin.email}</span>
              </span>
              <button
                type="button"
                disabled={busy}
                className="min-h-9 rounded-md px-2 text-sm text-muted-foreground hover:underline"
                onClick={() => save(() => removePlaceAdminAction({ email: admin.email }), `${admin.name} não administra mais os locais.`, { undo: () => addPlaceAdminAction({ email: admin.email }) })}
              >
                Tirar
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Ninguém ainda. Sem administrador de locais, ninguém cria unidades e blocos nem mescla locais.</p>
      )}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save(() => addPlaceAdminAction({ email }), "Administrador de locais incluído.", { onDone: () => setEmail("") });
        }}
      >
        <label className="min-w-56 flex-1 space-y-1.5 text-sm">
          <span className="sr-only">E-mail do novo administrador de locais</span>
          <PersonPicker value={email} onChange={setEmail} exclude={admins.map((admin) => admin.email)} label="Pessoa que passa a administrar os locais" />
        </label>
        <Button type="submit" variant="outline" size="sm" disabled={busy}>
          Incluir
        </Button>
      </form>
    </section>
  );
}
