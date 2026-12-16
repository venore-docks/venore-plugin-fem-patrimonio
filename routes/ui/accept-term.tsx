"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import { acceptTermAction } from "../actions";

// Termo de responsabilidade em "Meus equipamentos": a pessoa abre, lê e confirma. O aceite é um registro que não se
// apaga (por isso é a única ação aqui sem "Desfazer": ler o texto antes é a confirmação).
export function AcceptTerm({ assetId, text }: { assetId: string; text: string }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ler e aceitar o termo
      </Button>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-foreground">{text}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() =>
            startTransition(async () => {
              const result = await acceptTermAction({ assetId });
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success("Termo aceito.");
              startTransition(() => router.refresh());
            })
          }
        >
          Li e aceito
        </Button>
        <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => setOpen(false)}>
          Agora não
        </button>
      </div>
    </div>
  );
}
