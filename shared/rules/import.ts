import { ACTIVE_STATUSES, STATUS_LABEL, type AssetFields, type AssetStatus, type CustomFieldDef, type Person } from "../../contracts/types";
import { parseAssetFields } from "./assets";
import { normalizeAssetNumber } from "./asset-number";
import { parseCents } from "./money";
import { placeKey } from "./places";
import { normalizeEmail, normalizeForSearch, parseDayLoose } from "./text";

// Importação de equipamentos por planilha (CSV ou XLSX). Puro.
//
// A tela lê o arquivo e manda as linhas como texto; o servidor confere TODAS as linhas com as mesmas regras do
// cadastro (`parseAssetFields`) e devolve a prévia: o que entra e, linha a linha, o que impede. A confirmação confere
// de novo e grava só as linhas sem erro, numa transação. Categoria, local e equipe são achados pelo nome; nada é
// criado pela planilha (um nome errado viraria um cadastro duplicado).

export const IMPORT_MAX_ROWS = 500;

/** As colunas que a planilha pode ter. `header` é o texto do modelo; a comparação ignora acento, caixa e pontuação. */
export const IMPORT_COLUMNS = [
  { key: "assetNumber", header: "Patrimônio", required: true },
  { key: "category", header: "Categoria", required: true },
  { key: "brand", header: "Marca", required: true },
  { key: "model", header: "Modelo", required: true },
  { key: "location", header: "Local", required: true },
  { key: "status", header: "Situação", required: false },
  { key: "legacyTag", header: "Etiqueta antiga", required: false },
  { key: "serial", header: "Número de série", required: false },
  { key: "responsibleEmail", header: "Responsável (e-mail)", required: false },
  { key: "team", header: "Equipe", required: false },
  { key: "custodianName", header: "Quem usa", required: false },
  { key: "acquiredOn", header: "Data de aquisição", required: false },
  { key: "warrantyUntil", header: "Garantia até", required: false },
  { key: "purchasePrice", header: "Valor pago", required: false },
  { key: "purchaseSupplier", header: "Fornecedor", required: false },
  { key: "invoiceNumber", header: "Nota fiscal", required: false },
  { key: "notes", header: "Observações", required: false },
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMNS)[number]["key"];

/** Outros jeitos de escrever o cabeçalho. */
const HEADER_ALIASES: Record<string, ImportColumnKey> = {
  patrimonio: "assetNumber",
  "numero de patrimonio": "assetNumber",
  "n patrimonio": "assetNumber",
  categoria: "category",
  marca: "brand",
  modelo: "model",
  local: "location",
  sala: "location",
  situacao: "status",
  status: "status",
  "etiqueta antiga": "legacyTag",
  "etiqueta patrimonial": "legacyTag",
  "etiqueta patrimonial antiga": "legacyTag",
  "numero de serie": "serial",
  serie: "serial",
  serial: "serial",
  responsavel: "responsibleEmail",
  "responsavel e mail": "responsibleEmail",
  "responsavel email": "responsibleEmail",
  "e mail do responsavel": "responsibleEmail",
  equipe: "team",
  "equipe responsavel": "team",
  "quem usa": "custodianName",
  "data de aquisicao": "acquiredOn",
  aquisicao: "acquiredOn",
  "garantia ate": "warrantyUntil",
  garantia: "warrantyUntil",
  "valor pago": "purchasePrice",
  valor: "purchasePrice",
  fornecedor: "purchaseSupplier",
  "nota fiscal": "invoiceNumber",
  nf: "invoiceNumber",
  observacoes: "notes",
  observacao: "notes",
};

/** Cabeçalho comparável: sem acento, minúsculo, pontuação vira espaço. */
export function headerKey(value: unknown): string {
  return normalizeForSearch(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Texto CSV em linhas de células. Aceita vírgula, ponto e vírgula ou tabulação (o que mais aparece na 1ª linha),
 * aspas com quebra de linha dentro e `""` como aspas. Linhas totalmente vazias saem.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const count = (char: string) => firstLine.split(char).length - 1;
  const delimiter = [";", "\t", ","].reduce((best, char) => (count(char) > count(best) ? char : best), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((cells) => cells.map((value) => value.trim())).filter((cells) => cells.some(Boolean));
}

/** Uma linha da planilha: os valores por cabeçalho comparável (`headerKey`), e o número da linha no arquivo. */
export type ImportRow = { line: number; cells: Record<string, string> };

/** A 1ª linha é o cabeçalho. Devolve as linhas de dados e os cabeçalhos que ninguém reconhece. */
export function tableToRows(table: readonly (readonly string[])[]): { rows: ImportRow[]; headers: string[] } {
  const [head, ...body] = table;
  const headers = (head ?? []).map((value) => String(value ?? "").trim());
  const keys = headers.map(headerKey);
  const rows = body
    .map((cells, index) => ({ line: index + 2, cells: Object.fromEntries(keys.map((key, column) => [key, String(cells[column] ?? "").trim()]).filter(([key]) => key)) as Record<string, string> }))
    .filter((row) => Object.values(row.cells).some(Boolean));
  return { rows, headers };
}

/** Dia da planilha: AAAA-MM-DD, DD/MM/AAAA ou o número de série do Excel (dias desde 30/12/1899). "" = sem data. */
export function parseSheetDay(value: string): string | null | undefined {
  const text = value.trim();
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const serial = Math.floor(Number(text));
    if (serial < 20000 || serial > 80000) return undefined;
    return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10);
  }
  return parseDayLoose(text);
}

