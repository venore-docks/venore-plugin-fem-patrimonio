"use client";

import { Printer } from "lucide-react";
import { Button } from "@venore/plugin-sdk/ui";

export function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()}>
      <Printer className="size-4" />
      Imprimir
    </Button>
  );
}
