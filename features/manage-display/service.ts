import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import { failure, ok } from "../../shared/results";
import { parseBadgeSettings, type BadgeSettings } from "../../shared/rules/badges";
import { readBadgeSettings, writeBadgeSettings } from "../../shared/stores/settings-store";

// Cores dos selos do código da etiqueta e do número de patrimônio (/admin/patrimonio).

export async function getBadgeSettings(): Promise<OperationResult<BadgeSettings>> {
  return ok(await readBadgeSettings());
}

export async function saveBadgeSettings(input: { labelTone?: unknown; assetNumberTone?: unknown }): Promise<OperationResult<BadgeSettings>> {
  const settings = parseBadgeSettings(input);
  if (!settings) return failure("VALIDATION", "Escolha uma das cores da lista.");
  await writeBadgeSettings(settings);
  return ok(settings);
}
