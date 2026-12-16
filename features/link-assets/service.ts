import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { AssetLinkView } from "../../contracts/types";
import { findAssetIdByCode } from "../../shared/find-asset-by-code";
import { failure, ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { linkRelation, planLink } from "../../shared/rules/links";
import type { SectorAccess } from "../../shared/sector-access";
import { ASSET_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { findAssetRecord } from "../../shared/stores/asset-store";
import { listActiveLinks } from "../../shared/stores/link-store";
import { inTransaction, type Unit } from "../../shared/stores/unit-of-work";

// Vínculos entre equipamentos do mesmo setor (o monitor que faz parte de uma estação, o carregador de um notebook).
// Um vínculo não se apaga: é desfeito, e fica com quem criou e quem desfez.

const LINK_NOT_FOUND = "Vínculo não encontrado.";
/** Até onde sobe a cadeia "faz parte de" ao conferir se o vínculo fecharia um ciclo. */
const MAX_DEPTH = 20;

export async function getAssetLinks(access: SectorAccess, assetId: string): Promise<AssetLinkView[]> {
  const links = await listActiveLinks(assetId);
  const views = await Promise.all(
    links.map(async (link): Promise<AssetLinkView | null> => {
      const other = await findAssetRecord(link.assetId === assetId ? link.relatedAssetId : link.assetId);
      if (!other || other.sectorId !== access.sector.id) return null;
      return {
        id: link.id,
        relation: linkRelation(link, assetId),
        note: link.note,
        other: { id: other.id, assetNumber: other.assetNumber, name: assetDisplayName(other), locationName: other.locationName, status: other.status },
      };
    }),
  );
  return views.flatMap((view) => (view ? [view] : []));
}

/** De quem o equipamento faz parte, subindo a cadeia. */
async function ancestorsOf(unit: Unit, assetId: string): Promise<string[]> {
  const chain: string[] = [];
  let current = assetId;
  for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
    const parent = (await unit.activeLinksOf(current)).find((link) => link.kind === "part_of" && link.assetId === current);
    if (!parent || chain.includes(parent.relatedAssetId)) break;
    chain.push(parent.relatedAssetId);
    current = parent.relatedAssetId;
  }
  return chain;
}

export type AddAssetLinkInput = { assetId: string; otherCode?: unknown; kind?: unknown; note?: unknown };

/** `otherCode`: número de patrimônio, etiqueta QR ou etiqueta antiga do outro equipamento. */
export async function addAssetLink(access: SectorAccess, input: AddAssetLinkInput): Promise<OperationResult<{ linkId: string }>> {
  const { assetId: otherId } = await findAssetIdByCode(input.otherCode);
  return inTransaction(async (unit) => {
    // Os dois equipamentos travados, sempre na mesma ordem (pelo id), para dois vínculos cruzados não se travarem.
    const [firstId, secondId] = [input.assetId, otherId ?? input.assetId].sort();
    const first = await unit.lockAsset(firstId);
    const second = secondId === firstId ? first : await unit.lockAsset(secondId);
    const asset = first?.id === input.assetId ? first : second;
    const other = otherId ? (first?.id === otherId ? first : second) : null;
    const outside = outsideSector(access, asset, ASSET_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", ASSET_NOT_FOUND);
    const plan = planLink(asset, other, input, await unit.activeLinksOf(asset.id), other ? await ancestorsOf(unit, other.id) : []);
    if (!plan.success) return plan;
    const link = await unit.insertAssetLink({ ...plan.data, actor: access.viewer });
    return ok({ linkId: link.id });
  });
}

export async function removeAssetLink(access: SectorAccess, input: { linkId: string }, now: Date = new Date()): Promise<OperationResult<{ linkId: string }>> {
  return inTransaction(async (unit) => {
    const link = await unit.findAssetLink(input.linkId);
    if (!link) return failure("NOT_FOUND", LINK_NOT_FOUND);
    const asset = await unit.lockAsset(link.assetId);
    const outside = outsideSector(access, asset, LINK_NOT_FOUND);
    if (outside || !asset) return outside ?? failure("NOT_FOUND", LINK_NOT_FOUND);
    if (link.removedAt) return failure("NOTHING_CHANGED", "Este vínculo já foi desfeito.");
    await unit.removeAssetLink(link.id, { removedAt: now, removedByName: access.viewer.name });
    return ok({ linkId: link.id });
  });
}
