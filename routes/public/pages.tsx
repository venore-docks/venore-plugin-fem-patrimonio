import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight, Plus, Wrench } from "lucide-react";
import { isPluginActive } from "@venore/plugin-sdk";
import { getCurrentUser } from "@venore/plugin-sdk/auth";
import { Button, Input, cn } from "@venore/plugin-sdk/ui";
import { RETIRED, type AssetDetail, type AssetEventView } from "../../contracts/types";
import { getAssetHandler } from "../../features/get-asset/handler";
import { getHomeHandler } from "../../features/get-home/handler";
import { getLabelBatchHandler, listLabelBatchesHandler } from "../../features/get-label-sheet/handler";
import { listAssetsHandler } from "../../features/list-assets/handler";
import { LIST_LIMIT } from "../../features/list-assets/service";
import { getCatalogHandler } from "../../features/manage-catalog/handler";
import { resolveLabelHandler } from "../../features/resolve-label/handler";
import { getAccess, type Access } from "../../shared/access";
import { formatDay, formatWhen, todayIso } from "../../shared/dates";
import {
  ADMIN,
  ASSETS,
  ASSET_FILTERS,
  HOME,
  LABELS,
  NEW_ASSET,
  READ,
  assetHref,
  batchHref,
  batchPrintHref,
  editAssetHref,
  interventionHref,
  labelHref,
  newAssetWithLabelHref,
  parseAssetFilter,
  withQuery,
} from "../../shared/links";
import { getSiteOrigin } from "../../shared/origin";
import { formatLabelCode, isLabelCode, normalizeLabelCode } from "../../shared/rules/labels";
import { centsToInput, formatCents } from "../../shared/rules/money";
import { plural } from "../../shared/rules/text";
import { AssetForm } from "../ui/asset-form";
import { AssetMoreActions } from "../ui/asset-more-actions";
import { FIELD_CLASS } from "../ui/fields";
import { GenerateLabelsForm } from "../ui/generate-labels-form";
import { InterventionForm } from "../ui/intervention-form";
import { LinkLabelForm } from "../ui/link-label-form";
import { PrintButton } from "../ui/print-button";
import { ReadLabelForm } from "../ui/read-label-form";
import { ReverseEvent } from "../ui/reverse-event";
import { LabelImage } from "../views/label-image";
import { AssetRow, EMPTY_CLASS, Frame, LIST_CLASS, Notice, ROW_CLASS, ROW_LINK_CLASS, SectionTitle, StatusBadge } from "../views/shared";

// Telas do Patrimônio, dentro da casca do portal (menos a folha de impressão, que fica em /ext). Cada tela confere de
// novo o que a pessoa pode ver; sem acesso, responde "não encontrado".

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Plugin ativo, pessoa logada (senão vai ao login e volta) e com alguma permissão do Patrimônio. */
async function enter(returnPath: string): Promise<Access> {
  if (!(await isPluginActive("patrimonio"))) notFound();
  const user = await getCurrentUser();
  if (!user.success || !user.data) redirect(`/login?callbackUrl=${encodeURIComponent(returnPath)}`);
  const access = await getAccess();
  if (!access.success || !access.data.hasAny) notFound();
  return access.data;
}

function Problem({ message }: { message: string }) {
  return <p className={EMPTY_CLASS}>{message}</p>;
}

// ---------------------------------------------------------------------------------------------------------------
// Início

