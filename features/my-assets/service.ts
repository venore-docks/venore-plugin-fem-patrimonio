import "server-only";
import type { OperationResult } from "@venore/plugin-sdk";
import type { MyAsset, Person } from "../../contracts/types";
import { normalizeFeatures } from "../../shared/features";
import { failure, ok } from "../../shared/results";
import { assetDisplayName } from "../../shared/rules/assets";
import { acceptanceValid, termText } from "../../shared/rules/responsibility";
import { findAssetRecord, listResponsibleAssetRecords } from "../../shared/stores/asset-store";
import { listSectors } from "../../shared/stores/sector-store";
import { latestAcceptances, listTeamsOf } from "../../shared/stores/team-store";
import { inTransaction } from "../../shared/stores/unit-of-work";

// "Meus equipamentos": o que está sob a responsabilidade da pessoa (dela ou de uma equipe dela), de todos os setores.
// Só leitura do essencial, SEM valores, e nada de outros equipamentos: quem entra aqui pode não atuar em setor algum.

const NOT_MINE = "Equipamento não encontrado.";

export async function listMyAssets(viewer: Person): Promise<OperationResult<MyAsset[]>> {
  const teams = await listTeamsOf(viewer.email);
  const [records, sectors] = await Promise.all([listResponsibleAssetRecords(viewer.email, teams.map((team) => team.id)), listSectors()]);
  const acceptances = await latestAcceptances(records.map((record) => record.id), viewer.email);
  const sectorOf = new Map(sectors.map((sector) => [sector.id, sector]));
  return ok(
    records
      .filter((record) => record.status !== "retired")
      .map((record) => {
        const sector = sectorOf.get(record.sectorId);
        const name = assetDisplayName(record);
        const usesTerm = sector ? normalizeFeatures(sector.features).includes("responsibility_term") : false;
        const accepted = acceptances.get(record.id);
        const valid = acceptanceValid(accepted, record.responsibleSince);
        return {
          id: record.id,
          assetNumber: record.assetNumber,
          labelCode: record.labelCode ?? null,
          name,
          serial: record.serial,
          locationName: record.locationName,
          status: record.status,
          sectorSlug: sector?.slug ?? "",
          sectorName: sector?.name ?? "",
          viaTeamName: record.responsibleEmail === viewer.email ? null : record.teamName,
          since: record.responsibleSince ? record.responsibleSince.toISOString() : null,
          term: usesTerm ? { text: termText({ assetNumber: record.assetNumber, name, sectorName: sector?.name ?? "" }), acceptedAt: valid && accepted ? accepted.toISOString() : null } : null,
        };
      }),
  );
}

/** A pessoa confirma o termo de um equipamento sob a responsabilidade dela. Outro equipamento responde "não encontrado". */
export async function acceptTerm(viewer: Person, input: { assetId: unknown }, now: Date = new Date()): Promise<OperationResult<{ assetId: string }>> {
  const assetId = String(input.assetId ?? "");
  const [record, teams, sectors] = await Promise.all([findAssetRecord(assetId), listTeamsOf(viewer.email), listSectors()]);
  const mine = record && (record.responsibleEmail === viewer.email || (record.teamId !== null && teams.some((team) => team.id === record.teamId)));
  if (!record || !mine) return failure("NOT_FOUND", NOT_MINE);
  const sector = sectors.find((item) => item.id === record.sectorId);
  if (!sector || !normalizeFeatures(sector.features).includes("responsibility_term")) return failure("FEATURE_OFF", "Este setor não usa termo de responsabilidade.");
  const latest = (await latestAcceptances([record.id], viewer.email)).get(record.id);
  if (acceptanceValid(latest, record.responsibleSince)) return ok({ assetId: record.id });
  const text = termText({ assetNumber: record.assetNumber, name: assetDisplayName(record), sectorName: sector.name });
  return inTransaction(async (unit) => {
    await unit.insertAcceptance({ assetId: record.id, person: viewer, termText: text, acceptedAt: now });
    return ok({ assetId: record.id });
  });
}
