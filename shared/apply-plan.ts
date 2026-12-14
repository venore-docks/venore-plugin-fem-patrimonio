import "server-only";
import type { AssetPlan, Person } from "../contracts/types";
import type { Unit } from "./stores/unit-of-work";

/** Grava o que as regras decidiram: a mudança no equipamento e o registro no histórico. Devolve o id do registro. */
export async function applyPlan(unit: Unit, assetId: string, plan: AssetPlan, actor: Person, reversesEventId?: string): Promise<string> {
  if (Object.keys(plan.patch).length > 0) await unit.updateAsset(assetId, plan.patch);
  const event = await unit.insertEvent({ assetId, type: plan.event.type, data: plan.event.data, laborCents: plan.event.laborCents, actor, reversesEventId });
  return event.id;
}
