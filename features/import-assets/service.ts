import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { ImportPreview } from "../../contracts/types";
import type { FindPerson } from "../../shared/people";
import { failure, ok } from "../../shared/results";
import { normalizeCustomDefs } from "../../shared/rules/custom-fields";
import { IMPORT_MAX_ROWS, importEmails, planImport, tableToRows, type ImportPlan } from "../../shared/rules/import";
import type { SectorAccess } from "../../shared/sector-access";
import { listAssetKeys } from "../../shared/stores/asset-store";
import { listCategories } from "../../shared/stores/catalog-store";
import { listLocationPlaces } from "../../shared/stores/place-store";
import { listSuppliers } from "../../shared/stores/supplier-store";
import { listTeams } from "../../shared/stores/team-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// Importação de equipamentos por planilha. A prévia confere tudo e não grava; a confirmação confere de novo (o banco
// pode ter mudado entre as duas) e grava só as linhas sem erro, todas numa transação: ou entram todas, ou nenhuma.

/** A tabela como a tela leu do arquivo: a 1ª linha é o cabeçalho. */
export type ImportInput = { table: unknown };

function readTable(input: unknown): OperationResult<string[][]> {
  if (!Array.isArray(input) || input.length < 2) return failure("VALIDATION", "A planilha precisa do cabeçalho e de pelo menos uma linha.");
  const table = input.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "").slice(0, 1000)) : []));
  if (table.length - 1 > IMPORT_MAX_ROWS) return failure("VALIDATION", `A planilha tem ${table.length - 1} linhas. Importe até ${IMPORT_MAX_ROWS} por vez.`);
  return ok(table);
}

async function plan(access: SectorAccess, input: ImportInput, findPerson: FindPerson): Promise<OperationResult<ImportPlan>> {
  if (!access.hasFeature("assets")) return failure("FEATURE_OFF", "Este setor não usa equipamentos.");
  const table = readTable(input.table);
  if (!table.success) return table;
  const { rows, headers } = tableToRows(table.data);
  if (rows.length === 0) return failure("VALIDATION", "A planilha não tem linhas preenchidas.");
  const [categories, locations, teams, keys, suppliers] = await Promise.all([listCategories(access.sector.id), listLocationPlaces(), listTeams(), listAssetKeys(), listSuppliers()]);
  const people = new Map(await Promise.all(importEmails(rows).map(async (email) => [email, await findPerson(email)] as const)));
  return ok(
    planImport(headers, rows, {
      categories: categories.filter((row) => row.active).map((row) => ({ id: row.id, name: row.name, tracksLampHours: row.tracksLampHours, customFields: normalizeCustomDefs(row.customFields) })),
      locations: locations.filter((place) => place.active).map((place) => ({ id: place.id, name: place.name, label: place.label })),
      teams: teams.filter((team) => team.active).map((team) => ({ id: team.id, name: team.name })),
      suppliers: suppliers.filter((supplier) => supplier.active).map((supplier) => ({ id: supplier.id, name: supplier.name })),
      takenNumbers: new Set(keys.map((key) => key.assetNumber)),
      takenLegacyTags: new Set(keys.flatMap((key) => (key.legacyTag ? [key.legacyTag] : []))),
      people,
      canSeeCosts: access.can("viewCosts"),
    }),
  );
}

function toPreview(planned: ImportPlan): ImportPreview {
  return {
    total: planned.rows.length,
    valid: planned.valid,
    unknownHeaders: planned.unknownHeaders,
    missingHeaders: planned.missingHeaders,
    rows: planned.rows.map((row) => ({ line: row.line, assetNumber: row.assetNumber, name: row.name, locationLabel: row.asset?.locationLabel ?? "", errors: row.errors })),
  };
}

export async function previewImport(access: SectorAccess, input: ImportInput, findPerson: FindPerson): Promise<OperationResult<ImportPreview>> {
  const planned = await plan(access, input, findPerson);
  return planned.success ? ok(toPreview(planned.data)) : planned;
}

export type ImportResult = OperationResult<{ imported: number; skipped: number }>;

export async function confirmImport(access: SectorAccess, input: ImportInput, findPerson: FindPerson, now: Date = new Date()): Promise<ImportResult> {
  const planned = await plan(access, input, findPerson);
  if (!planned.success) return planned;
  const valid = planned.data.rows.flatMap((row) => (row.asset ? [row.asset] : []));
  if (valid.length === 0) return failure("VALIDATION", "Nenhuma linha pode ser importada. Corrija a planilha e envie de novo.");
  const sectorId = access.sector.id;
  return inTransaction(async (unit) => {
    for (const row of valid) {
      const hasResponsible = Boolean(row.fields.responsibleEmail || row.fields.teamId);
      const asset = await unit.insertAsset({ ...row.fields, sectorId, locationId: row.locationId, status: row.status, labelCode: null, responsibleSince: hasResponsible ? now : null });
      await unit.insertEvent({ assetId: asset.id, type: "registered", data: { kind: "registered", labelCode: null, locationName: row.locationLabel, status: row.status }, laborCents: null, actor: access.viewer });
    }
    return ok({ imported: valid.length, skipped: planned.data.rows.length - valid.length });
  });
}