const STATUS_BY_TEXT = new Map<string, AssetStatus>(ACTIVE_STATUSES.flatMap((status) => [[headerKey(STATUS_LABEL[status]), status] as const, [headerKey(status), status] as const]));

export type ImportCategory = { id: string; name: string; tracksLampHours: boolean; customFields: CustomFieldDef[] };
export type ImportLocation = { id: string; name: string; label: string };
export type ImportTeam = { id: string; name: string };

export type ImportContext = {
  /** Só o que está ativo (e, das categorias, só as do setor). */
  categories: readonly ImportCategory[];
  locations: readonly ImportLocation[];
  teams: readonly ImportTeam[];
  /** Fornecedores ativos da instituição. */
  suppliers?: readonly ImportTeam[];
  /** Números de patrimônio e etiquetas antigas que já existem (de qualquer setor). */
  takenNumbers: ReadonlySet<string>;
  takenLegacyTags: ReadonlySet<string>;
  /** Contas do portal dos e-mails de responsável que aparecem na planilha (null = sem conta). */
  people: ReadonlyMap<string, Person | null>;
  canSeeCosts: boolean;
};

export type PlannedImportRow = {
  line: number;
  assetNumber: string;
  /** "Marca Modelo", para a prévia. */
  name: string;
  errors: string[];
  /** Presente quando a linha não tem erro. */
  asset?: { fields: AssetFields; locationId: string; locationLabel: string; status: AssetStatus };
};

export type ImportPlan = { rows: PlannedImportRow[]; valid: number; unknownHeaders: string[]; missingHeaders: string[] };

/** Os e-mails de responsável que a planilha cita (para o service procurar as contas antes de planejar). */
export function importEmails(rows: readonly ImportRow[]): string[] {
  const column = columnReader([]);
  return [...new Set(rows.map((row) => normalizeEmail(column(row, "responsibleEmail"))).filter(Boolean))];
}

function columnReader(customFields: readonly CustomFieldDef[]) {
  const custom = new Set(customFields.map((field) => headerKey(field.label)));
  return (row: ImportRow, key: ImportColumnKey): string => {
    for (const [header, value] of Object.entries(row.cells)) {
      if (custom.has(header)) continue;
      if (HEADER_ALIASES[header] === key && value) return value;
    }
    return "";
  };
}

function findByName<T extends { name: string }>(items: readonly T[], text: string): T | null {
  const wanted = headerKey(text);
  return items.find((item) => headerKey(item.name) === wanted) ?? null;
}

/** Local pelo caminho inteiro ("Sede · Bloco A · Sala 12", com qualquer separador) ou só pelo nome, se for único. */
function findLocation(locations: readonly ImportLocation[], text: string): { found: ImportLocation | null; ambiguous: boolean } {
  const wanted = placeKey(text);
  const byLabel = locations.filter((location) => placeKey(location.label) === wanted);
  if (byLabel.length === 1) return { found: byLabel[0], ambiguous: false };
  const byName = locations.filter((location) => placeKey(location.name) === wanted);
  return { found: byName.length === 1 ? byName[0] : null, ambiguous: byName.length > 1 || byLabel.length > 1 };
}

