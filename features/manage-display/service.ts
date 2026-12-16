import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { failure, ok } from "../../shared/results";
import { parseBadgeSettings, type BadgeSettings } from "../../shared/rules/badges";
import { getMediaAsset } from "@venore/plugin-sdk/media";
import { readBadgeSettings, readLabelLogo, writeBadgeSettings, writeLabelLogo, writeLabelLogoMedia } from "../../shared/stores/settings-store";

export type LabelLogoSettings = { enabled: boolean; mediaId: string | null };

// Cores dos selos do código da etiqueta e do número de patrimônio, e a logo na etiqueta impressa (/admin/patrimonio).

export async function getLabelLogo(): Promise<LabelLogoSettings> {
  return readLabelLogo();
}

/** A imagem da logo da etiqueta: um arquivo de imagem da biblioteca de mídia, ou nenhum (volta a valer a da marca). */
export async function saveLabelLogoMedia(input: { mediaId?: unknown }): Promise<OperationResult<{ mediaId: string | null }>> {
  if (input.mediaId === null || input.mediaId === "") {
    await writeLabelLogoMedia(null);
    return ok({ mediaId: null });
  }
  if (typeof input.mediaId !== "string") return failure("VALIDATION", "Escolha uma imagem.");
  const media = await getMediaAsset({ id: input.mediaId });
  if (!media.success || !media.data) return failure("NOT_FOUND", "Imagem não encontrada na biblioteca de mídia.");
  if (!media.data.contentType.startsWith("image/")) return failure("VALIDATION", "A logo precisa ser uma imagem (PNG, JPG ou SVG).");
  await writeLabelLogoMedia(media.data.id);
  return ok({ mediaId: media.data.id });
}

export async function saveLabelLogo(input: { labelLogo?: unknown }): Promise<OperationResult<{ labelLogo: boolean }>> {
  if (typeof input.labelLogo !== "boolean") return failure("VALIDATION", "Diga se a logo entra na etiqueta.");
  await writeLabelLogo(input.labelLogo);
  return ok({ labelLogo: input.labelLogo });
}

export async function getBadgeSettings(): Promise<OperationResult<BadgeSettings>> {
  return ok(await readBadgeSettings());
}

export async function saveBadgeSettings(input: { labelTone?: unknown; assetNumberTone?: unknown }): Promise<OperationResult<BadgeSettings>> {
  const settings = parseBadgeSettings(input);
  if (!settings) return failure("VALIDATION", "Escolha uma das cores da lista.");
  await writeBadgeSettings(settings);
  return ok(settings);
}
