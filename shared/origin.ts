import "server-only";
import { headers } from "next/headers";

// Endereço absoluto do portal (https://exemplo.com), para o QR da etiqueta. SITE_URL tem prioridade, como no core
// (platform/seo/site-origin.ts): o Host da requisição vem do navegador. Sem SITE_URL, usa o host da requisição.

function normalizeOrigin(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export async function getSiteOrigin(): Promise<string> {
  const configured = normalizeOrigin(process.env.SITE_URL);
  if (configured) return configured;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const proto = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return normalizeOrigin(`${proto}://${host}`) ?? "http://localhost:3000";
}
