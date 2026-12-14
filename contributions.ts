import type { PluginContributions } from "@venore/plugin-sdk";
import { patrimonioBreadcrumbSegments } from "./breadcrumbs";

export const patrimonioContributions: PluginContributions = {
  breadcrumbSegments: patrimonioBreadcrumbSegments,
};
