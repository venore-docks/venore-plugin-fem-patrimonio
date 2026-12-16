"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@venore/plugin-sdk/ui";
import type { LocationOption } from "../../contracts/types";
import { inventoryHref } from "../../shared/links";
import { startInventoryAction } from "../actions";
import { FIELD_CLASS } from "./fields";

// Começar a conferência de um local. Se já há uma aberta nesse local, abre ela.
export function StartInventory({ sector, locations }: { sector: string; locations: LocationOption[] }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [locationId, setLocationId] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await startInventoryAction({ sector, locationId });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          router.push(inventoryHref(sector, result.data.inventoryId));
        });
      }}
    >
      <label className="min-w-56 flex-1 space-y-1.5 text-sm">
        <span className="block font-medium text-foreground">Local a conferir</span>
        <select value={locationId} onChange={(event) => setLocationId(event.target.value)} className={FIELD_CLASS} required>
          <option value="">Escolha o local…</option>
          {locations
            .filter((location) => location.active)
            .map((location) => (
              <option key={location.id} value={location.id}>
                {location.label}
              </option>
            ))}
        </select>
      </label>
      <Button type="submit" disabled={busy}>
        Começar conferência
      </Button>
    </form>
  );
}
