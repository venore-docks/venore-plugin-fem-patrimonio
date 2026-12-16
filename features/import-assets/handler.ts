import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { ImportPreview } from "../../contracts/types";
import { requireSector } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import { confirmImport, previewImport, type ImportResult } from "./service";

// Importar é de quem administra o setor: são muitos cadastros de uma vez.

export async function previewImportHandler(input: { sector?: unknown; table?: unknown }): Promise<OperationResult<ImportPreview>> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return previewImport(access.data, { table: input.table }, findPortalPerson);
}

export async function confirmImportHandler(input: { sector?: unknown; table?: unknown }): Promise<ImportResult> {
  const access = await requireSector({ slug: String(input.sector ?? "") }, "manageSector");
  if (!access.success) return access;
  return confirmImport(access.data, { table: input.table }, findPortalPerson);
}
