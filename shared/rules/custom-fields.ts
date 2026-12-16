import type { OperationResult } from "@venore/plugin-sdk";
import { CUSTOM_FIELD_TYPES, type CustomFieldDef, type CustomFieldType, type CustomFieldValue, type FieldChange } from "../../contracts/types";
import { failure, ok } from "../results";
import { cleanText, parseDayLoose } from "./text";

// Campos a mais por categoria (ex.: "Processador" e "Memória" num notebook, "Lúmens" num projetor). Puro.
//
// O administrador do setor define os campos de cada categoria; o cadastro do equipamento pede esses campos e guarda os
// valores por CHAVE (que nasce do rótulo e não muda depois, para o rótulo poder ser corrigido). Um campo que sai da
// categoria some da tela, mas o valor gravado fica no equipamento e no histórico. Os valores são texto: datas em
// AAAA-MM-DD e números com ponto.

export const MAX_CUSTOM_FIELDS = 15;
export const CUSTOM_LABEL_MAX = 40;
export const CUSTOM_VALUE_MAX = 200;
export const CUSTOM_OPTIONS_MAX = 30;

export const CUSTOM_TYPE_LABEL: Record<CustomFieldType, string> = { text: "Texto", number: "Número", date: "Data", choice: "Lista de opções" };

/** Prefixo do campo no histórico ("custom.processador"). */
export const CUSTOM_FIELD_PREFIX = "custom.";

function isCustomFieldType(value: unknown): value is CustomFieldType {
  return typeof value === "string" && (CUSTOM_FIELD_TYPES as readonly string[]).includes(value);
}

/** "Memória RAM (GB)" → "memoria_ram_gb". */
export function customFieldKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export type CustomFieldInput = { key?: unknown; label?: unknown; type?: unknown; required?: unknown; options?: unknown };

/**
 * Lê a lista de campos que o administrador montou. Um campo que já existia (mesma \`key\`) mantém a chave mesmo com o
 * rótulo novo; um campo novo ganha a chave do rótulo (com sufixo se repetir).
 */
export function parseCustomFieldDefs(input: unknown, current: readonly CustomFieldDef[]): OperationResult<CustomFieldDef[]> {
  const items = Array.isArray(input) ? (input as CustomFieldInput[]) : [];
  if (items.length > MAX_CUSTOM_FIELDS) return failure("VALIDATION", `No máximo ${MAX_CUSTOM_FIELDS} campos por categoria.`);
  const existingKeys = new Set(current.map((field) => field.key));
  const used = new Set<string>();
  const labels = new Set<string>();
  const defs: CustomFieldDef[] = [];
  for (const item of items) {
    const label = cleanText(item.label, CUSTOM_LABEL_MAX);
    if (!label) return failure("VALIDATION", "Todo campo precisa de um nome.");
    const labelKey = customFieldKey(label);
    if (!labelKey) return failure("VALIDATION", `O nome "${label}" precisa ter letras ou números.`);
    if (labels.has(labelKey)) return failure("VALIDATION", `O campo "${label}" aparece duas vezes.`);
    labels.add(labelKey);
    if (!isCustomFieldType(item.type)) return failure("VALIDATION", `Escolha o tipo do campo "${label}".`);
    const options =
      item.type === "choice"
        ? [...new Set((Array.isArray(item.options) ? item.options : String(item.options ?? "").split(/\r?\n|;/)).map((option) => cleanText(option, CUSTOM_LABEL_MAX)).filter(Boolean))].slice(0, CUSTOM_OPTIONS_MAX)
        : [];
    if (item.type === "choice" && options.length < 2) return failure("VALIDATION", `O campo "${label}" precisa de pelo menos duas opções.`);

    const wantedKey = typeof item.key === "string" && existingKeys.has(item.key) ? item.key : null;
    let key = wantedKey ?? labelKey;
    if (!wantedKey) for (let suffix = 2; used.has(key) || existingKeys.has(key); suffix += 1) key = `${labelKey}_${suffix}`;
    if (used.has(key)) return failure("VALIDATION", `O campo "${label}" aparece duas vezes.`);
    used.add(key);
    defs.push({ key, label, type: item.type, required: item.required === true || item.required === "on", options });
  }
  return ok(defs);
}

