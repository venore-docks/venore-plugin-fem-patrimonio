import Link from "next/link";
import { getPluginAdminPageData } from "@venore/plugin-sdk/admin";
import { AdminAccessDenied, AdminPageHeader, Button } from "@venore/plugin-sdk/ui";
import { getCatalogHandler } from "../../features/manage-catalog/handler";
import { HOME } from "../../shared/links";
import { CategoriesAdmin, LocationsAdmin } from "../ui/catalog-admin";

// /admin/patrimonio: os cadastros de apoio (locais e categorias). Quem entra é quem tem patrimonio.settings.manage
// (o gate da seção vem do manifest). Os papéis das equipes são montados em /admin/rbac, com as permissões do plugin.
export default async function PatrimonioAdminPage() {
  const gate = await getPluginAdminPageData("patrimonio");
  if (!gate.granted) {
    return <AdminAccessDenied message="Você não tem permissão para administrar o Patrimônio." />;
  }
  const catalog = await getCatalogHandler();
  if (!catalog.success) {
    return <p className="text-sm text-destructive">Erro ao carregar os cadastros: {catalog.error.message}</p>;
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Patrimônio"
        description="Locais e categorias usados no cadastro dos equipamentos. As permissões de cada equipe ficam em Papéis e permissões."
        actions={
          <Button variant="outline" asChild>
            <Link href={HOME}>Abrir o Patrimônio</Link>
          </Button>
        }
      />
      <LocationsAdmin locations={catalog.data.locations} />
      <CategoriesAdmin categories={catalog.data.categories} />
    </div>
  );
}
