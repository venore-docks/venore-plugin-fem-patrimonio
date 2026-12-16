import Link from "next/link";
import { getPluginAdminPageData } from "@venore/plugin-sdk/admin";
import { AdminAccessDenied, AdminPageHeader, Button } from "@venore/plugin-sdk/ui";
import { getBrandConfig } from "@venore/plugin-sdk/brand";
import { badgeSettingsForViewer, labelLogoForViewer, labelLogoMediaForAdmin } from "../../features/manage-display/handler";
import { listPlaceAdminsHandler } from "../../features/manage-places/handler";
import { listSectorsForAdminHandler } from "../../features/manage-sectors/handler";
import { HOME } from "../../shared/links";
import { BadgeSettingsAdmin } from "../ui/badge-settings";
import { LabelPrintSettingsAdmin } from "../ui/label-print-settings";
import { PlaceAdmins } from "../ui/place-admins";
import { SectorsAdmin } from "../ui/sectors-admin";

// /admin/patrimonio serve só para isto: criar setores, escolher os recursos de cada um, dizer quem o administra, quem
// administra os locais da instituição, as cores dos selos e se a etiqueta impressa leva a logo.
// Quem entra é quem tem patrimonio.settings.manage (o gate da seção vem do manifest). O dia a dia (agentes,
// categorias, locais, relatórios) é do administrador de cada setor, em /patrimonio. Esta permissão NÃO dá acesso a
// /patrimonio: para usar um setor, a pessoa precisa ser administradora ou agente dele.
export default async function PatrimonioAdminPage() {
  const gate = await getPluginAdminPageData("patrimonio");
  if (!gate.granted) {
    return <AdminAccessDenied message="Você não tem permissão para administrar o Patrimônio." />;
  }
  const [sectors, placeAdmins, badges, labelLogo, brand] = await Promise.all([listSectorsForAdminHandler(), listPlaceAdminsHandler(), badgeSettingsForViewer(), labelLogoForViewer(), getBrandConfig("svg")]);
  const logoMedia = await labelLogoMediaForAdmin(labelLogo.mediaId);
  if (!sectors.success) {
    return <p className="text-sm text-destructive">Erro ao carregar os setores: {sectors.error.message}</p>;
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Patrimônio"
        description="Setores, os recursos de cada um e quem os administra. Só entra em /patrimonio quem é administrador ou agente de algum setor; os agentes são incluídos pelo administrador do setor."
        actions={
          <Button variant="outline" asChild>
            <Link href={HOME}>Abrir o Patrimônio</Link>
          </Button>
        }
      />
      <SectorsAdmin sectors={sectors.data} />
      <BadgeSettingsAdmin settings={badges} />
      {/* A logo padrão do core (/brand/...) não é a marca da instituição. */}
      <LabelPrintSettingsAdmin labelLogo={labelLogo.enabled} media={logoMedia} hasBrandLogo={Boolean(brand.logoUrl && !brand.logoUrl.startsWith("/brand/"))} />
      {placeAdmins.success ? <PlaceAdmins admins={placeAdmins.data} /> : <p className="text-sm text-destructive">Erro ao carregar os administradores de locais: {placeAdmins.error.message}</p>}
    </div>
  );
}
