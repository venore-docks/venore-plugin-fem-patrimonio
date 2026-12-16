import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { Person, PlacesData } from "../../contracts/types";
import { requirePlaces, requirePlatformAdmin } from "../../shared/access";
import { findPortalPerson } from "../../shared/people";
import {
  addPlaceAdmin,
  getPlaces,
  listPlaceAdmins,
  mergeLocations,
  removePlaceAdmin,
  reverseMerge,
  saveArea,
  saveLocation,
  saveUnit,
  type MergeResult,
  type ReverseMergeResult,
  type SaveAreaInput,
  type SaveLocationInput,
  type SaveUnitInput,
} from "./service";

// Tela de locais (/patrimonio/locais): quem administra os locais faz tudo; quem administra algum setor cria e corrige
// locais. A lista de quem administra os locais é definida em /admin/patrimonio (permissão do RBAC do core).

export async function getPlacesHandler(): Promise<OperationResult<PlacesData>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return getPlaces(access.data.isLocationAdmin);
}

export async function saveLocationHandler(input: SaveLocationInput): Promise<OperationResult<{ id: string }>> {
  const access = await requirePlaces("edit");
  if (!access.success) return access;
  return saveLocation({ ...input, id: input.id ? String(input.id) : null });
}

export async function saveUnitHandler(input: SaveUnitInput): Promise<OperationResult<{ id: string }>> {
  const access = await requirePlaces("manage");
  if (!access.success) return access;
  return saveUnit({ ...input, id: input.id ? String(input.id) : null });
}

export async function saveAreaHandler(input: SaveAreaInput): Promise<OperationResult<{ id: string }>> {
  const access = await requirePlaces("manage");
  if (!access.success) return access;
  return saveArea({ ...input, id: input.id ? String(input.id) : null });
}

export async function mergeLocationsHandler(input: { fromId?: unknown; toId?: unknown }): Promise<MergeResult> {
  const access = await requirePlaces("manage");
  if (!access.success) return access;
  return mergeLocations(access.data.viewer, { fromId: input.fromId, toId: input.toId });
}

export async function reverseMergeHandler(input: { mergeId?: unknown; reason?: unknown }): Promise<ReverseMergeResult> {
  const access = await requirePlaces("manage");
  if (!access.success) return access;
  return reverseMerge(access.data.viewer, { mergeId: input.mergeId, reason: input.reason });
}

export async function listPlaceAdminsHandler(): Promise<OperationResult<Person[]>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return listPlaceAdmins();
}

export async function addPlaceAdminHandler(input: { email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return addPlaceAdmin(admin.data, { email: input.email }, findPortalPerson);
}

export async function removePlaceAdminHandler(input: { email?: unknown }): Promise<OperationResult<{ email: string }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return removePlaceAdmin({ email: input.email });
}
