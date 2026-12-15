import "server-only";
import { requireSector } from "../../shared/access";
import { getHome, type GetHomeResult } from "./service";

export async function getHomeHandler(sector: string): Promise<GetHomeResult> {
  const access = await requireSector({ slug: sector });
  if (!access.success) return access;
  return getHome(access.data);
}
