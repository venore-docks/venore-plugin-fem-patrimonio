import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight, Pencil, Plus, Wrench } from "lucide-react";
import { isPluginActive } from "@venore/plugin-sdk";
import { getCurrentUser } from "@venore/plugin-sdk/auth";
import { Button, Input, cn } from "@venore/plugin-sdk/ui";
import { RETIRED, type AssetDetail, type Capability, type Count } from "../../contracts/types";
import { getAssetHandler } from "../../features/get-asset/handler";
import { getHomeHandler } from "../../features/get-home/handler";
import { badgeSettingsForViewer, labelLogoForViewer, labelLogoMediaUrl } from "../../features/manage-display/handler";
import { getLabelBatchHandler, listLabelBatchesHandler } from "../../features/get-label-sheet/handler";
import { getReportHandler } from "../../features/get-report/handler";
import { getStockItemHandler } from "../../features/get-stock-item/handler";
import { listAssetsHandler } from "../../features/list-assets/handler";
import { LIST_LIMIT } from "../../features/list-assets/service";
import { listStockHandler } from "../../features/list-stock/handler";
import { STOCK_LIST_LIMIT } from "../../features/list-stock/service";
import { getCatalogHandler } from "../../features/manage-catalog/handler";
import { listSectorMembersHandler } from "../../features/manage-members/handler";
import { resolveLabelHandler } from "../../features/resolve-label/handler";
import { getPlacesHandler } from "../../features/manage-places/handler";
import { getInventoriesHandler, getInventoryHandler } from "../../features/inventory/handler";
import { getAssetLinksHandler } from "../../features/link-assets/handler";
import { getSuppliersHandler } from "../../features/manage-suppliers/handler";
import { getAssetTicketsHandler } from "../../features/ticket-assets/handler";
import { getTeamsHandler } from "../../features/manage-teams/handler";
import { listMyAssetsHandler } from "../../features/my-assets/handler";
import { getAccess, requireMyAssets, type Access, type SectorAccess } from "../../shared/access";
import { canEditPlaces } from "../../shared/sector-access";
import { formatDay, formatWhen, todayIso } from "../../shared/dates";
import { FEATURE_INFO, ROLE_LABEL, grantsFor } from "../../shared/features";
import {
  ASSET_FILTERS,
  HOME,
  REPORT_PERIODS,
  assetHref,
  assetsHref,
  batchHref,
  assetLabelPrintHref,
  batchPrintHref,
  editAssetHref,
  editStockItemHref,
  importAssetsHref,
  interventionHref,
  labelHref,
  labelsHref,
  manageHref,
  myAssetsHref,
  newAssetHref,
  newStockItemHref,
  parseAssetFilter,
  placesHref,
  readHref,
  reportHref,
  sectorHref,
  stockHref,
  stockItemHref,
  inventoriesHref,
  inventoryHref,
  suppliersHref,
  teamsHref,
  withQuery,
} from "../../shared/links";
import { getBrandConfig } from "@venore/plugin-sdk/brand";
import { qrImage } from "../../shared/label-image";
import { getSiteOrigin } from "../../shared/origin";
import { LEGACY_TAG_MAX, formatLabelCode, isLabelCode, normalizeLabelCode } from "../../shared/rules/labels";
import { maintenanceLine } from "../../shared/rules/events";
import { IMPORT_MAX_ROWS, importTemplateCsv } from "../../shared/rules/import";
import { centsToInput, formatCents } from "../../shared/rules/money";
import { plural } from "../../shared/rules/text";
import { AcceptTerm } from "../ui/accept-term";
import { AgentsAdmin } from "../ui/agents-admin";
import { ImportAssets } from "../ui/import-assets";
import { AssetLinks } from "../ui/asset-links";
import { InventoryBoard } from "../ui/inventory-board";
import { StartInventory } from "../ui/start-inventory";
import { SuppliersAdmin } from "../ui/suppliers-admin";
import { TeamsAdmin } from "../ui/teams-admin";
import { AssetForm } from "../ui/asset-form";
import { AssetMoreActions } from "../ui/asset-more-actions";
import { AssetRemoveActions } from "../ui/asset-remove-actions";
import { CategoriesAdmin } from "../ui/catalog-admin";
import { PlacesAdmin } from "../ui/places-admin";
import { FIELD_CLASS } from "../ui/fields";
import { GenerateLabelsForm } from "../ui/generate-labels-form";
import { InterventionForm } from "../ui/intervention-form";
import { LinkLabelForm } from "../ui/link-label-form";
import { LabelSheet, type SheetLine } from "../ui/label-sheet";
import { ReadLabelForm } from "../ui/read-label-form";
import { ReverseEvent } from "../ui/reverse-event";
import { StockItemForm } from "../ui/stock-item-form";
import { StockMovementForm } from "../ui/stock-movement-form";
import { LabelImage } from "../views/label-image";
import { AssetCodes, LabelBadge } from "../views/code-badge";
import { formatAssetNumber } from "../../shared/rules/asset-number";
import { AssetRow, DataLine, EMPTY_CLASS, Frame, LIST_CLASS, Notice, ROW_CLASS, ROW_LINK_CLASS, SectionTitle, StatusBadge, StockRow, type SectorNav } from "../views/shared";

// Telas do Patrimônio, dentro da casca do portal (menos a folha de impressão, que fica em /ext). Só entra quem atua em
// algum setor (administrador ou agente); tudo que é de um setor fica em /patrimonio/<setor>/... Cada tela confere de
// novo o que a pessoa pode naquele setor; sem acesso, responde "não encontrado".

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type SectorParams = Promise<{ setor: string }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Plugin ativo e pessoa logada (senão vai ao login e volta). `mine`: tem a permissão de "Meus equipamentos". */
async function enterLogged(returnPath: string): Promise<{ access: Access; mine: boolean }> {
  if (!(await isPluginActive("patrimonio"))) notFound();
  const user = await getCurrentUser();
  if (!user.success || !user.data) redirect(`/login?callbackUrl=${encodeURIComponent(returnPath)}`);
  const [access, mine] = await Promise.all([getAccess(), requireMyAssets()]);
  if (!access.success) notFound();
  return { access: access.data, mine: mine.success };
}

/** Além de logada, a pessoa atua em pelo menos um setor (ou cuida dos locais). */
async function enter(returnPath: string): Promise<Access> {
  const { access } = await enterLogged(returnPath);
  if (access.sectors.length === 0 && !access.isLocationAdmin) notFound();
  return access;
}

function navFor(access: Access, current: SectorAccess): SectorNav {
  return { slug: current.sector.slug, name: current.sector.name, capabilities: current.capabilities, features: current.sector.features, many: access.sectors.length > 1 };
}

type Entered = { access: Access; current: SectorAccess; nav: SectorNav; slug: string };

/** Entra num setor pelo endereço. Quem não atua nele (ou não tem a capacidade da tela) recebe "não encontrado". */
async function enterSector(setor: string, returnPath: (slug: string) => string, capability?: Capability): Promise<Entered> {
  const access = await enter(returnPath(setor));
  const current = access.sectors.find((item) => item.sector.slug === setor);
  if (!current || (capability && !current.can(capability))) notFound();
  return { access, current, nav: navFor(access, current), slug: current.sector.slug };
}

/** O registro aberto é de outro setor da pessoa (endereço antigo ou digitado): leva ao endereço certo. */
function keepInSector(entered: Entered, sectorId: string, hrefIn: (slug: string) => string) {
  if (sectorId === entered.current.sector.id) return;
  const owner = entered.access.sectors.find((item) => item.sector.id === sectorId);
  if (!owner) notFound();
  redirect(hrefIn(owner.sector.slug));
}

function Problem({ message }: { message: string }) {
  return <p className={EMPTY_CLASS}>{message}</p>;
}

// ---------------------------------------------------------------------------------------------------------------
// Entrada: os setores da pessoa

