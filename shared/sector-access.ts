import type { Person, SectorInfo } from "../contracts/types";
import { capabilitiesFor, normalizeGrants, type Capabilities, type Capability, type MemberRole, type SectorFeature } from "./features";
import { failure } from "./results";

// A pessoa dentro de um setor: o que os casos de uso recebem para decidir. Puro (sem banco nem sessão): quem lê a
// sessão e os vínculos é shared/access.ts.

/** A pessoa dentro de UM setor. */
export type SectorAccess = {
  viewer: Person;
  sector: SectorInfo & { description: string };
  role: MemberRole;
  capabilities: Capabilities;
  can: (capability: Capability) => boolean;
  hasFeature: (feature: SectorFeature) => boolean;
};

export type Access = {
  viewer: Person;
  /** Os setores ativos em que a pessoa atua. Vazio (e sem administrar locais) = sem acesso: as telas respondem "não encontrado". */
  sectors: SectorAccess[];
  /** Administra os locais da instituição (definido em /admin/patrimonio): cria unidades e blocos e mescla locais. */
  isLocationAdmin: boolean;
};

/** Quem entra na tela de locais: quem administra os locais ou administra algum setor (esses só criam e corrigem locais). */
export function canEditPlaces(access: Access): boolean {
  return access.isLocationAdmin || access.sectors.some((item) => item.role === "admin");
}

export function sectorAccessFor(viewer: Person, sector: SectorInfo & { description: string }, role: MemberRole, grants: unknown): SectorAccess {
  const capabilities = capabilitiesFor(sector.features, role, normalizeGrants(grants));
  return {
    viewer,
    sector,
    role,
    capabilities,
    can: (capability) => capabilities[capability],
    hasFeature: (feature) => sector.features.includes(feature),
  };
}

export const ASSET_NOT_FOUND = "Equipamento não encontrado.";
export const STOCK_ITEM_NOT_FOUND = "Item não encontrado.";

/**
 * Segunda conferência, já com a linha lida ou travada pelo service: o registro é mesmo do setor de quem pediu? Quem
 * não é do setor recebe "não encontrado": nem a existência do registro é revelada.
 */
export function outsideSector(access: SectorAccess, row: { sectorId: string } | null, message: string) {
  return !row || row.sectorId !== access.sector.id ? failure("NOT_FOUND", message) : null;
}
