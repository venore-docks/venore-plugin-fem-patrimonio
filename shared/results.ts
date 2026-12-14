import type { OperationResult } from "@venore/plugin-sdk";

// Formato de resultado do Venore Docks. Puro (o import acima é só de tipo).

export function ok<T>(data: T): OperationResult<T> {
  return { success: true, data };
}

export function failure(code: string, message: string): { success: false; error: { code: string; message: string } } {
  return { success: false, error: { code, message } };
}

export type Failure = ReturnType<typeof failure>;
