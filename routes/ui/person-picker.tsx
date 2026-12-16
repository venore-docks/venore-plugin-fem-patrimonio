"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Input } from "@venore/plugin-sdk/ui";
import type { Person } from "../../contracts/types";
import { searchPeopleAction } from "../actions";

// Campo "pessoa do portal": a pessoa digita parte do nome (ou do e-mail) e a lista de contas aparece na hora, como nas
// outras telas do site. Escolher na lista fixa a pessoa; digitar um e-mail inteiro também vale (o servidor confere
// a conta de qualquer jeito). `value` é sempre o e-mail ("" = ninguém); `name` cria um campo escondido para formulário.
const MIN_LETTERS = 2;

export function PersonPicker({
  value,
  onChange,
  exclude = [],
  initialName,
  name,
  placeholder = "Nome ou e-mail da pessoa",
  label,
  disabled,
  required,
}: {
  value: string;
  onChange: (email: string) => void;
  /** E-mails que já estão na lista e não precisam aparecer de novo. */
  exclude?: string[];
  /** Nome de quem já vem escolhido (edição). */
  initialName?: string | null;
  name?: string;
  placeholder?: string;
  /** Texto para leitor de tela. */
  label: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const listId = useId();
  const [chosen, setChosen] = useState<Person | null>(value && initialName ? { email: value, name: initialName } : null);
  const [text, setText] = useState(value && !initialName ? value : "");
  const [results, setResults] = useState<Person[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState(false);
  const [, startSearch] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  // Quem limpou o valor por fora (depois de salvar, por exemplo) esvazia o campo também. Texto sem "@" com valor vazio
  // é só alguém digitando um nome; com "@" o valor acompanha o texto, então vazio ali só pode ser de fora.
  if (value === "" && (chosen || text.includes("@"))) {
    setChosen(null);
    setText("");
    setResults([]);
    setSearched(false);
  }

  // Procura 250 ms depois da última tecla; com menos de duas letras a lista nem aparece.
  useEffect(() => {
    const term = text.trim();
    if (chosen || term.length < MIN_LETTERS) return;
    let current = true;
    const timer = setTimeout(() => {
      startSearch(async () => {
        const result = await searchPeopleAction({ query: term });
        if (!current) return;
        setResults(result.ok ? result.data : []);
        setSearched(true);
        setActive(0);
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, chosen]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const visible = results.filter((person) => !exclude.includes(person.email));
  const showList = open && !chosen && text.trim().length >= MIN_LETTERS && searched;

  function pick(person: Person) {
    setChosen(person);
    setText("");
    setOpen(false);
    onChange(person.email);
  }

  function clear() {
    setChosen(null);
    setText("");
    setResults([]);
    setSearched(false);
    onChange("");
  }

  return (
    <div ref={box} className="relative">
      {name && <input type="hidden" name={name} value={value} />}
      {chosen ? (
        <div className="flex h-10 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm">
          <span className="min-w-0 truncate text-foreground">
            {chosen.name} <span className="text-xs text-muted-foreground">{chosen.email}</span>
          </span>
          <button type="button" disabled={disabled} aria-label={`Trocar ${chosen.name}`} className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted" onClick={clear}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <Input
          role="combobox"
          aria-label={label}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          value={text}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            setOpen(true);
            setSearched(false);
            // Um e-mail inteiro digitado vale como escolha; o resto só vale escolhido na lista.
            onChange(next.includes("@") ? next.trim() : "");
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (!showList || visible.length === 0) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => (index + 1) % visible.length);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => (index - 1 + visible.length) % visible.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              pick(visible[Math.min(active, visible.length - 1)]);
            }
          }}
        />
      )}
      {showList && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md">
          {visible.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">Ninguém com esse nome no portal.</li>
          ) : (
            visible.map((person, index) => (
              <li key={person.email} role="option" aria-selected={index === active}>
                <button type="button" className={`block w-full px-3 py-2 text-left text-sm hover:bg-muted ${index === active ? "bg-muted" : ""}`} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(person)}>
                  <span className="block truncate font-medium text-foreground">{person.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
