import "server-only";
import { requireSector } from "../../shared/access";
import { getReport, type GetReportResult } from "./service";

export async function getReportHandler(input: { sector: string; days?: string }): Promise<GetReportResult> {
  const access = await requireSector({ slug: input.sector }, "manageSector");
  if (!access.success) return access;
  return getReport(access.data, Number(input.days));
}
