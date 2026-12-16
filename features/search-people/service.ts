import type { OperationResult } from "@venore/plugin-sdk";
import type { Person } from "../../contracts/types";
import { cleanText, normalizeEmail } from "../../shared/rules/text";
import { ok } from "../../shared/results";

/** Quantas pessoas a lista mostra, e quantas letras a busca pede antes de procurar. */
export const PEOPLE_LIMIT = 8;
export const PEOPLE_MIN_LETTERS = 2;

/** Quem procura contas do portal por nome ou e-mail (vem de fora do service para o teste não depender do core). */
export type SearchPortalUsers = (term: string, limit: number) => Promise<Array<{ email: string; name: string | null }>>;

/** Pessoas do portal que casam com o que foi digitado. Menos de duas letras não procura nada. */
export async function searchPeople(rawTerm: unknown, search: SearchPortalUsers): Promise<OperationResult<Person[]>> {
  const term = cleanText(rawTerm, 60);
  if (term.length < PEOPLE_MIN_LETTERS) return ok([]);
  const found = await search(term, PEOPLE_LIMIT);
  const people: Person[] = [];
  for (const user of found) {
    const email = normalizeEmail(user.email);
    if (!email || people.some((person) => person.email === email)) continue;
    people.push({ email, name: user.name?.trim() || email });
  }
  return ok(people);
}
