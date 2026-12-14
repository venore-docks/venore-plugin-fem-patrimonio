import "server-only";
import { requireAccess } from "../../shared/access";
import { PATRIMONIO_PERMISSIONS } from "../../shared/permissions";
import { parseCents } from "../../shared/rules/money";
import { registerIntervention, type RegisterInterventionResult } from "./service";

export type InterventionForm = {
  assetId?: unknown;
  type?: unknown;
  description?: unknown;
  statusAfter?: unknown;
  lampHours?: unknown;
  /** Como a pessoa digitou ("150,00"). */
  labor?: unknown;
};

export async function registerInterventionHandler(input: InterventionForm): Promise<RegisterInterventionResult> {
  const access = await requireAccess(PATRIMONIO_PERMISSIONS.assetsIntervene);
  if (!access.success) return access;
  return registerIntervention(access.data, String(input.assetId ?? ""), {
    type: input.type,
    description: input.description,
    statusAfter: input.statusAfter,
    lampHours: input.lampHours,
    laborCents: parseCents(input.labor, 100_000_000),
  });
}