export async function HomePage() {
  const access = await enter(HOME);
  const result = await getHomeHandler();
  const frame = { tab: "home" as const, capabilities: access.capabilities, title: "Patrimônio" };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const home = result.data;
  if (!home.canViewAssets) {
    return (
      <Frame {...frame} subtitle="Etiquetas QR dos equipamentos.">
        <Notice>
          Você gera e imprime etiquetas. Abra <Link href={LABELS} className="underline underline-offset-2">Etiquetas</Link> para criar um lote ou reimprimir uma folha.
        </Notice>
      </Frame>
    );
  }

  return (
    <Frame
      {...frame}
      subtitle={
        <>
          {plural(home.total, "equipamento", "equipamentos")} ·{" "}
          <Link href={withQuery(ASSETS, { filtro: "atencao" })} className={cn("underline-offset-2 hover:underline", home.attentionCount > 0 && "font-medium text-warning")}>
            {home.attentionCount === 1 ? "1 pede atenção" : `${home.attentionCount} pedem atenção`}
          </Link>
        </>
      }
    >
      <section className="space-y-3" aria-labelledby="patrimonio-attention">
        <SectionTitle id="patrimonio-attention">Equipamentos que pedem atenção</SectionTitle>
        {home.attention.length > 0 ? (
          <ul className={LIST_CLASS}>
            {home.attention.map((asset) => (
              <AssetRow key={asset.id} asset={asset} />
            ))}
          </ul>
        ) : (
          <p className={EMPTY_CLASS}>Tudo em uso e sem avisos.</p>
        )}
        {home.attentionCount > home.attention.length && (
          <Link href={withQuery(ASSETS, { filtro: "atencao" })} className="inline-block text-sm text-muted-foreground hover:underline">
            Ver os {home.attentionCount}
          </Link>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="patrimonio-activity">
        <SectionTitle id="patrimonio-activity">Atividade recente</SectionTitle>
        {home.activity.length > 0 ? (
          <ul className={LIST_CLASS}>
            {home.activity.map((item) => (
              <li key={item.eventId}>
                <Link href={assetHref(item.assetId)} className={ROW_LINK_CLASS}>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.assetNumber} · {item.assetName} · {item.actorName}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(item.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={EMPTY_CLASS}>Nenhum registro ainda. Cadastre o primeiro equipamento lendo uma etiqueta nova.</p>
        )}
      </section>
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Etiqueta: digitar o código e resolver uma leitura

export async function ReadPage() {
  const access = await enter(READ);
  return (
    <Frame tab="read" capabilities={access.capabilities} title="Ler etiqueta" subtitle="Cada etiqueta tem um QR e um código de 6 caracteres. Os dois levam ao mesmo lugar." width="narrow">
      <div className="rounded-lg border bg-card p-4 sm:p-6">
        <ReadLabelForm />
      </div>
      <p className="text-sm text-muted-foreground">No celular ou no tablet, aponte a câmera para o QR da etiqueta: ele abre a ficha direto, sem digitar.</p>
    </Frame>
  );
}

export async function ResolveLabelPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const access = await enter(labelHref(normalizeLabelCode(codigo).slice(0, 12)));
  const result = await resolveLabelHandler(codigo);
  const frame = { tab: "read" as const, capabilities: access.capabilities, width: "narrow" as const };
  const again = (
    <Button variant="outline" asChild>
      <Link href={READ}>Ler outra etiqueta</Link>
    </Button>
  );
  if (!result.success) {
    return (
      <Frame {...frame} title="Etiqueta">
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const label = result.data;
  if (label.kind === "asset") redirect(assetHref(label.assetId));

  if (label.kind === "not_found") {
    return (
      <Frame {...frame} title="Etiqueta não encontrada" subtitle={<span className="font-mono">{formatLabelCode(label.code) || "—"}</span>}>
        <Notice>
          Nenhuma etiqueta com este código foi gerada pelo Patrimônio. Confira se o código foi digitado certo ou se a etiqueta é de outro sistema (patrimônio antigo, fornecedor).
        </Notice>
        {again}
      </Frame>
    );
  }
  if (label.kind === "other_sector") {
    return (
      <Frame {...frame} title="Etiqueta de outro setor" subtitle={<span className="font-mono">{formatLabelCode(label.code)}</span>}>
        <Notice>
          Esta etiqueta é de {label.what}, que fica com {label.owner}. Você não tem acesso a esse módulo.
        </Notice>
        {again}
      </Frame>
    );
  }

  return (
    <Frame
      {...frame}
      title="Etiqueta livre"
      subtitle={
        <>
          <span className="font-mono">{formatLabelCode(label.code)}</span> · lote {label.batchId} · gerada {formatWhen(label.createdAt)}
        </>
      }
    >
      {label.canRegister ? (
        <>
          <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
            <p className="text-sm text-foreground">Esta etiqueta ainda não identifica nada. Cadastre o equipamento em que ela foi colada.</p>
            <Button asChild>
              <Link href={newAssetWithLabelHref(label.code)}>
                <Plus className="size-4" />
                Cadastrar equipamento
              </Link>
            </Button>
          </div>
          {label.unlabeled.length > 0 && (
            <section className="space-y-3" aria-labelledby="patrimonio-link">
              <SectionTitle id="patrimonio-link">Ou é um equipamento já cadastrado, que estava sem etiqueta?</SectionTitle>
              <div className="rounded-lg border bg-card p-4 sm:p-6">
                <LinkLabelForm labelCode={label.code} assets={label.unlabeled} />
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <Notice>Esta etiqueta ainda não identifica nada, e você não cadastra equipamentos. Peça para a TI ler esta etiqueta.</Notice>
          {again}
        </>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Equipamentos: lista

export async function AssetsPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await enter(ASSETS);
  if (!access.capabilities.viewAssets) notFound();
  const query = await searchParams;
  const search = first(query.busca) ?? "";
  const locationId = first(query.local) ?? "";
  const filter = parseAssetFilter(first(query.filtro));
  const [result, catalog] = await Promise.all([listAssetsHandler({ search, locationId, filter: filter.key }), getCatalogHandler()]);
  const frame = { tab: "assets" as const, capabilities: access.capabilities, title: "Equipamentos" };
  if (!result.success) {
    return (
      <Frame {...frame}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const list = result.data;
  const locations = catalog.success ? catalog.data.locations : [];

  return (
    <Frame
      {...frame}
      subtitle={`${plural(list.total, "equipamento", "equipamentos")} em ${plural(list.locationCount, "local", "locais")}.`}
      actions={
        access.capabilities.registerAssets ? (
          <Button variant="outline" asChild>
            <Link href={NEW_ASSET}>
              <Plus className="size-4" />
              Cadastrar
            </Link>
          </Button>
        ) : undefined
      }
    >
      <form method="get" action={ASSETS} className="grid gap-3 sm:grid-cols-[1fr_16rem_auto] sm:items-end">
        {filter.key !== "todos" && <input type="hidden" name="filtro" value={filter.key} />}
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Buscar</span>
          <Input type="search" name="busca" defaultValue={search} placeholder="Patrimônio, modelo, série, local…" maxLength={80} />
        </label>
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium text-foreground">Local</span>
          <select name="local" defaultValue={locationId} className={FIELD_CLASS}>
            <option value="">Todos os locais</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.area ? `${location.area} · ${location.name}` : location.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por situação">
        {ASSET_FILTERS.map((option) => (
          <Link
            key={option.key}
            href={withQuery(ASSETS, { busca: search || undefined, local: locationId || undefined, filtro: option.key === "todos" ? undefined : option.key })}
            aria-current={option.key === filter.key ? "true" : undefined}
            className={cn(
              "inline-flex items-center rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              option.key === filter.key ? "border-foreground/40 bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {option.label}
          </Link>
        ))}
      </div>

      {list.items.length > 0 ? (
        <ul className={LIST_CLASS}>
          {list.items.map((asset) => (
            <AssetRow key={asset.id} asset={asset} />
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

export async function NewAssetPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const typed = normalizeLabelCode(first(query.etiqueta));
  const scannedLabel = isLabelCode(typed) ? typed : null;
  const access = await enter(scannedLabel ? newAssetWithLabelHref(scannedLabel) : NEW_ASSET);
  if (!access.capabilities.registerAssets) notFound();
  const catalog = await getCatalogHandler();
  const frame = { tab: "assets" as const, capabilities: access.capabilities, title: "Cadastrar equipamento", width: "medium" as const, back: { href: ASSETS, label: "Equipamentos" } };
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
          {access.capabilities.manageSettings ? (
            <Link href={ADMIN} className="underline underline-offset-2">
              Abrir a administração do Patrimônio
            </Link>
          ) : (
            "Peça a quem administra o Patrimônio."
          )}
        </Notice>
      </Frame>
    );
  }
  return (
    <Frame {...frame} subtitle="Dá para cadastrar em pé, na sala, logo depois de colar a etiqueta.">
      <AssetForm categories={categories} locations={locations} canSeeCosts={access.capabilities.viewCosts} scannedLabel={scannedLabel} />
    </Frame>
  );
}

export async function EditAssetPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const access = await enter(editAssetHref(assetId));
  if (!access.capabilities.registerAssets) notFound();
  const [result, catalog] = await Promise.all([getAssetHandler(assetId), getCatalogHandler()]);
  if (!result.success || !catalog.success) {
    return (
      <Frame tab="assets" capabilities={access.capabilities} title="Corrigir cadastro" width="medium" back={{ href: ASSETS, label: "Equipamentos" }}>
        <Problem message={!result.success ? result.error.message : !catalog.success ? catalog.error.message : ""} />
      </Frame>
    );
  }
  const asset = result.data;
  return (
    <Frame
      tab="assets"
      capabilities={access.capabilities}
      title="Corrigir cadastro"
      subtitle={`${asset.assetNumber} · as mudanças ficam no histórico`}
      width="medium"
      back={{ href: assetHref(asset.id), label: asset.assetNumber }}
    >
      <AssetForm
        categories={catalog.data.categories}
        locations={[]}
        canSeeCosts={access.capabilities.viewCosts}
        editing={{
          assetId: asset.id,
          hasLabel: Boolean(asset.labelCode),
          values: {
            assetNumber: asset.assetNumber,
            categoryId: asset.categoryId,
            brand: asset.brand,
            model: asset.model,
            serial: asset.serial,
            custodianName: asset.custodianName,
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
  if (asset.lampHours === null) return null;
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

function TimelineRow({ event }: { event: AssetEventView }) {
  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className={cn("text-sm font-medium text-foreground", event.reversed && "text-muted-foreground line-through")}>{event.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{formatWhen(event.at)}</span>
      </div>
      {event.lines.map((line, index) => (
        <p key={index} className={cn("text-sm whitespace-pre-line text-foreground", event.reversed && "text-muted-foreground")}>
          {line}
        </p>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {event.actorName}
          {event.reversed && " · estornado depois"}
        </span>
        {event.canReverse && <ReverseEvent eventId={event.id} />}
      </div>
    </li>
  );
}

export async function AssetPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const access = await enter(assetHref(assetId));
  if (!access.capabilities.viewAssets) notFound();
  const result = await getAssetHandler(assetId);
  const back = { href: ASSETS, label: "Equipamentos" };
  if (!result.success) {
    return (
      <Frame tab="assets" capabilities={access.capabilities} title="Equipamento" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const asset = result.data;
  const capabilities = access.capabilities;
  const retired = asset.status === RETIRED;
  const needsLocations = capabilities.move;
  const [catalog, origin] = await Promise.all([needsLocations ? getCatalogHandler() : null, asset.labelCode ? getSiteOrigin() : null]);
  const locations = catalog?.success ? catalog.data.locations : [];
  const lamp = lampText(asset);

  return (
    <Frame
      tab="assets"
      capabilities={capabilities}
      title={asset.name}
      subtitle={`${asset.assetNumber} · ${asset.locationName}`}
      back={back}
      actions={
        capabilities.intervene && !retired ? (
          <Button asChild>
            <Link href={interventionHref(asset.id)}>
              <Wrench className="size-4" />
              Registrar intervenção
            </Link>
          </Button>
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
              <Datum label="Responsável">{asset.custodianName || "—"}</Datum>
              <Datum label="Número de série">
                <span className="font-mono">{asset.serial || "—"}</span>
              </Datum>
              <Datum label="Aquisição">{formatDay(asset.acquiredOn)}</Datum>
              <Datum label="Garantia">{warrantyText(asset, todayIso())}</Datum>
              {lamp && <Datum label="Lâmpada">{lamp}</Datum>}
              <Datum label="Etiqueta">{asset.labelCode ? <span className="font-mono">{formatLabelCode(asset.labelCode)}</span> : "Sem etiqueta"}</Datum>
            </dl>
            {asset.notes && <p className="text-sm whitespace-pre-line text-muted-foreground">{asset.notes}</p>}
            <AssetMoreActions assetId={asset.id} locationId={asset.locationId} status={asset.status} locations={locations} canMove={capabilities.move} canEdit={capabilities.registerAssets} />
          </section>

          <section className="space-y-3" aria-labelledby="patrimonio-history">
            <SectionTitle id="patrimonio-history" aside={`${plural(asset.events.length, "registro", "registros")}. Nada se apaga: erros se desfazem com estorno.`}>
              Histórico
            </SectionTitle>
            <ul className={LIST_CLASS}>
              {asset.events.map((event) => (
                <TimelineRow key={event.id} event={event} />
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
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Compra</dt>
                  <dd className="text-foreground">{formatCents(asset.costs.purchaseCents)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Mão de obra</dt>
                  <dd className="text-foreground">{formatCents(asset.costs.laborCents)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t pt-2 font-medium">
                  <dt className="text-foreground">Total até hoje</dt>
                  <dd className="text-foreground">{formatCents(asset.costs.totalCents)}</dd>
                </div>
              </dl>
            </section>
          )}
          {asset.labelCode && origin && (
            <section className="space-y-2 rounded-lg border bg-card p-4" aria-label="Etiqueta">
              <LabelImage origin={origin} code={asset.labelCode} className="mx-auto w-40 rounded-md" />
              <p className="text-center text-xs text-muted-foreground">É esta a etiqueta colada no equipamento. A câmera do celular abre esta ficha.</p>
            </section>
          )}
          {!asset.labelCode && !retired && (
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

export async function InterventionPage({ params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const access = await enter(interventionHref(assetId));
  if (!access.capabilities.intervene || !access.capabilities.viewAssets) notFound();
  const result = await getAssetHandler(assetId);
  const frame = { tab: "assets" as const, capabilities: access.capabilities, title: "Registrar intervenção", width: "medium" as const };
  if (!result.success) {
    return (
      <Frame {...frame} back={{ href: ASSETS, label: "Equipamentos" }}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const asset = result.data;
  return (
    <Frame {...frame} subtitle={`${asset.name} · ${asset.assetNumber} · ${asset.locationName}`} back={{ href: assetHref(asset.id), label: asset.assetNumber }}>
      {asset.status === RETIRED ? (
        <Notice>Este equipamento foi baixado. Para registrar uma intervenção, mude a situação dele na ficha.</Notice>
      ) : (
        <InterventionForm assetId={asset.id} tracksLampHours={asset.tracksLampHours} lampHours={asset.lampHours} canSeeCosts={access.capabilities.viewCosts} />
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Etiquetas

export async function LabelsPage() {
  const access = await enter(LABELS);
  if (!access.capabilities.generateLabels) notFound();
  const result = await listLabelBatchesHandler();
  return (
    <Frame tab="labels" capabilities={access.capabilities} title="Etiquetas" subtitle="Gere um lote, imprima a folha e cole. A etiqueta nasce livre: quem a lê primeiro cadastra o equipamento.">
      <div className="rounded-lg border bg-card p-4 sm:p-6">
        <GenerateLabelsForm />
      </div>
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
                <Link href={batchHref(batch.id)} className={ROW_LINK_CLASS}>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block truncate text-sm font-medium text-foreground">Lote {batch.id}</span>
                    <span className="block truncate text-xs text-muted-foreground">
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

export async function LabelBatchPage({ params }: { params: Promise<{ lote: string }> }) {
  const { lote } = await params;
  const access = await enter(`${LABELS}/${encodeURIComponent(lote)}`);
  if (!access.capabilities.generateLabels) notFound();
  const result = await getLabelBatchHandler(lote);
  const back = { href: LABELS, label: "Etiquetas" };
  if (!result.success) {
    return (
      <Frame tab="labels" capabilities={access.capabilities} title="Lote" back={back}>
        <Problem message={result.error.message} />
      </Frame>
    );
  }
  const batch = result.data;
  const free = batch.labels.filter((label) => !label.targetLabel).length;
  return (
    <Frame
      tab="labels"
      capabilities={access.capabilities}
      title={`Lote ${batch.id}`}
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

/** Folha de impressão do lote, fora da casca do portal (/ext/patrimonio/etiquetas/:lote). */
export async function LabelPrintPage({ params }: { params: Promise<{ lote: string }> }) {
  const { lote } = await params;
  const access = await enter(`/ext/patrimonio/etiquetas/${encodeURIComponent(lote)}`);
  if (!access.capabilities.generateLabels) notFound();
  const result = await getLabelBatchHandler(lote);
  if (!result.success) notFound();
  const batch = result.data;
  const origin = await getSiteOrigin();
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 bg-background p-6 text-foreground print:max-w-none print:p-0">
      <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Lote {batch.id}</h1>
          <p className="text-sm text-muted-foreground">
            {plural(batch.labels.length, "etiqueta", "etiquetas")}. Imprima em papel adesivo, sem ajustar à página, e recorte. Depois de colar, leia a etiqueta com o celular para cadastrar o equipamento.
          </p>
        </div>
        <PrintButton />
      </header>
      <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 print:grid-cols-4 print:gap-3">
        {batch.labels.map((label) => (
          <li key={label.code} className="break-inside-avoid rounded-md border p-2 print:rounded-none">
            <LabelImage origin={origin} code={label.code} className="w-full" />
          </li>
        ))}
      </ul>
    </main>
  );
}
