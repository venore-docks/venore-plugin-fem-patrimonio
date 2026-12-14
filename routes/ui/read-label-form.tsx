"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScanLine } from "lucide-react";
import { Button, Input } from "@venore/plugin-sdk/ui";
import { labelHref } from "../../shared/links";
import { LABEL_LENGTH, normalizeLabelCode } from "../../shared/rules/labels";
import { Field } from "./fields";

// Digitar o código da etiqueta (para quando a câmera não lê o QR). Leva ao mesmo endereço do QR.
export function ReadLabelForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function open(event: React.FormEvent) {
    event.preventDefault();
    const normalized = normalizeLabelCode(code);
    if (normalized.length !== LABEL_LENGTH) {
      setError(`O código tem ${LABEL_LENGTH} letras ou números.`);
      return;
    }
    router.push(labelHref(normalized));
  }

  return (
    <form onSubmit={open} className="space-y-4">
      <Field label="Código da etiqueta" hint="Letras e números; o traço é opcional. Não tem O, I, L, Z, S nem B, para não confundir com números.">
        <Input
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError(null);
          }}
          placeholder="Ex.: EVC-DP3"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          aria-invalid={error ? true : undefined}
          className="font-mono tracking-widest uppercase"
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit">
        <ScanLine className="size-4" />
        Abrir
      </Button>
    </form>
  );
}