/** Confere todas as linhas. Não grava nada: devolve o que entraria e o que impede cada linha. */
export function planImport(headers: readonly string[], rows: readonly ImportRow[], context: ImportContext): ImportPlan {
  const allCustom = context.categories.flatMap((category) => category.customFields);
  const customHeaders = new Set(allCustom.map((field) => headerKey(field.label)));
  const present = new Set(headers.map(headerKey).filter(Boolean));
  const unknownHeaders = headers.filter((header) => {
    const key = headerKey(header);
    return key && !HEADER_ALIASES[key] && !customHeaders.has(key);
  });
  const missingHeaders = IMPORT_COLUMNS.filter((column) => column.required && ![...present].some((key) => HEADER_ALIASES[key] === column.key)).map((column) => column.header);

  const seenNumbers = new Set<string>();
  const seenTags = new Set<string>();
  const planned = rows.map((row): PlannedImportRow => {
    const errors: string[] = [];
    const categoryText = columnReader([])(row, "category");
    const category = categoryText ? findByName(context.categories, categoryText) : null;
    const read = columnReader(category?.customFields ?? []);
    const cell = (key: ImportColumnKey) => read(row, key);
    if (!categoryText) errors.push("Falta a categoria.");
    else if (!category) errors.push(`Categoria "${categoryText}" não existe neste setor.`);

    const locationText = cell("location");
    const location = locationText ? findLocation(context.locations, locationText) : { found: null, ambiguous: false };
    if (!locationText) errors.push("Falta o local.");
    else if (!location.found) errors.push(location.ambiguous ? `Há mais de um local "${locationText}": escreva o caminho inteiro (Unidade · Bloco · Sala).` : `Local "${locationText}" não existe.`);

    const statusText = cell("status");
    const status = statusText ? (STATUS_BY_TEXT.get(headerKey(statusText)) ?? null) : "in_use";
    if (!status) errors.push(`Situação "${statusText}" inválida. Use: ${ACTIVE_STATUSES.map((item) => STATUS_LABEL[item]).join(", ")}.`);

    const email = normalizeEmail(cell("responsibleEmail"));
    const responsible = email ? (context.people.get(email) ?? null) : null;
    if (email && !responsible) errors.push(`Não há conta no portal com o e-mail ${email}.`);

    const teamText = cell("team");
    const team = teamText ? findByName(context.teams, teamText) : null;
    if (teamText && !team) errors.push(`Equipe "${teamText}" não existe.`);

    const supplierText = cell("purchaseSupplier");
    const supplier = supplierText ? findByName(context.suppliers ?? [], supplierText) : null;
    if (supplierText && !supplier) errors.push(`Fornecedor "${supplierText}" não existe.`);

    const acquiredOn = parseSheetDay(cell("acquiredOn"));
    const warrantyUntil = parseSheetDay(cell("warrantyUntil"));
    if (acquiredOn === undefined) errors.push(`Data de aquisição "${cell("acquiredOn")}" inválida. Use DD/MM/AAAA.`);
    if (warrantyUntil === undefined) errors.push(`Data de garantia "${cell("warrantyUntil")}" inválida. Use DD/MM/AAAA.`);

    const priceText = cell("purchasePrice");
    const price = context.canSeeCosts ? parseCents(priceText) : null;
    if (Number.isNaN(price)) errors.push(`Valor pago "${priceText}" inválido. Use 1.234,56.`);

    const customValues = Object.fromEntries(
      (category?.customFields ?? []).map((field) => {
        const raw = row.cells[headerKey(field.label)] ?? "";
        // Data que o Excel guardou como número de série vira dia antes da regra do campo.
        return [field.key, field.type === "date" ? (parseSheetDay(raw) ?? raw) : raw];
      }),
    );
    const fields = parseAssetFields(
      {
        assetNumber: cell("assetNumber"),
        legacyTag: cell("legacyTag"),
        brand: cell("brand"),
        model: cell("model"),
        serial: cell("serial"),
        custodianName: cell("custodianName"),
        acquiredOn: acquiredOn ?? null,
        warrantyUntil: warrantyUntil ?? null,
        purchasePriceCents: Number.isNaN(price) ? null : price,
        notes: cell("notes"),
        invoiceNumber: cell("invoiceNumber"),
        customValues,
      },
      {
        // Sem categoria, a regra já acusou acima; uma de mentira deixa as outras faltas aparecerem na mesma prévia.
        category: category ? { id: category.id, tracksLampHours: false } : { id: "", tracksLampHours: false },
        canSeeCosts: context.canSeeCosts,
        currentPriceCents: null,
        customFields: category?.customFields ?? [],
        responsible,
        team,
        purchaseSupplier: supplier,
      },
    );
    if (!fields.success) errors.push(fields.error.message);

    const assetNumber = fields.success ? fields.data.assetNumber : normalizeAssetNumber(cell("assetNumber"));
    const legacyTag = fields.success ? fields.data.legacyTag : null;
    if (assetNumber) {
      if (context.takenNumbers.has(assetNumber)) errors.push(`O patrimônio ${assetNumber} já está cadastrado.`);
      else if (seenNumbers.has(assetNumber)) errors.push(`O patrimônio ${assetNumber} aparece mais de uma vez na planilha.`);
      seenNumbers.add(assetNumber);
    }
    if (legacyTag) {
      if (context.takenLegacyTags.has(legacyTag)) errors.push(`A etiqueta antiga ${legacyTag} já está em outro equipamento.`);
      else if (seenTags.has(legacyTag)) errors.push(`A etiqueta antiga ${legacyTag} aparece mais de uma vez na planilha.`);
      seenTags.add(legacyTag);
    }

    const name = [cell("brand"), cell("model")].filter(Boolean).join(" ");
    if (errors.length > 0 || !fields.success || !location.found || !status) return { line: row.line, assetNumber, name, errors };
    return { line: row.line, assetNumber, name, errors: [], asset: { fields: fields.data, locationId: location.found.id, locationLabel: location.found.label, status } };
  });
  return { rows: planned, valid: planned.filter((row) => row.asset).length, unknownHeaders, missingHeaders };
}

/** O modelo para baixar: as colunas fixas e os campos a mais das categorias do setor. Com `;` e BOM, abre no Excel. */
export function importTemplateCsv(customLabels: readonly string[]): string {
  const headers = [...IMPORT_COLUMNS.map((column) => column.header), ...new Set(customLabels)];
  const quote = (value: string) => (/[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return `﻿${headers.map(quote).join(";")}\r\n`;
}
