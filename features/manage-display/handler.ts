import "server-only";
import { cache } from "react";
import type { OperationResult } from "@venore/plugin-sdk";
import { requirePlatformAdmin } from "../../shared/access";
import { DEFAULT_BADGE_SETTINGS, type BadgeSettings } from "../../shared/rules/badges";
import { getMediaAsset, getMediaAssetUrls } from "@venore/plugin-sdk/media";
import { getBadgeSettings, getLabelLogo, saveBadgeSettings, saveLabelLogo, saveLabelLogoMedia, type LabelLogoSettings } from "./service";

/** Cores dos selos para as telas de quem já está dentro do setor (leitura sem permissão própria: é só aparência). */
export const badgeSettingsForViewer = cache(async (): Promise<BadgeSettings> => {
  const result = await getBadgeSettings();
  return result.success ? result.data : DEFAULT_BADGE_SETTINGS;
});

/** A logo da etiqueta impressa. Leitura sem permissão própria: quem chega à folha já passou pela porta dela. */
export const labelLogoForViewer = cache(async (): Promise<LabelLogoSettings> => getLabelLogo());

/** O endereço da imagem enviada para a logo (a mídia é pública), ou null se não há imagem ou ela sumiu da biblioteca. */
export async function labelLogoMediaUrl(mediaId: string): Promise<string | null> {
  const result = await getMediaAssetUrls({ ids: [mediaId] });
  return result.success ? (result.data[mediaId] ?? null) : null;
}

/** A imagem enviada, no formato do seletor de mídia, para a tela do admin. */
export async function labelLogoMediaForAdmin(mediaId: string | null): Promise<{ id: string; filename: string; url: string; contentType: string } | null> {
  if (!mediaId) return null;
  const result = await getMediaAsset({ id: mediaId });
  if (!result.success || !result.data) return null;
  const { id, filename, url, contentType } = result.data;
  return { id, filename, url, contentType };
}

export async function saveLabelLogoMediaHandler(input: { mediaId?: unknown }): Promise<OperationResult<{ mediaId: string | null }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return saveLabelLogoMedia(input);
}

export async function saveLabelLogoHandler(input: { labelLogo?: unknown }): Promise<OperationResult<{ labelLogo: boolean }>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return saveLabelLogo(input);
}

export async function saveBadgeSettingsHandler(input: { labelTone?: unknown; assetNumberTone?: unknown }): Promise<OperationResult<BadgeSettings>> {
  const admin = await requirePlatformAdmin();
  if (!admin.success) return admin;
  return saveBadgeSettings(input);
}
