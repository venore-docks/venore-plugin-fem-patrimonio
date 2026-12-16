import type { OperationResult } from "@venore/plugin-sdk";
import { ASSET_LINK_KINDS, type AssetLinkKind, type AssetLinkRelation } from "../../contracts/types";
import { failure, ok } from "../results";
import { cleanText } from "./text";

// Vínculos entre equipamentos do mesmo setor. Puro. `part_of`: A faz parte de B (o monitor de uma estação);
// `related`: usados juntos. Um vínculo não se apaga: é desfeito (fica com quem e quando).

export type LinkState = { id: string; assetId: string; relatedAssetId: string; kind: AssetLinkKind };

export const LINK_LABEL: Record<AssetLinkRelation, string> = { part_of: "Faz parte de", has_part: "Tem como parte", related: "Usado junto com" };

export function isLinkKind(value: unknown): value is AssetLinkKind {
  return typeof value === "string" && (ASSET_LINK_KINDS as readonly string[]).includes(value);
}

/** Como o vínculo aparece na ficha de `assetId`. */
export function linkRelation(link: LinkState, assetId: string): AssetLinkRelation {
  if (link.kind === "related") return "related";
  return link.assetId === assetId ? "part_of" : "has_part";
}

/**
 * `links`: vínculos ativos de `asset`. `otherAncestors`: de quem `other` faz parte, subindo a cadeia (para um
 * equipamento não virar parte de uma parte dele mesmo).
 */
export function planLink(
  asset: { id: string; sectorId: string },
  other: { id: string; sectorId: string } | null,
  input: { kind?: unknown; note?: unknown },
  links: readonly LinkState[],
  otherAncestors: readonly string[],
): OperationResult<{ assetId: string; relatedAssetId: string; kind: AssetLinkKind; note: string }> {
  if (!other || other.sectorId !== asset.sectorId) return failure("NOT_FOUND", "Não há equipamento com esse número neste setor.");
  if (other.id === asset.id) return failure("VALIDATION", "Escolha outro equipamento: este é o próprio.");
  if (!isLinkKind(input.kind)) return failure("VALIDATION", "Escolha o tipo de vínculo.");
  if (links.some((link) => link.assetId === other.id || link.relatedAssetId === other.id)) return failure("DUPLICATE", "Estes dois equipamentos já estão vinculados. Desfaça o vínculo atual para trocar o tipo.");
  if (input.kind === "part_of") {
    if (links.some((link) => link.kind === "part_of" && link.assetId === asset.id)) return failure("ALREADY_PART", "Este equipamento já faz parte de outro. Desfaça esse vínculo antes.");
    if (otherAncestors.includes(asset.id)) return failure("CYCLE", "O outro equipamento já faz parte deste. Um equipamento não pode ser parte de uma parte dele.");
  }
  return ok({ assetId: asset.id, relatedAssetId: other.id, kind: input.kind, note: cleanText(input.note, 120) });
}
