import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { LabelResolution } from "../../contracts/types";
import type { Access } from "../../shared/sector-access";
import { ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { LEGACY_TAG_MAX, isLabelCode, normalizeLabelCode } from "../../shared/rules/labels";
import { findAssetByLegacyTag, listUnlabeledAssetRecords } from "../../shared/stores/asset-store";
import { findLabel } from "../../shared/stores/label-store";
import { findSector } from "../../shared/stores/sector-store";
import { formatAssetNumber } from "../../shared/rules/asset-number";

export type ResolveLabelResult = OperationResult<LabelResolution>;

// Para onde uma etiqueta lida (QR ou código digitado) leva. A etiqueta é do setor que gerou o lote dela. Quem não atua
// nesse setor fica sabendo só o nome dele: nenhum dado do item sai daqui. Um código que não é de etiqueta do Patrimônio
// pode ser a etiqueta patrimonial antiga (sem QR) de um equipamento: leva à ficha dele, com a mesma separação por setor.
export async function resolveLabel(access: Access, rawCode: unknown): Promise<ResolveLabelResult> {
  const code = normalizeLabelCode(rawCode).slice(0, LEGACY_TAG_MAX);
  const label = isLabelCode(code) ? await findLabel(code) : null;
  if (!label) return resolveLegacyTag(access, code);

  const owner = access.sectors.find((item) => item.sector.id === label.sectorId);
  const assetTarget = label.targetType === "asset" && label.targetId ? label.targetId : null;
  // Etiqueta em uso por algo que a pessoa não vê (outro setor, ou um tipo de alvo que ainda não tem tela).
  if (!owner || (label.targetType && !(assetTarget && owner.can("viewAssets")))) {
    const sector = owner?.sector ?? (await findSector(label.sectorId));
    return ok({ kind: "other_sector", code, sectorName: sector?.name ?? "outro setor" });
  }
  if (assetTarget) return ok({ kind: "asset", code, assetId: assetTarget, sectorSlug: owner.sector.slug });

  const canRegister = owner.can("registerAssets");
  const unlabeled = canRegister ? await listUnlabeledAssetRecords(owner.sector.id) : [];
  return ok({
    kind: "free",
    code,
    batchId: label.batchId,
    createdAt: label.createdAt.toISOString(),
    sectorSlug: owner.sector.slug,
    sectorName: owner.sector.name,
    canRegister,
    unlabeled: unlabeled.map((record) => ({ id: record.id, label: `${formatAssetNumber(record.assetNumber)} · ${assetDisplayName(record)} · ${record.locationName}` })),
  });
}

async function resolveLegacyTag(access: Access, code: string): Promise<ResolveLabelResult> {
  const asset = code ? await findAssetByLegacyTag(code) : null;
  if (!asset) return ok({ kind: "not_found", code });
  const owner = access.sectors.find((item) => item.sector.id === asset.sectorId);
  if (!owner || !owner.can("viewAssets")) {
    const sector = owner?.sector ?? (await findSector(asset.sectorId));
    return ok({ kind: "other_sector", code, sectorName: sector?.name ?? "outro setor" });
  }
  return ok({ kind: "asset", code, assetId: asset.id, sectorSlug: owner.sector.slug });
}
