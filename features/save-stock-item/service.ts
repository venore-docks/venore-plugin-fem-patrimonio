import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { SectorAccess } from "../../shared/sector-access";
import { STOCK_ITEM_NOT_FOUND, outsideSector } from "../../shared/sector-access";
import { failure, ok } from "../../shared/results";
import { parseStockItemFields, planStockMovement, type StockItemInput } from "../../shared/rules/stock";
import { inTransaction, type Unit } from "../../shared/stores/unit-of-work";

export type StockItemForm = StockItemInput & { locationId?: unknown };
export type SaveStockItemResult = OperationResult<{ itemId: string }>;

/** O local é opcional; quando vem, precisa existir e estar ativo (ou ser o que o item já tem). */
async function readLocation(unit: Unit, raw: unknown, currentId: string | null): Promise<OperationResult<string | null>> {
  const id = String(raw ?? "");
  if (!id) return ok(null);
  if (id === currentId) return ok(id);
  const location = await unit.findLocation(id);
  return location?.active ? ok(location.id) : failure("VALIDATION", "Local inválido.");
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || String(value).trim() === "" || String(value).trim() === "0";
}

// Cadastro de um item de estoque. O que já existe na prateleira entra como a primeira movimentação ("Saldo inicial"),
// para o saldo sempre bater com a soma do histórico.
export async function registerStockItem(access: SectorAccess, input: StockItemForm & { initialQuantity?: unknown; unitCostCents?: number | null }): Promise<SaveStockItemResult> {
  const sectorId = access.sector.id;
  return inTransaction(async (unit) => {
    const location = await readLocation(unit, input.locationId, null);
    if (!location.success) return location;
    const fields = parseStockItemFields(input, location.data);
    if (!fields.success) return fields;
    if (await unit.stockNameTaken(sectorId, fields.data.name, null)) return failure("DUPLICATE", `Já existe o item "${fields.data.name}" neste setor.`);

    const item = await unit.insertStockItem(sectorId, fields.data);
    if (!isBlank(input.initialQuantity)) {
      const plan = planStockMovement(
        { id: item.id, quantity: 0, active: true },
        { type: "in", quantity: input.initialQuantity, unitCostCents: input.unitCostCents, note: "Saldo inicial" },
        { canSeeCosts: access.can("viewCosts") },
      );
      if (!plan.success) return plan;
      await unit.insertStockMovement({ ...plan.data, itemId: item.id, actor: access.viewer });
      await unit.updateStockItem(item.id, { quantity: plan.data.balanceAfter, ...(plan.data.unitCostCents !== null ? { lastUnitCostCents: plan.data.unitCostCents } : {}) });
    }
    return ok({ itemId: item.id });
  });
}

// Correção do cadastro do item (nome, código, unidade, local, mínimo, observações) e desativar/reativar. O saldo não
// muda aqui: só por movimentação.
export async function editStockItem(access: SectorAccess, input: StockItemForm & { itemId: string; active?: unknown }): Promise<SaveStockItemResult> {
  return inTransaction(async (unit) => {
    const item = await unit.lockStockItem(input.itemId);
    const outside = outsideSector(access, item, STOCK_ITEM_NOT_FOUND);
    if (outside || !item) return outside ?? failure("NOT_FOUND", STOCK_ITEM_NOT_FOUND);
    const location = await readLocation(unit, input.locationId, item.locationId);
    if (!location.success) return location;
    const fields = parseStockItemFields(input, location.data);
    if (!fields.success) return fields;
    if (fields.data.name.toLowerCase() !== item.name.toLowerCase() && (await unit.stockNameTaken(item.sectorId, fields.data.name, item.id))) {
      return failure("DUPLICATE", `Já existe o item "${fields.data.name}" neste setor.`);
    }
    await unit.updateStockItem(item.id, { ...fields.data, ...(input.active === undefined ? {} : { active: Boolean(input.active) }) });
    return ok({ itemId: item.id });
  });
}
