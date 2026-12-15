import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAdminView } from "../../contracts/types";
import { requirePlatformAdmin } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import { addSectorAdmin, listSectorsForAdmin, removeSectorAdmin, saveSector, type SaveSectorInput } from "./service";

// /admin/patrimonio: tudo aqui exige a permissão do RBAC do core (patrimonio.settings.manage).

export async function listSectorsForAdminHandler(): Promise<OperationResult<SectorAdminView[]>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return listSectorsForAdmin();
}

export async function saveSectorHandler(input: SaveSectorInput): Promise<OperationResult<{ id: string; slug: string }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return saveSector({ ...input, id: input.id ? String(input.id) : null });
}

export async function addSectorAdminHandler(input: { sectorId?: unknown; email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return addSectorAdmin(admin.data, { sectorId: String(input.sectorId ?? ""), email: input.email }, findPortalPerson);
}

export async function removeSectorAdminHandler(input: { sectorId?: unknown; email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return removeSectorAdmin({ sectorId: String(input.sectorId ?? ""), email: input.email });
}
