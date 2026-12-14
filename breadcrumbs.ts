import type { BreadcrumbSegmentDefinition } from "@venore/plugin-sdk";
import { dynamicBreadcrumbSegment, staticBreadcrumbSegment } from "@venore/plugin-sdk";

// Trilha das telas do Patrimônio e do admin.
export const patrimonioBreadcrumbSegments: BreadcrumbSegmentDefinition[] = [
  staticBreadcrumbSegment({ key: "patrimonio.admin", segments: ["admin", "patrimonio"], label: "Patrimônio" }),
  staticBreadcrumbSegment({ key: "patrimonio.public", segments: ["patrimonio"], label: "Patrimônio" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.read", segments: ["patrimonio", "ler"], label: "Ler etiqueta" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.assets", segments: ["patrimonio", "equipamentos"], label: "Equipamentos" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.assets.new", segments: ["patrimonio", "equipamentos", "novo"], label: "Cadastrar" }),
  dynamicBreadcrumbSegment({
    key: "patrimonio.public.asset",
    segments: ["patrimonio", "equipamentos", ":assetId"],
    paramName: "assetId",
    // Número de patrimônio (só para quem pode ver equipamentos). Import preguiçoso: este arquivo entra nos registros
    // do core.
    resolveLabel: async (assetId) => {
      const { getAssetHandler } = await import("./features/get-asset/handler");
      const result = await getAssetHandler(assetId);
      return result.success ? result.data.assetNumber : null;
    },
  }),
  staticBreadcrumbSegment({ key: "patrimonio.public.asset.intervention", segments: ["patrimonio", "equipamentos", ":assetId", "intervencao"], label: "Intervenção" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.asset.edit", segments: ["patrimonio", "equipamentos", ":assetId", "editar"], label: "Corrigir cadastro" }),
  staticBreadcrumbSegment({ key: "patrimonio.public.labels", segments: ["patrimonio", "etiquetas"], label: "Etiquetas" }),
  dynamicBreadcrumbSegment({ key: "patrimonio.public.batch", segments: ["patrimonio", "etiquetas", ":lote"], paramName: "lote", resolveLabel: (lote) => (/^\d+$/.test(lote) ? `Lote ${lote}` : null) }),
];
