import "server-only";
import { findUserByEmail } from "@venore/plugin-sdk/auth";
import type { Person } from "../contracts/types";
import { normalizeEmail } from "./rules/text";

/** Procura uma conta do portal pelo e-mail. Vem de fora do service para o teste não depender do core. */
export type FindPerson = (email: string) => Promise<Person | null>;

export const findPortalPerson: FindPerson = async (email) => {
  const found = await findUserByEmail({ email });
  if (!found.success || !found.data) return null;
  const normalized = normalizeEmail(found.data.email);
  return normalized ? { email: normalized, name: found.data.name?.trim() || normalized } : null;
};
