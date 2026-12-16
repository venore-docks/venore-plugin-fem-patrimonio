import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@venore/plugin-sdk";
import { displaySettings } from "../../database/schema";
import { DEFAULT_BADGE_SETTINGS, isBadgeTone, type BadgeSettings } from "../rules/badges";

// Aparência dos códigos (configuração da instituição). Uma linha só; sem linha, valem os padrões.

const ROW_ID = "main";

export async function readBadgeSettings(): Promise<BadgeSettings> {
  const [row] = await db.select().from(displaySettings).where(eq(displaySettings.id, ROW_ID)).limit(1);
  if (!row) return DEFAULT_BADGE_SETTINGS;
  return {
    labelTone: isBadgeTone(row.labelTone) ? row.labelTone : DEFAULT_BADGE_SETTINGS.labelTone,
    assetNumberTone: isBadgeTone(row.assetNumberTone) ? row.assetNumberTone : DEFAULT_BADGE_SETTINGS.assetNumberTone,
  };
}

export async function writeBadgeSettings(settings: BadgeSettings): Promise<void> {
  const values = { id: ROW_ID, labelTone: settings.labelTone, assetNumberTone: settings.assetNumberTone, updatedAt: new Date() };
  await db.insert(displaySettings).values(values).onConflictDoUpdate({ target: displaySettings.id, set: values });
}