/** Número digitado ("1.234,5" ou "1234.5") como texto com ponto; null = inválido. */
function parseNumberText(value: string): string | null {
  const compact = value.replace(/\s/g, "");
  const normalized = compact.includes(",") ? compact.replace(/\./g, "").replace(",", ".") : compact;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  return String(Number(normalized));
}

/**
 * Lê os valores dos campos da categoria. Valor vazio sai da lista. Valores de campos que não estão mais na categoria
 * (o campo saiu, ou o equipamento trocou de categoria) ficam como estavam.
 */
export function parseCustomValues(defs: readonly CustomFieldDef[], input: unknown, current: Readonly<Record<string, string>> = {}): OperationResult<Record<string, string>> {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const values: Record<string, string> = {};
  const known = new Set(defs.map((field) => field.key));
  for (const [key, value] of Object.entries(current)) if (!known.has(key)) values[key] = value;
  for (const field of defs) {
    const text = cleanText(raw[field.key], CUSTOM_VALUE_MAX);
    if (!text) {
      if (field.required) return failure("VALIDATION", `Preencha "${field.label}".`);
      continue;
    }
    if (field.type === "number") {
      const number = parseNumberText(text);
      if (number === null) return failure("VALIDATION", `"${field.label}" precisa ser um número.`);
      values[field.key] = number;
    } else if (field.type === "date") {
      const day = parseDayLoose(text);
      if (!day) return failure("VALIDATION", `"${field.label}" precisa ser uma data.`);
      values[field.key] = day;
    } else if (field.type === "choice") {
      const option = field.options.find((item) => item.toLowerCase() === text.toLowerCase());
      if (!option) return failure("VALIDATION", `"${field.label}" precisa ser uma das opções: ${field.options.join(", ")}.`);
      values[field.key] = option;
    } else {
      values[field.key] = text;
    }
  }
  return ok(values);
}

/** O que mudou nos campos a mais, com o rótulo copiado (o rótulo pode mudar depois). */
export function customChanges(defs: readonly CustomFieldDef[], from: Readonly<Record<string, string>>, to: Readonly<Record<string, string>>): FieldChange[] {
  const labelOf = new Map(defs.map((field) => [field.key, field.label]));
  const keys = [...new Set([...defs.map((field) => field.key), ...Object.keys(from), ...Object.keys(to)])];
  const changes: FieldChange[] = [];
  for (const key of keys) {
    const before = from[key] ?? null;
    const after = to[key] ?? null;
    if (before !== after) changes.push({ field: `${CUSTOM_FIELD_PREFIX}${key}`, from: before, to: after, label: labelOf.get(key) ?? key });
  }
  return changes;
}

/** Os campos da categoria que têm valor, na ordem da categoria, para a ficha. */
export function customFieldValues(defs: readonly CustomFieldDef[], values: Readonly<Record<string, string>>): CustomFieldValue[] {
  return defs.filter((field) => values[field.key]).map((field) => ({ key: field.key, label: field.label, value: values[field.key] }));
}

/** Leitura segura do que veio do banco (jsonb). */
export function normalizeCustomDefs(value: unknown): CustomFieldDef[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const field = item as Partial<CustomFieldDef>;
    if (typeof field.key !== "string" || typeof field.label !== "string" || !isCustomFieldType(field.type)) return [];
    return [{ key: field.key, label: field.label, type: field.type, required: Boolean(field.required), options: Array.isArray(field.options) ? field.options.map(String) : [] }];
  });
}

export function normalizeCustomValues(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, item]) => typeof item === "string" && item !== "")) as Record<string, string>;
}