export async function HomePage() {
  const { access, mine } = await enterLogged(HOME);
  if (access.sectors.length === 0 && !access.isLocationAdmin) {
    if (!mine) notFound();
    redirect(myAssetsHref);
  }
  if (access.sectors.length === 1 && !access.isLocationAdmin && !mine) redirect(sectorHref(access.sectors[0].sector.slug));
  if (access.sectors.length === 0 && !mine) redirect(placesHref);
  return (
    <Frame tab="home" nav={null} title="Patrimônio" subtitle="Escolha onde quer trabalhar agora." width="medium">
      <ul className={LIST_CLASS}>
        {access.sectors.map(({ sector, role }) => (
          <li key={sector.id}>
            <Link href={sectorHref(sector.slug)} className={ROW_LINK_CLASS}>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium text-foreground">{sector.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {ROLE_LABEL[role]} · {sector.description || sector.features.map((feature) => FEATURE_INFO[feature].label).join(", ")}
                </span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        ))}
        {mine && (
          <li>
            <Link href={myAssetsHref} className={ROW_LINK_CLASS}>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium text-foreground">Meus equipamentos</span>
                <span className="block truncate text-xs text-muted-foreground">O que está sob a sua responsabilidade ou de uma equipe sua</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        )}
        {canEditPlaces(access) && (
          <li>
            <Link href={teamsHref} className={ROW_LINK_CLASS}>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium text-foreground">Equipes</span>
                <span className="block truncate text-xs text-muted-foreground">Quem responde junto por equipamentos: uma lista para todos os setores</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        )}
        {canEditPlaces(access) && (
          <li>
            <Link href={suppliersHref} className={ROW_LINK_CLASS}>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium text-foreground">Fornecedores e assistências</span>
                <span className="block truncate text-xs text-muted-foreground">De quem se compra e quem conserta: uma lista para todos os setores</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        )}
        {canEditPlaces(access) && (
          <li>
            <Link href={placesHref} className={ROW_LINK_CLASS}>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium text-foreground">Locais da instituição</span>
                <span className="block truncate text-xs text-muted-foreground">Unidades, blocos e salas: uma lista para todos os setores</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
            </Link>
          </li>
        )}
      </ul>
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Locais da instituição (quem administra os locais ou algum setor)

export async function PlacesPage() {
  const access = await enter(placesHref);
  if (!canEditPlaces(access)) notFound();
  const result = await getPlacesHandler();
  return (
    <Frame
      tab="home"
      nav={null}
      title="Locais da instituição"
      subtitle={access.isLocationAdmin ? "FEM > Unidade > Bloco > Sala. Você administra os locais: cria unidades e blocos e mescla duplicados." : "FEM > Unidade > Bloco > Sala. Você pode criar e corrigir locais; unidades, blocos e mesclas são de quem administra os locais."}
      back={access.sectors.length > 0 ? { href: HOME, label: "Patrimônio" } : undefined}
      actions={
        <Link href={teamsHref} className="text-sm text-muted-foreground hover:underline">
          Equipes
        </Link>
      }
      width="medium"
    >
      {result.success ? <PlacesAdmin data={result.data} /> : <Problem message={result.error.message} />}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Equipes da instituição (a mesma porta dos locais)

export async function TeamsPage() {
  const access = await enter(teamsHref);
  if (!canEditPlaces(access)) notFound();
  const result = await getTeamsHandler();
  return (
    <Frame
      tab="home"
      nav={null}
      title="Equipes"
      subtitle="Uma equipe responde junto por equipamentos, de qualquer setor. Cada pessoa dela vê esses equipamentos em Meus equipamentos."
      back={{ href: HOME, label: "Patrimônio" }}
      width="medium"
    >
      {result.success ? <TeamsAdmin teams={result.data} /> : <Problem message={result.error.message} />}
    </Frame>
  );
}

export async function SuppliersPage() {
  const access = await enter(suppliersHref);
  if (!canEditPlaces(access)) notFound();
  const result = await getSuppliersHandler();
  return (
    <Frame
      tab="home"
      nav={null}
      title="Fornecedores e assistências"
      subtitle="De quem se compra e para onde o equipamento vai em manutenção. Uma lista para todos os setores."
      back={{ href: HOME, label: "Patrimônio" }}
      width="medium"
    >
      {result.success ? <SuppliersAdmin suppliers={result.data} /> : <Problem message={result.error.message} />}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Meus equipamentos (permissão do RBAC; cada pessoa vê só o que é dela, sem valores)

export async function MyAssetsPage() {
  const { access, mine } = await enterLogged(myAssetsHref);
  if (!mine) notFound();
  const [result, badges] = await Promise.all([listMyAssetsHandler(), badgeSettingsForViewer()]);
  const inPatrimonio = access.sectors.length > 0 || access.isLocationAdmin;
  const frame = { tab: "home" as const, nav: null, title: "Meus equipamentos", width: "medium" as const, back: inPatrimonio ? { href: HOME, label: "Patrimônio" } : undefined };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const assets = result.data;
  const pending = assets.filter((asset) => asset.term && !asset.term.acceptedAt).length;
  return (
    <Frame
      {...frame}
      subtitle={
        assets.length === 0
          ? undefined
          : `${plural(assets.length, "equipamento", "equipamentos")} sob a sua responsabilidade${pending > 0 ? ` · ${pending === 1 ? "1 termo para aceitar" : `${pending} termos para aceitar`}` : ""}`
      }
    >
      {assets.length === 0 ? (
        <p className={EMPTY_CLASS}>Nenhum equipamento está sob a sua responsabilidade. Quando um setor indicar você (ou uma equipe sua) como responsável, ele aparece aqui.</p>
      ) : (
        <ul className={LIST_CLASS}>
          {assets.map((asset) => {
            const ownSector = access.sectors.find((item) => item.sector.slug === asset.sectorSlug && item.can("viewAssets"));
            return (
              <li key={asset.id} className="space-y-3 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">{asset.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <AssetCodes labelCode={asset.labelCode} assetNumber={asset.assetNumber} settings={badges} size="sm" />
                      <span className="min-w-0 truncate">{[asset.serial ? `série ${asset.serial}` : null, asset.locationName, asset.sectorName].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[asset.viaTeamName ? `Pela equipe ${asset.viaTeamName}` : "Em seu nome", asset.since ? `desde ${formatDay(asset.since.slice(0, 10))}` : null, asset.term?.acceptedAt ? `termo aceito em ${formatDay(asset.term.acceptedAt.slice(0, 10))}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <StatusBadge status={asset.status} />
                  {ownSector && (
                    <Link href={assetHref(asset.sectorSlug, asset.id)} className="text-sm text-muted-foreground hover:underline">
                      Abrir ficha
                    </Link>
                  )}
                </div>
                {asset.term && !asset.term.acceptedAt && <AcceptTerm assetId={asset.id} text={asset.term.text} />}
              </li>
            );
          })}
        </ul>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Início do setor

export async function SectorHomePage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, sectorHref);
  const [result, badges] = await Promise.all([getHomeHandler(slug), badgeSettingsForViewer()]);
  const frame = { tab: "home" as const, nav, title: current.sector.name };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const { assets, stock } = result.data;
  const attentionHref = withQuery(assetsHref(slug), { filtro: "atencao" });
  const lowHref = withQuery(stockHref(slug), { filtro: "baixo" });

  return (
    <Frame
      {...frame}
      subtitle={
        <>
          {assets && (
            <>
              {plural(assets.total, "equipamento", "equipamentos")} ·{" "}
              <Link href={attentionHref} className={cn("underline-offset-2 hover:underline", assets.attentionCount > 0 && "font-medium text-warning")}>
                {assets.attentionCount === 1 ? "1 pede atenção" : `${assets.attentionCount} pedem atenção`}
              </Link>
            </>
          )}
          {assets && stock && " · "}
          {stock && (
            <>
              {plural(stock.total, "item em estoque", "itens em estoque")} ·{" "}
              <Link href={lowHref} className={cn("underline-offset-2 hover:underline", stock.lowCount > 0 && "font-medium text-warning")}>
                {stock.lowCount} no mínimo
              </Link>
            </>
          )}
          {!assets && !stock && current.sector.description}
        </>
      }
    >
      {!assets && !stock && <Notice>Este setor ainda não tem equipamentos nem estoque ligados. Quem liga os recursos do setor é a administração do portal.</Notice>}

      {assets && (
        <section className="space-y-3" aria-labelledby="patrimonio-attention">
          <SectionTitle id="patrimonio-attention">Equipamentos que pedem atenção</SectionTitle>
          {assets.attention.length > 0 ? (
            <ul className={LIST_CLASS}>
              {assets.attention.map((asset) => (
                <AssetRow key={asset.id} sector={slug} asset={asset} badges={badges} />
              ))}
            </ul>
          ) : (
            <p className={EMPTY_CLASS}>{assets.total > 0 ? "Tudo em uso e sem avisos." : "Nenhum equipamento cadastrado ainda."}</p>
          )}
          {assets.attentionCount > assets.attention.length && (
            <Link href={attentionHref} className="inline-block text-sm text-muted-foreground hover:underline">
              Ver os {assets.attentionCount}
            </Link>
          )}
        </section>
      )}

      {stock && (
        <section className="space-y-3" aria-labelledby="patrimonio-low">
          <SectionTitle id="patrimonio-low">Estoque no mínimo</SectionTitle>
          {stock.low.length > 0 ? (
            <ul className={LIST_CLASS}>
              {stock.low.map((item) => (
                <StockRow key={item.id} sector={slug} item={item} />
              ))}
            </ul>
          ) : (
            <p className={EMPTY_CLASS}>{stock.total > 0 ? "Nenhum item no mínimo." : "Nenhum item cadastrado ainda."}</p>
          )}
          {stock.lowCount > stock.low.length && (
            <Link href={lowHref} className="inline-block text-sm text-muted-foreground hover:underline">
              Ver os {stock.lowCount}
            </Link>
          )}
        </section>
      )}

      {assets && assets.activity.length > 0 && (
        <section className="space-y-3" aria-labelledby="patrimonio-activity">
          <SectionTitle id="patrimonio-activity">Atividade recente nos equipamentos</SectionTitle>
          <ul className={LIST_CLASS}>
            {assets.activity.map((item) => (
              <li key={item.eventId}>
                <Link href={assetHref(slug, item.assetId)} className={ROW_LINK_CLASS}>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <AssetCodes labelCode={item.labelCode} assetNumber={item.assetNumber} settings={badges} size="sm" />
                      <span className="min-w-0 truncate">
                        {item.assetName} · {item.actorName}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(item.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Etiqueta: digitar o código e resolver uma leitura

export async function ReadPage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, current } = await enterSector(setor, readHref, "viewAssets");
  if (!current.hasFeature("labels")) notFound();
  return (
    <Frame tab="read" nav={nav} title="Ler etiqueta" subtitle="Cada etiqueta tem um QR e um código de 6 caracteres. Os dois levam ao mesmo lugar." width="narrow">
      <div className="rounded-lg border bg-card p-4 sm:p-6">
        <ReadLabelForm />
      </div>
      <p className="text-sm text-muted-foreground">Se pedir login, a ficha abre logo depois de entrar. A câmera do próprio celular também lê o QR e abre o mesmo endereço.</p>
    </Frame>
  );
}

export async function ResolveLabelPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const access = await enter(labelHref(normalizeLabelCode(codigo).slice(0, LEGACY_TAG_MAX)));
  const result = await resolveLabelHandler(codigo);
  const reader = access.sectors.find((item) => item.hasFeature("labels") && item.can("viewAssets"));
  const again = (
    <Button variant="outline" asChild>
      <Link href={reader ? readHref(reader.sector.slug) : HOME}>{reader ? "Ler outra etiqueta" : "Voltar ao Patrimônio"}</Link>
    </Button>
  );
  const loose = { tab: "read" as const, nav: null, width: "narrow" as const };
  if (!result.success) {
    return (
      <Frame {...loose} title="Etiqueta">
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const label = result.data;
  if (label.kind === "asset") redirect(assetHref(label.sectorSlug, label.assetId));

  if (label.kind === "not_found") {
    return (
      <Frame {...loose} title="Etiqueta não encontrada" subtitle={<span className="font-mono">{formatLabelCode(label.code) || "—"}</span>}>
        <Notice>
          Nenhuma etiqueta do Patrimônio tem este código, e nenhum equipamento tem esta etiqueta patrimonial antiga. Confira se o código foi digitado certo ou se a etiqueta é de outro sistema (fornecedor, outra instituição).
        </Notice>
        {again}
      </Frame>
    );
  }
  if (label.kind === "other_sector") {
    return (
      <Frame {...loose} title="Etiqueta de outro setor" subtitle={<span className="font-mono">{formatLabelCode(label.code)}</span>}>
        <Notice>Esta etiqueta é do setor {label.sectorName}, em que você não atua. Se achou o equipamento fora do lugar, avise esse setor.</Notice>
        {again}
      </Frame>
    );
  }

  const owner = access.sectors.find((item) => item.sector.slug === label.sectorSlug);
  return (
    <Frame
      tab="read"
      nav={owner ? navFor(access, owner) : null}
      width="narrow"
      title="Etiqueta livre"
      subtitle={
        <>
          <span className="font-mono">{formatLabelCode(label.code)}</span> · {label.sectorName} · lote {label.batchId} · gerada {formatWhen(label.createdAt)}
        </>
      }
    >
      {label.canRegister ? (
        <>
          <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
            <p className="text-sm text-foreground">Esta etiqueta ainda não identifica nada. Cadastre o equipamento em que ela foi colada.</p>
            <Button asChild>
              <Link href={newAssetHref(label.sectorSlug, label.code)}>
                <Plus className="size-4" />
                Cadastrar equipamento
              </Link>
            </Button>
          </div>
          {label.unlabeled.length > 0 && (
            <section className="space-y-3" aria-labelledby="patrimonio-link">
              <SectionTitle id="patrimonio-link">Ou é um equipamento já cadastrado, que estava sem etiqueta?</SectionTitle>
              <div className="rounded-lg border bg-card p-4 sm:p-6">
                <LinkLabelForm sector={label.sectorSlug} labelCode={label.code} assets={label.unlabeled} />
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <Notice>Esta etiqueta ainda não identifica nada, e você não cadastra equipamentos em {label.sectorName}. Peça a quem cadastra nesse setor para ler esta etiqueta.</Notice>
          {again}
        </>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Filtros em pílula (listas de equipamentos e de estoque)

function Pills({ label, options }: { label: string; options: { key: string; label: string; href: string; active: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => (
        <Link
          key={option.key}
          href={option.href}
          aria-current={option.active ? "true" : undefined}
          className={cn(
            "inline-flex items-center rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            option.active ? "border-foreground/40 bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {option.label}
        </Link>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Equipamentos: lista

export async function AssetsPage({ params, searchParams }: { params: SectorParams; searchParams: SearchParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, assetsHref, "viewAssets");
  const query = await searchParams;
  const search = first(query.busca) ?? "";
  const locationId = first(query.local) ?? "";
  const filter = parseAssetFilter(first(query.filtro));
  const [result, catalog, badges] = await Promise.all([listAssetsHandler({ sector: slug, search, locationId, filter: filter.key }), getCatalogHandler(slug), badgeSettingsForViewer()]);
  const frame = { tab: "assets" as const, nav, title: "Equipamentos" };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const list = result.data;
  const locations = catalog.success ? catalog.data.locations : [];
  const base = assetsHref(slug);
  const filters = ASSET_FILTERS.filter((option) => !option.loaned || current.hasFeature("loans"));

  return (
    <Frame
      {...frame}
      subtitle={`${plural(list.total, "equipamento", "equipamentos")} em ${plural(list.locationCount, "local", "locais")}.`}
      actions={
        (
          <span className="flex flex-wrap items-center gap-4">
            <Link href={inventoriesHref(slug)} className="text-sm text-muted-foreground hover:underline">
              Conferir local
            </Link>
            {current.can("manageSector") && (
              <Link href={importAssetsHref(slug)} className="text-sm text-muted-foreground hover:underline">
                Importar planilha
              </Link>
            )}
            {current.can("registerAssets") && (
              <Button variant="outline" asChild>
                <Link href={newAssetHref(slug)}>
                  <Plus className="size-4" />
                  Cadastrar
                </Link>
              </Button>
            )}
          </span>
        )
      }
    >
      <form method="get" action={base} className="grid gap-3 sm:grid-cols-[1fr_16rem_auto] sm:items-end">
        {filter.key !== "todos" && <input type="hidden" name="filtro" value={filter.key} />}
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Buscar</span>
          <Input type="search" name="busca" defaultValue={search} placeholder="Etiqueta, patrimônio, modelo, série, local…" maxLength={80} />
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Local</span>
          <select name="local" defaultValue={locationId} className={FIELD_CLASS}>
            <option value="">Todos os locais</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <Pills
        label="Filtrar por situação"
        options={filters.map((option) => ({
          key: option.key,
          label: option.label,
          active: option.key === filter.key,
          href: withQuery(base, { busca: search || undefined, local: locationId || undefined, filtro: option.key === "todos" ? undefined : option.key }),
        }))}
      />

      {list.items.length > 0 ? (
        <ul className={LIST_CLASS}>
          {list.items.map((asset) => (
            <AssetRow key={asset.id} sector={slug} asset={asset} badges={badges} />
          ))}
        </ul>
      ) : (
        <p className={EMPTY_CLASS}>{emptyListText(list, filter.key === "todos" && !search && !locationId)}</p>
      )}
      {list.matched > LIST_LIMIT && (
        <p className="text-xs text-muted-foreground">
          Mostrando os primeiros {LIST_LIMIT} de {list.matched}. Use a busca ou o local para chegar ao que procura.
        </p>
      )}
    </Frame>
  );
}

/** Lista vazia: diz se não há nada cadastrado, se só há baixados ou se foi o filtro que não achou. */
function emptyListText(list: { total: number; retiredCount: number }, unfiltered: boolean): string {
  if (!unfiltered || list.total > 0) return "Nenhum equipamento com esses filtros.";
  if (list.retiredCount > 0) return `Nenhum equipamento ativo no momento. ${plural(list.retiredCount, "baixado", "baixados")} no filtro Baixados.`;
  return "Nenhum equipamento cadastrado ainda.";
}

// ---------------------------------------------------------------------------------------------------------------
// Equipamentos: cadastro e correção

export async function NewAssetPage({ params, searchParams }: { params: SectorParams; searchParams: SearchParams }) {
  const [{ setor }, query] = await Promise.all([params, searchParams]);
  const typed = normalizeLabelCode(first(query.etiqueta));
  const typedLabel = isLabelCode(typed) ? typed : null;
  const { nav, slug, current } = await enterSector(setor, (sector) => newAssetHref(sector, typedLabel), "registerAssets");
  const labelsOn = current.hasFeature("labels");
  const catalog = await getCatalogHandler(slug);
  const frame = { tab: "assets" as const, nav, title: "Cadastrar equipamento", width: "medium" as const, back: { href: assetsHref(slug), label: "Equipamentos" } };
  if (!catalog.success) {
    return (
      <Frame {...frame}>
        <Problem message={catalog.error.message} />
      </Frame>
    );
  }
  const categories = catalog.data.categories.filter((category) => category.active);
  const locations = catalog.data.locations.filter((location) => location.active);
  if (categories.length === 0 || locations.length === 0) {
    return (
      <Frame {...frame}>
        <Notice tone="warning">
          Antes do primeiro equipamento, é preciso cadastrar pelo menos um local e uma categoria.{" "}
          {current.can("manageSector") ? (
            <Link href={manageHref(slug)} className="underline underline-offset-2">
              Abrir a gestão do setor
            </Link>
          ) : (
            "Peça a quem administra o setor."
          )}
        </Notice>
      </Frame>
    );
  }
  return (
    <Frame {...frame} subtitle={labelsOn ? "Dá para cadastrar em pé, na sala, logo depois de colar a etiqueta." : undefined}>
      <AssetForm sector={slug} categories={categories} locations={locations} teams={catalog.data.teams} suppliers={catalog.data.suppliers} canSeeCosts={current.can("viewCosts")} askLabel={labelsOn} scannedLabel={labelsOn ? typedLabel : null} />
    </Frame>
  );
}

// Importar equipamentos de uma planilha (quem administra o setor)
export async function ImportAssetsPage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug } = await enterSector(setor, importAssetsHref, "manageSector");
  const catalog = await getCatalogHandler(slug);
  const frame = { tab: "assets" as const, nav, title: "Importar equipamentos", width: "medium" as const, back: { href: assetsHref(slug), label: "Equipamentos" } };
  if (!catalog.success) {
    return (
      <Frame {...frame}>
        <Problem message={catalog.error.message} />
      </Frame>
    );
  }
  const customLabels = catalog.data.categories.filter((category) => category.active).flatMap((category) => category.customFields.map((field) => field.label));
  return (
    <Frame {...frame} subtitle="A planilha é conferida antes: você vê o que entra e o que precisa de correção, e só então importa.">
      <ImportAssets sector={slug} template={importTemplateCsv(customLabels)} maxRows={IMPORT_MAX_ROWS} />
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Conferência (inventário) de um local

export async function InventoriesPage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug } = await enterSector(setor, inventoriesHref, "viewAssets");
  const [result, catalog] = await Promise.all([getInventoriesHandler(slug), getCatalogHandler(slug)]);
  const frame = { tab: "assets" as const, nav, title: "Conferência de local", width: "medium" as const, back: { href: assetsHref(slug), label: "Equipamentos" } };
  if (!result.success || !catalog.success) {
    return (
      <Frame {...frame}>
        <Problem message={!result.success ? result.error.message : !catalog.success ? catalog.error.message : ""} />
      </Frame>
    );
  }
  return (
    <Frame {...frame} subtitle="Escolha um local e leia as etiquetas do que está lá. No fim, você vê o que não foi encontrado e o que está fora do lugar.">
      <div className="space-y-6">
        <StartInventory sector={slug} locations={catalog.data.locations} />
        {result.data.length > 0 ? (
          <ul className={LIST_CLASS}>
            {result.data.map((inventory) => (
              <li key={inventory.id}>
                <Link href={inventoryHref(slug, inventory.id)} className={ROW_LINK_CLASS}>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">{inventory.locationName}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[
                        inventory.closedAt ? `Encerrada ${formatWhen(inventory.closedAt)}` : `Em andamento, começou ${formatWhen(inventory.startedAt)}`,
                        `${inventory.found} de ${inventory.expected} encontrados`,
                        inventory.outOfPlace > 0 ? `${inventory.outOfPlace} fora do lugar` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={EMPTY_CLASS}>Nenhuma conferência ainda.</p>
        )}
      </div>
    </Frame>
  );
}

export async function InventoryPage({ params }: { params: Promise<{ setor: string; inventoryId: string }> }) {
  const { setor, inventoryId } = await params;
  const { nav, slug } = await enterSector(setor, (sector) => inventoryHref(sector, inventoryId), "viewAssets");
  const result = await getInventoryHandler(slug, inventoryId);
  const back = { href: inventoriesHref(slug), label: "Conferências" };
  if (!result.success) {
    return (
      <Frame tab="assets" nav={nav} title="Conferência" width="medium" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const inventory = result.data;
  return (
    <Frame
      tab="assets"
      nav={nav}
      title={inventory.locationName}
      subtitle={[
        inventory.closedAt ? `Conferência encerrada ${formatWhen(inventory.closedAt)}` : `Conferência em andamento, começou ${formatWhen(inventory.startedAt)} com ${inventory.startedByName}`,
        `${inventory.found} de ${inventory.expected} encontrados`,
      ].join(" · ")}
      width="medium"
      back={back}
    >
      <InventoryBoard sector={slug} inventory={inventory} />
    </Frame>
  );
}

type AssetParams = Promise<{ setor: string; assetId: string }>;

export async function EditAssetPage({ params }: { params: AssetParams }) {
  const { setor, assetId } = await params;
  const entered = await enterSector(setor, (sector) => editAssetHref(sector, assetId), "registerAssets");
  const { nav, slug, current } = entered;
  const [result, catalog] = await Promise.all([getAssetHandler(assetId), getCatalogHandler(slug)]);
  if (!result.success || !catalog.success) {
    return (
      <Frame tab="assets" nav={nav} title="Editar cadastro" width="medium" back={{ href: assetsHref(slug), label: "Equipamentos" }}>
        <Problem message={!result.success ? result.error.message : !catalog.success ? catalog.error.message : ""} />
      </Frame>
    );
  }
  const asset = result.data;
  keepInSector(entered, asset.sectorId, (sector) => editAssetHref(sector, asset.id));
  return (
    <Frame tab="assets" nav={nav} title="Editar cadastro" subtitle={`${asset.name} · as mudanças ficam no histórico`} width="medium" back={{ href: assetHref(slug, asset.id), label: asset.name }}>
      <AssetForm
        sector={slug}
        categories={catalog.data.categories}
        locations={[]}
        teams={catalog.data.teams}
        suppliers={catalog.data.suppliers}
        canSeeCosts={current.can("viewCosts")}
        askLabel={current.hasFeature("labels")}
        editing={{
          assetId: asset.id,
          labelCode: asset.labelCode,
          values: {
            assetNumber: asset.assetNumber,
            legacyTag: asset.legacyTag ?? "",
            categoryId: asset.categoryId,
            brand: asset.brand,
            model: asset.model,
            serial: asset.serial,
            custodianName: asset.custodianName,
            responsibleEmail: asset.responsibleEmail ?? "",
            responsibleName: asset.responsibleName,
            teamId: asset.teamId ?? "",
            customValues: asset.customValues,
            purchaseSupplierId: asset.purchaseSupplierId ?? "",
            invoiceNumber: asset.invoiceNumber,
            acquiredOn: asset.acquiredOn ?? "",
            warrantyUntil: asset.warrantyUntil ?? "",
            purchasePrice: centsToInput(asset.purchasePriceCents),
            lampHours: asset.lampHours === null ? "" : String(asset.lampHours),
            lampLifeHours: asset.lampLifeHours === null ? "" : String(asset.lampLifeHours),
            notes: asset.notes,
          },
        }}
      />
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Equipamentos: ficha e intervenção

function warrantyText(asset: AssetDetail, today: string): string {
  if (!asset.warrantyUntil) return "Sem garantia registrada";
  return asset.warrantyUntil < today ? `Venceu em ${formatDay(asset.warrantyUntil)}` : `Até ${formatDay(asset.warrantyUntil)}`;
}

function lampText(asset: AssetDetail): string | null {
  if (!asset.tracksLampHours || asset.lampHours === null) return null;
  if (!asset.lampLifeHours) return `${asset.lampHours} h`;
  return `${asset.lampHours} de ${asset.lampLifeHours} h (${Math.round((asset.lampHours / asset.lampLifeHours) * 100)}%)`;
}

function Datum({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words text-foreground">{children}</dd>
    </div>
  );
}

type TimelineEntry = { at: string; actorName: string; title: string; lines: string[]; reversed: boolean };

/** Um registro do histórico (de um equipamento ou de um item de estoque). `aside` e `action` vêm de quem chama. */
function TimelineRow({ entry, aside, action }: { entry: TimelineEntry; aside?: string; action?: React.ReactNode }) {
  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className={cn("text-sm font-medium text-foreground", entry.reversed && "text-muted-foreground line-through")}>{entry.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(entry.at)}</span>
      </div>
      {entry.lines.map((line, index) => (
        <p key={index} className={cn("text-sm whitespace-pre-line text-foreground", entry.reversed && "text-muted-foreground")}>
          {line}
        </p>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {entry.actorName}
          {aside && ` · ${aside}`}
          {entry.reversed && " · estornado depois"}
        </span>
        {action}
      </div>
    </li>
  );
}

export async function AssetPage({ params }: { params: AssetParams }) {
  const { setor, assetId } = await params;
  const entered = await enterSector(setor, (sector) => assetHref(sector, assetId), "viewAssets");
  const { nav, slug, current } = entered;
  const result = await getAssetHandler(assetId);
  const back = { href: assetsHref(slug), label: "Equipamentos" };
  if (!result.success) {
    return (
      <Frame tab="assets" nav={nav} title="Equipamento" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const asset = result.data;
  keepInSector(entered, asset.sectorId, (sector) => assetHref(sector, asset.id));
  const retired = asset.status === RETIRED;
  const labelsOn = current.hasFeature("labels");
  const [catalog, origin, tickets, links, badges] = await Promise.all([
    current.can("move") ? getCatalogHandler(slug) : null,
    asset.labelCode ? getSiteOrigin() : null,
    current.hasFeature("tickets") ? getAssetTicketsHandler(asset.id) : [],
    getAssetLinksHandler(asset.id),
    badgeSettingsForViewer(),
  ]);
  const locations = catalog?.success ? catalog.data.locations : [];
  const lamp = lampText(asset);
  const canRetire = current.can("move") && !retired;
  const canDelete = current.can("manageSector");

  return (
    <Frame
      tab="assets"
      nav={nav}
      title={asset.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <AssetCodes labelCode={asset.labelCode} assetNumber={asset.assetNumber} settings={badges} />
          <span>{asset.locationName}</span>
        </span>
      }
      back={back}
      actions={
        current.can("registerAssets") || (current.can("intervene") && !retired) || canRetire || canDelete ? (
          <div className="flex flex-wrap gap-2">
            <AssetRemoveActions assetId={asset.id} assetName={asset.name} assetNumber={asset.assetNumber} canRetire={canRetire} loaned={Boolean(asset.loanedTo)} canDelete={canDelete} afterDeleteHref={assetsHref(slug)} />
            {current.can("registerAssets") && (
              <Button variant="outline" asChild>
                <Link href={editAssetHref(slug, asset.id)}>
                  <Pencil className="size-4" />
                  Editar
                </Link>
              </Button>
            )}
            {current.can("intervene") && !retired && (
              <Button asChild>
                <Link href={interventionHref(slug, asset.id)}>
                  <Wrench className="size-4" />
                  Registrar intervenção
                </Link>
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      {asset.warnings.map((warning) => (
        <Notice key={warning} tone="warning">
          {warning}
        </Notice>
      ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-6">
          <section className="space-y-4 rounded-lg border bg-card p-4 sm:p-6" aria-label="Dados do equipamento">
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-4">
              <Datum label="Situação">
                <StatusBadge status={asset.status} />
              </Datum>
              <Datum label="Local">{asset.locationName}</Datum>
              <Datum label="Categoria">{asset.categoryName}</Datum>
              <Datum label="Responsável">
                {asset.responsibleName || asset.teamName ? [asset.responsibleName, asset.teamName].filter(Boolean).join(" · ") : "—"}
                {asset.responsibleEmail && current.hasFeature("responsibility_term") && (
                  <span className="block text-xs text-muted-foreground">{asset.acceptedAt ? `Termo aceito em ${formatDay(asset.acceptedAt.slice(0, 10))}` : "Termo ainda não aceito"}</span>
                )}
              </Datum>
              {asset.custodianName && <Datum label="Quem usa">{asset.custodianName}</Datum>}
              {asset.customFields.map((field) => (
                <Datum key={field.key} label={field.label}>
                  {/^\d{4}-\d{2}-\d{2}$/.test(field.value) ? formatDay(field.value) : field.value}
                </Datum>
              ))}
              {asset.loanedTo && <Datum label="Emprestado para">{asset.loanDueOn ? `${asset.loanedTo}, até ${formatDay(asset.loanDueOn)}` : asset.loanedTo}</Datum>}
              <Datum label="Número de série">
                <span className="font-mono">{asset.serial || "—"}</span>
              </Datum>
              {asset.legacyTag && (
                <Datum label="Etiqueta antiga">
                  <span className="font-mono">{asset.legacyTag}</span>
                </Datum>
              )}
              <Datum label="Aquisição">{formatDay(asset.acquiredOn)}</Datum>
              {(asset.purchaseSupplierName || asset.invoiceNumber) && <Datum label="Compra">{[asset.purchaseSupplierName, asset.invoiceNumber ? `NF ${asset.invoiceNumber}` : null].filter(Boolean).join(" · ")}</Datum>}
              <Datum label="Garantia">{warrantyText(asset, todayIso())}</Datum>
              {asset.maintenance && (asset.maintenance.dueOn || asset.maintenance.supplierName || asset.maintenance.note) && <Datum label="Manutenção">{maintenanceLine(asset.maintenance)}</Datum>}
              {lamp && <Datum label="Lâmpada">{lamp}</Datum>}
              {(labelsOn || asset.labelCode) && (
                <Datum label="Etiqueta">
                  {asset.labelCode ? (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <LabelBadge code={asset.labelCode} settings={badges} />
                      <a href={assetLabelPrintHref(asset.id)} target="_blank" rel="noreferrer" className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                        Imprimir
                      </a>
                    </span>
                  ) : (
                    "Sem etiqueta"
                  )}
                </Datum>
              )}
            </dl>
            {asset.notes && <p className="text-sm whitespace-pre-line text-muted-foreground">{asset.notes}</p>}
            <AssetMoreActions
              sector={slug}
              assetId={asset.id}
              locationId={asset.locationId}
              status={asset.status}
              loanedTo={asset.loanedTo}
              locations={locations}
              suppliers={catalog?.success ? catalog.data.suppliers : []}
              maintenance={asset.maintenance}
              canMove={current.can("move")}
              canLend={current.can("lend")}
            />
          </section>

          <section className="space-y-3" aria-labelledby="patrimonio-history">
            <SectionTitle id="patrimonio-history" aside={`${plural(asset.events.length, "registro", "registros")}. Nada se apaga: erros se desfazem com estorno.`}>
              Histórico
            </SectionTitle>
            <ul className={LIST_CLASS}>
              {asset.events.map((event) => (
                <TimelineRow key={event.id} entry={event} action={event.canReverse ? <ReverseEvent target={{ eventId: event.id }} /> : undefined} />
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-6">
          {asset.costs && (
            <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="patrimonio-costs">
              <h2 id="patrimonio-costs" className="text-sm font-semibold text-foreground">
                Custos
              </h2>
              <dl className="space-y-2 text-sm">
                <DataLine label="Compra">{formatCents(asset.costs.purchaseCents)}</DataLine>
                <DataLine label="Mão de obra">{formatCents(asset.costs.laborCents)}</DataLine>
                <DataLine label="Total até hoje" strong>
                  {formatCents(asset.costs.totalCents)}
                </DataLine>
              </dl>
            </section>
          )}
          <AssetLinks sector={slug} assetId={asset.id} links={links} canEdit={current.can("registerAssets") && !retired} />
          {tickets.length > 0 && (
            <section className="space-y-3 rounded-lg border bg-card p-4" aria-labelledby="patrimonio-tickets">
              <h2 id="patrimonio-tickets" className="text-sm font-semibold text-foreground">
                Chamados
              </h2>
              <ul className="space-y-3 text-sm">
                {tickets.map((ticket) => (
                  <li key={ticket.ticketId} className="space-y-0.5">
                    {ticket.href ? (
                      <Link href={ticket.href} className="block font-medium text-foreground hover:underline">
                        #{ticket.number} {ticket.title}
                      </Link>
                    ) : (
                      <span className="block font-medium text-foreground">
                        #{ticket.number} {ticket.title}
                      </span>
                    )}
                    <span className="block text-xs text-muted-foreground">{[ticket.stateLabel, `aberto por ${ticket.openedByName}`, formatWhen(ticket.openedAt)].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {asset.labelCode && origin && (
            <section className="space-y-2 rounded-lg border bg-card p-4" aria-label="Etiqueta">
              <LabelImage origin={origin} code={asset.labelCode} className="mx-auto w-40 rounded-md" />
              <p className="text-center text-xs text-muted-foreground">É esta a etiqueta colada no equipamento. A câmera do celular abre esta ficha.</p>
            </section>
          )}
          {labelsOn && !asset.labelCode && !retired && (
            <section className="space-y-1 rounded-lg border border-dashed p-4 text-sm" aria-label="Etiqueta">
              <p className="font-medium text-foreground">Sem etiqueta</p>
              <p className="text-muted-foreground">Cole uma etiqueta nova no equipamento e leia o QR dela: a tela oferece ligar a etiqueta a este cadastro.</p>
            </section>
          )}
        </div>
      </div>
    </Frame>
  );
}

export async function InterventionPage({ params }: { params: AssetParams }) {
  const { setor, assetId } = await params;
  const entered = await enterSector(setor, (sector) => interventionHref(sector, assetId), "intervene");
  const { nav, slug, current } = entered;
  const result = await getAssetHandler(assetId);
  const frame = { tab: "assets" as const, nav, title: "Registrar intervenção", width: "medium" as const };
  if (!result.success) {
    return (
      <Frame {...frame} back={{ href: assetsHref(slug), label: "Equipamentos" }}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const asset = result.data;
  keepInSector(entered, asset.sectorId, (sector) => interventionHref(sector, asset.id));
  return (
    <Frame {...frame} subtitle={`${asset.name} · ${formatAssetNumber(asset.assetNumber)} · ${asset.locationName}`} back={{ href: assetHref(slug, asset.id), label: asset.name }}>
      {asset.status === RETIRED ? (
        <Notice>Este equipamento foi baixado. Para registrar uma intervenção, mude a situação dele na ficha.</Notice>
      ) : (
        <InterventionForm sector={slug} assetId={asset.id} tracksLampHours={asset.tracksLampHours} lampHours={asset.lampHours} canSeeCosts={current.can("viewCosts")} />
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Estoque

const STOCK_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "baixo", label: "No mínimo" },
  { key: "desativados", label: "Desativados" },
];

export async function StockPage({ params, searchParams }: { params: SectorParams; searchParams: SearchParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, stockHref, "viewStock");
  const query = await searchParams;
  const search = first(query.busca) ?? "";
  const filter = STOCK_FILTERS.find((option) => option.key === first(query.filtro)) ?? STOCK_FILTERS[0];
  const result = await listStockHandler({ sector: slug, search, filter: filter.key });
  const frame = { tab: "stock" as const, nav, title: "Estoque" };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const list = result.data;
  const base = stockHref(slug);

  return (
    <Frame
      {...frame}
      subtitle={`${plural(list.total, "item", "itens")} · ${list.lowCount} no mínimo.`}
      actions={
        current.can("registerStock") ? (
          <Button variant="outline" asChild>
            <Link href={newStockItemHref(slug)}>
              <Plus className="size-4" />
              Cadastrar item
            </Link>
          </Button>
        ) : undefined
      }
    >
      <form method="get" action={base} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        {filter.key !== "todos" && <input type="hidden" name="filtro" value={filter.key} />}
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Buscar</span>
          <Input type="search" name="busca" defaultValue={search} placeholder="Nome, código, local…" maxLength={80} />
        </label>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <Pills
        label="Filtrar itens"
        options={STOCK_FILTERS.filter((option) => option.key !== "desativados" || list.inactiveCount > 0 || filter.key === "desativados").map((option) => ({
          key: option.key,
          label: option.label,
          active: option.key === filter.key,
          href: withQuery(base, { busca: search || undefined, filtro: option.key === "todos" ? undefined : option.key }),
        }))}
      />

      {list.items.length > 0 ? (
        <ul className={LIST_CLASS}>
          {list.items.map((item) => (
            <StockRow key={item.id} sector={slug} item={item} />
          ))}
        </ul>
      ) : (
        <p className={EMPTY_CLASS}>{list.total === 0 && filter.key === "todos" && !search ? "Nenhum item cadastrado ainda." : "Nenhum item com esses filtros."}</p>
      )}
      {list.matched > STOCK_LIST_LIMIT && (
        <p className="text-xs text-muted-foreground">
          Mostrando os primeiros {STOCK_LIST_LIMIT} de {list.matched}. Use a busca para chegar ao que procura.
        </p>
      )}
    </Frame>
  );
}

export async function NewStockItemPage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, newStockItemHref, "registerStock");
  const catalog = await getCatalogHandler(slug);
  return (
    <Frame tab="stock" nav={nav} title="Cadastrar item" subtitle="Material contado por quantidade: consumo, peças, livros, uniformes." width="medium" back={{ href: stockHref(slug), label: "Estoque" }}>
      <StockItemForm sector={slug} locations={catalog.success ? catalog.data.locations : []} canSeeCosts={current.can("viewCosts")} />
    </Frame>
  );
}

type StockItemParams = Promise<{ setor: string; itemId: string }>;

function stockFormValues(item: { name: string; code: string; unit: string; locationId: string | null; minQuantity: number; notes: string }) {
  return { name: item.name, code: item.code, unit: item.unit, locationId: item.locationId ?? "", minQuantity: item.minQuantity > 0 ? String(item.minQuantity) : "", notes: item.notes };
}

export async function StockItemPage({ params }: { params: StockItemParams }) {
  const { setor, itemId } = await params;
  const entered = await enterSector(setor, (sector) => stockItemHref(sector, itemId), "viewStock");
  const { nav, slug, current } = entered;
  const result = await getStockItemHandler(itemId);
  const back = { href: stockHref(slug), label: "Estoque" };
  if (!result.success) {
    return (
      <Frame tab="stock" nav={nav} title="Item" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const item = result.data;
  keepInSector(entered, item.sectorId, (sector) => stockItemHref(sector, item.id));

  return (
    <Frame tab="stock" nav={nav} title={item.name} subtitle={[item.code, item.locationName, item.active ? null : "Desativado"].filter(Boolean).join(" · ") || undefined} back={back} width="medium">
      {item.warning && <Notice tone="warning">{item.warning}</Notice>}

      <section className="space-y-4 rounded-lg border bg-card p-4 sm:p-6" aria-label="Dados do item">
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-4">
          <Datum label="Em estoque">
            <span className="text-2xl font-semibold tabular-nums">{item.quantity}</span> <span className="text-muted-foreground">{item.unit}</span>
          </Datum>
          <Datum label="Estoque mínimo">{item.minQuantity > 0 ? `${item.minQuantity} ${item.unit}` : "Sem mínimo"}</Datum>
          <Datum label="Onde fica">{item.locationName ?? "—"}</Datum>
          <Datum label="Código">
            <span className="font-mono">{item.code || "—"}</span>
          </Datum>
          {current.can("viewCosts") && <Datum label="Último custo unitário">{formatCents(item.lastUnitCostCents)}</Datum>}
          {current.can("viewCosts") && <Datum label="Valor em estoque">{formatCents(item.valueCents)}</Datum>}
        </dl>
        {item.notes && <p className="text-sm whitespace-pre-line text-muted-foreground">{item.notes}</p>}
        <StockMovementForm
          sector={slug}
          itemId={item.id}
          unit={item.unit}
          quantity={item.quantity}
          active={item.active}
          values={stockFormValues(item)}
          canMove={current.can("moveStock")}
          canEdit={current.can("registerStock")}
          canSeeCosts={current.can("viewCosts")}
        />
      </section>

      <section className="space-y-3" aria-labelledby="patrimonio-movements">
        <SectionTitle id="patrimonio-movements" aside={`${plural(item.movements.length, "registro", "registros")}. Nada se apaga: erros se desfazem com estorno.`}>
          Movimentações
        </SectionTitle>
        {item.movements.length > 0 ? (
          <ul className={LIST_CLASS}>
            {item.movements.map((movement) => (
              <TimelineRow
                key={movement.id}
                entry={movement}
                aside={`saldo ${movement.balanceAfter} ${item.unit}`}
                action={movement.canReverse ? <ReverseEvent target={{ movementId: movement.id }} /> : undefined}
              />
            ))}
          </ul>
        ) : (
          <p className={EMPTY_CLASS}>Nenhuma movimentação ainda.</p>
        )}
      </section>
    </Frame>
  );
}

export async function EditStockItemPage({ params }: { params: StockItemParams }) {
  const { setor, itemId } = await params;
  const entered = await enterSector(setor, (sector) => editStockItemHref(sector, itemId), "registerStock");
  const { nav, slug, current } = entered;
  const [result, catalog] = await Promise.all([getStockItemHandler(itemId), getCatalogHandler(slug)]);
  if (!result.success) {
    return (
      <Frame tab="stock" nav={nav} title="Corrigir cadastro" width="medium" back={{ href: stockHref(slug), label: "Estoque" }}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const item = result.data;
  keepInSector(entered, item.sectorId, (sector) => editStockItemHref(sector, item.id));
  return (
    <Frame tab="stock" nav={nav} title="Corrigir cadastro" subtitle={`${item.name} · o saldo muda só por entrada, saída ou ajuste`} width="medium" back={{ href: stockItemHref(slug, item.id), label: item.name }}>
      <StockItemForm sector={slug} locations={catalog.success ? catalog.data.locations : []} canSeeCosts={current.can("viewCosts")} editing={{ itemId: item.id, values: stockFormValues(item) }} />
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Etiquetas

export async function LabelsPage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, labelsHref, "generateLabels");
  const [result, catalog] = await Promise.all([listLabelBatchesHandler(slug), getCatalogHandler(slug)]);
  // Só gera etiqueta a categoria ativa que já tem prefixo (definido pelo administrador do setor, na Gestão).
  const withPrefix = (catalog.success ? catalog.data.categories : []).filter((category) => category.active && category.labelPrefix).map((category) => ({ id: category.id, name: category.name, labelPrefix: category.labelPrefix as string }));
  return (
    <Frame tab="labels" nav={nav} title="Etiquetas" subtitle="Escolha a categoria, gere um lote, imprima a folha e cole. O código começa pelo prefixo da categoria e segue em sequência. A etiqueta nasce livre: quem a lê primeiro cadastra o equipamento.">
      {withPrefix.length > 0 ? (
        <div className="rounded-lg border bg-card p-4 sm:p-6">
          <GenerateLabelsForm sector={slug} categories={withPrefix} />
        </div>
      ) : (
        <Notice tone="warning">
          Nenhuma categoria tem prefixo de etiqueta ainda. O prefixo são as 3 letras que começam o código (a etiqueta de um projetor pode ser PRJ AAA).{" "}
          {current.can("manageSector") ? (
            <Link href={manageHref(slug)} className="underline underline-offset-2">
              Definir na gestão do setor
            </Link>
          ) : (
            "Peça a quem administra o setor."
          )}
        </Notice>
      )}
      <section className="space-y-3" aria-labelledby="patrimonio-batches">
        <SectionTitle id="patrimonio-batches">Lotes</SectionTitle>
        {!result.success ? (
          <Problem message={result.error.message} />
        ) : result.data.length === 0 ? (
          <p className={EMPTY_CLASS}>Nenhum lote gerado ainda.</p>
        ) : (
          <ul className={LIST_CLASS}>
            {result.data.map((batch) => (
              <li key={batch.id}>
                <Link href={batchHref(slug, batch.id)} className={ROW_LINK_CLASS}>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">
                      Lote {batch.id}
                      {batch.categoryName ? ` · ${batch.categoryName}` : ""}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {batch.range ? `${batch.range} · ` : ""}
                      {plural(batch.total, "etiqueta", "etiquetas")} · {batch.free === 0 ? "todas em uso" : plural(batch.free, "livre", "livres")} · {batch.createdByName}, {formatWhen(batch.createdAt)}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Frame>
  );
}

export async function LabelBatchPage({ params }: { params: Promise<{ setor: string; lote: string }> }) {
  const { setor, lote } = await params;
  const entered = await enterSector(setor, (sector) => `${labelsHref(sector)}/${encodeURIComponent(lote)}`, "generateLabels");
  const { nav, slug } = entered;
  const result = await getLabelBatchHandler(lote);
  const back = { href: labelsHref(slug), label: "Etiquetas" };
  if (!result.success) {
    return (
      <Frame tab="labels" nav={nav} title="Lote" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const { batch } = result.data;
  keepInSector(entered, batch.sectorId, (sector) => batchHref(sector, batch.id));
  const free = batch.labels.filter((label) => !label.targetLabel).length;
  return (
    <Frame
      tab="labels"
      nav={nav}
      title={batch.categoryName ? `Lote ${batch.id} · ${batch.categoryName}` : `Lote ${batch.id}`}
      subtitle={`${plural(batch.labels.length, "etiqueta", "etiquetas")} · ${plural(free, "livre", "livres")} · ${batch.createdByName}, ${formatWhen(batch.createdAt)}`}
      back={back}
      actions={
        <Button asChild>
          <a href={batchPrintHref(batch.id)} target="_blank" rel="noreferrer">
            Abrir folha para imprimir
          </a>
        </Button>
      }
    >
      <ul className={LIST_CLASS}>
        {batch.labels.map((label) => (
          <li key={label.code} className={ROW_CLASS}>
            <span className="min-w-0 flex-1 font-mono text-sm text-foreground">{formatLabelCode(label.code)}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{label.targetLabel ?? "Livre"}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/** Folha de impressão do lote, fora da casca do portal (/ext/patrimonio/etiquetas/:lote). O lote diz de que setor é. */
export async function LabelPrintPage({ params }: { params: Promise<{ lote: string }> }) {
  const { lote } = await params;
  await enter(`/ext/patrimonio/etiquetas/${encodeURIComponent(lote)}`);
  const result = await getLabelBatchHandler(lote);
  if (!result.success) notFound();
  const { batch, access } = result.data;
  const [origin, logoUrl] = await Promise.all([getSiteOrigin(), labelLogoUrl()]);
  const labels = batch.labels.map((label) => {
    const qr = qrImage(`${origin}${labelHref(label.code)}`);
    return { code: label.code, display: formatLabelCode(label.code), qrSrc: qr.src, modules: qr.modules, lines: labelLines(access.sector.name, label.assetNumber) };
  });
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 bg-background p-6 text-foreground print:m-0 print:max-w-none print:p-0">
      <header className="space-y-1 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">
          Lote {batch.id} · {access.sector.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {plural(batch.labels.length, "etiqueta", "etiquetas")}. Imprima em papel adesivo e cole no equipamento. Depois, leia a etiqueta com o celular para cadastrá-lo.
        </p>
      </header>
      <LabelSheet labels={labels.map(({ code, display, qrSrc, lines }) => ({ code, display, qrSrc, lines }))} modules={Math.max(21, ...labels.map((label) => label.modules))} logoUrl={logoUrl} />
    </main>
  );
}

/** As linhas de texto da etiqueta: o setor e, quando já é de um equipamento, o número de patrimônio. */
function labelLines(sectorName: string, assetNumber: string | null): SheetLine[] {
  return [{ text: sectorName }, ...(assetNumber ? [{ text: `Pat. ${assetNumber}`, mono: true }] : [])];
}

/** A logo da etiqueta, se a instituição deixou (/admin/patrimonio): a imagem enviada lá ou, sem ela, a da marca do portal. */
async function labelLogoUrl(): Promise<string | null> {
  const settings = await labelLogoForViewer();
  if (!settings.enabled) return null;
  if (settings.mediaId) {
    const uploaded = await labelLogoMediaUrl(settings.mediaId);
    if (uploaded) return uploaded;
  }
  const brand = await getBrandConfig("svg");
  // A logo padrão do core (/brand/...) não é a marca da instituição: sem logo própria, a etiqueta sai sem logo.
  return brand.logoUrl && !brand.logoUrl.startsWith("/brand/") ? brand.logoUrl : null;
}

/** A etiqueta de um equipamento só, para reimprimir (/ext/patrimonio/etiqueta/:assetId). Abre para quem vê o equipamento. */
export async function AssetLabelPrintPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const access = await enter(assetLabelPrintHref(assetId));
  const result = await getAssetHandler(assetId);
  if (!result.success || !result.data.labelCode) notFound();
  const asset = result.data;
  const code = asset.labelCode as string;
  const sectorName = access.sectors.find((item) => item.sector.id === asset.sectorId)?.sector.name ?? "";
  const [origin, logoUrl] = await Promise.all([getSiteOrigin(), labelLogoUrl()]);
  const qr = qrImage(`${origin}${labelHref(code)}`);
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 bg-background p-6 text-foreground print:m-0 print:max-w-none print:p-0">
      <header className="space-y-1 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">
          Etiqueta {formatLabelCode(code)} · {asset.name}
        </h1>
        <p className="text-sm text-muted-foreground">Reimpressão da etiqueta deste equipamento: o código e o QR são os mesmos; o texto sai com os dados de agora.</p>
      </header>
      <LabelSheet labels={[{ code, display: formatLabelCode(code), qrSrc: qr.src, lines: labelLines(sectorName, formatAssetNumber(asset.assetNumber)) }]} modules={Math.max(21, qr.modules)} logoUrl={logoUrl} />
    </main>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Relatórios (administrador do setor)

function ReportCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function CountLines({ rows, empty }: { rows: Count[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <dl className="space-y-2 text-sm">
      {rows.map((row) => (
        <DataLine key={row.label} label={row.label}>
          {row.count}
        </DataLine>
      ))}
    </dl>
  );
}

const GRID_CLASS = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";

export async function ReportPage({ params, searchParams }: { params: SectorParams; searchParams: SearchParams }) {
  const { setor } = await params;
  const { nav, slug } = await enterSector(setor, reportHref, "manageSector");
  const query = await searchParams;
  const result = await getReportHandler({ sector: slug, days: first(query.dias) });
  const frame = { tab: "reports" as const, nav, title: "Relatórios" };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const report = result.data;
  const period = `nos últimos ${report.periodDays} dias`;

  return (
    <Frame {...frame} subtitle={`A situação de hoje e o que aconteceu ${period}. Registros estornados não contam.`}>
      <Pills
        label="Período"
        options={REPORT_PERIODS.map((days) => ({
          key: String(days),
          label: days === 365 ? "12 meses" : `${days} dias`,
          active: days === report.periodDays,
          href: withQuery(reportHref(slug), { dias: days === REPORT_PERIODS[0] ? undefined : String(days) }),
        }))}
      />

      {report.assets && (
        <section className="space-y-3" aria-labelledby="patrimonio-report-assets">
          <SectionTitle id="patrimonio-report-assets" aside={`${plural(report.assets.total, "em uso no setor", "em uso no setor")} · ${plural(report.assets.retired, "baixado", "baixados")} · ${report.assets.registeredInPeriod} cadastrados ${period}`}>
            Equipamentos
          </SectionTitle>
          <div className={GRID_CLASS}>
            <ReportCard title="Por situação">
              <CountLines rows={report.assets.byStatus} empty="Nenhum equipamento." />
            </ReportCard>
            <ReportCard title="Por categoria">
              <CountLines rows={report.assets.byCategory} empty="Nenhum equipamento." />
            </ReportCard>
            <ReportCard title="Locais com mais equipamentos">
              <CountLines rows={report.assets.byLocation} empty="Nenhum equipamento." />
            </ReportCard>
          </div>
        </section>
      )}

      {report.maintenance && (
        <section className="space-y-3" aria-labelledby="patrimonio-report-maintenance">
          <SectionTitle id="patrimonio-report-maintenance" aside={`${plural(report.maintenance.count, "intervenção", "intervenções")} ${period}`}>
            Manutenção
          </SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReportCard title="Por tipo">
              <CountLines rows={report.maintenance.byType} empty="Nenhuma intervenção no período." />
            </ReportCard>
            <ReportCard title="Equipamentos que mais deram trabalho">
              {report.maintenance.mostServiced.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {report.maintenance.mostServiced.map((row) => (
                    <li key={row.assetId} className="flex justify-between gap-3">
                      <Link href={assetHref(slug, row.assetId)} className="min-w-0 truncate text-foreground underline-offset-2 hover:underline">
                        {row.label}
                      </Link>
                      <span className="shrink-0 text-foreground tabular-nums">{row.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma intervenção no período.</p>
              )}
            </ReportCard>
          </div>
        </section>
      )}

      {report.loans && (
        <section className="space-y-3" aria-labelledby="patrimonio-report-loans">
          <SectionTitle
            id="patrimonio-report-loans"
            aside={`${plural(report.loans.open, "emprestado agora", "emprestados agora")} · ${plural(report.loans.overdue, "atrasado", "atrasados")} · ${report.loans.lentInPeriod} saídas e ${report.loans.returnedInPeriod} devoluções ${period}`}
          >
            Empréstimos
          </SectionTitle>
          {report.loans.openList.length > 0 ? (
            <ul className={LIST_CLASS}>
              {report.loans.openList.map((loan) => (
                <li key={loan.assetId}>
                  <Link href={assetHref(slug, loan.assetId)} className={ROW_LINK_CLASS}>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block truncate text-sm font-medium text-foreground">{loan.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">Com {loan.borrower}</span>
                    </span>
                    <span className={cn("shrink-0 text-xs", loan.overdue ? "font-medium text-warning" : "text-muted-foreground")}>
                      {loan.dueOn ? `${loan.overdue ? "Atrasado desde" : "Até"} ${formatDay(loan.dueOn)}` : "Sem data"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={EMPTY_CLASS}>Nada emprestado agora.</p>
          )}
        </section>
      )}

      {report.stock && (
        <section className="space-y-3" aria-labelledby="patrimonio-report-stock">
          <SectionTitle id="patrimonio-report-stock" aside={`${plural(report.stock.items, "item", "itens")} · ${report.stock.low} no mínimo`}>
            Estoque
          </SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <ReportCard title={`Movimento ${period}`}>
              <dl className="space-y-2 text-sm">
                <DataLine label="Unidades que entraram">{report.stock.entries}</DataLine>
                <DataLine label="Unidades que saíram">{report.stock.exits}</DataLine>
              </dl>
            </ReportCard>
            <ReportCard title="Itens que mais saíram">
              {report.stock.mostWithdrawn.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {report.stock.mostWithdrawn.map((row) => (
                    <li key={row.itemId} className="flex justify-between gap-3">
                      <Link href={stockItemHref(slug, row.itemId)} className="min-w-0 truncate text-foreground underline-offset-2 hover:underline">
                        {row.label}
                      </Link>
                      <span className="shrink-0 text-foreground tabular-nums">{row.quantity}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma saída no período.</p>
              )}
            </ReportCard>
          </div>
        </section>
      )}

      {report.costs && (
        <section className="space-y-3" aria-labelledby="patrimonio-report-costs">
          <SectionTitle id="patrimonio-report-costs">Valores</SectionTitle>
          <div className="max-w-md rounded-lg border bg-card p-4">
            <dl className="space-y-2 text-sm">
              {report.assets && <DataLine label="Compra dos equipamentos em uso">{formatCents(report.costs.purchaseCents)}</DataLine>}
              {report.maintenance && <DataLine label={`Mão de obra ${period}`}>{formatCents(report.costs.laborCents)}</DataLine>}
              {report.stock && <DataLine label="Estoque, pelo último custo">{formatCents(report.costs.stockValueCents)}</DataLine>}
              {report.stock && <DataLine label={`Entradas de estoque ${period}`}>{formatCents(report.costs.stockEntriesCents)}</DataLine>}
            </dl>
          </div>
        </section>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Gestão do setor (administrador do setor): agentes, categorias e locais

export async function ManagePage({ params }: { params: SectorParams }) {
  const { setor } = await params;
  const { nav, slug, current } = await enterSector(setor, manageHref, "manageSector");
  const [members, catalog] = await Promise.all([listSectorMembersHandler(slug), getCatalogHandler(slug)]);
  return (
    <Frame tab="manage" nav={nav} title="Gestão do setor" subtitle="Quem trabalha no setor e os cadastros de apoio. Os recursos do setor são definidos na administração do portal." width="medium">
      {members.success ? <AgentsAdmin sector={slug} members={members.data} grants={grantsFor(current.sector.features)} /> : <Problem message={members.error.message} />}
      {!catalog.success ? (
        <Problem message={catalog.error.message} />
      ) : (
        <>
          {current.hasFeature("assets") && <CategoriesAdmin sector={slug} lamp={current.hasFeature("lamp_hours")} labels={current.hasFeature("labels")} categories={catalog.data.categories} />}
          <section className="space-y-3" aria-labelledby="patrimonio-manage-places">
            <div className="space-y-1">
              <h2 id="patrimonio-manage-places" className="text-lg font-semibold tracking-tight text-foreground">
                Locais
              </h2>
              <p className="text-sm text-muted-foreground">
                A lista de locais é uma só para a instituição ({plural(catalog.data.locations.filter((location) => location.active).length, "local ativo", "locais ativos")}). Unidades, blocos e mesclas ficam com quem administra os locais.
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href={placesHref}>Abrir os locais</Link>
            </Button>
          </section>
        </>
      )}
    </Frame>
  );
}
