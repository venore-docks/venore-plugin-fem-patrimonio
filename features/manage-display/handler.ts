import "server-only";
import { cache } from "react";
import type { OperationResult } from "@venore/plugin-sdk";
import { requirePlatformAdmin } from "../../shared/access";
import { DEFAULT_BADGE_SETTINGS, type BadgeSettings } from "../../shared/rules/badges";
import { getBadgeSettings, getLabelLogo, saveBadgeSettings, saveLabelLogo } from "./service";

/** Cores dos selos para as telas de quem já está dentro do setor (leitura sem permissão própria: é só aparência). */
export const badgeSettingsForViewer = cache(async (): Promise<BadgeSettings> => {
  const result = await getBadgeSettings();
  return result.success ? result.data : DEFAULT_BADGE_SETTINGS;
});

/** A logo entra na etiqueta impressa? Leitura sem permissão própria: quem chega à folha já passou pela porta dela. */
export const labelLogoForViewer = cache(async (): Promise<boolean> => getLabelLogo());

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
