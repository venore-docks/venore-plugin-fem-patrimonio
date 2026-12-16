import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { failure, ok } from "../../shared/results";
import { parseBadgeSettings, type BadgeSettings } from "../../shared/rules/badges";
import { readBadgeSettings, readLabelLogo, writeBadgeSettings, writeLabelLogo } from "../../shared/stores/settings-store";

// Cores dos selos do código da etiqueta e do número de patrimônio, e a logo na etiqueta impressa (/admin/patrimonio).

export async function getLabelLogo(): Promise<boolean> {
  return readLabelLogo();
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
