import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgSchema, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AssetEventData, AssetEventType, AssetLinkKind, AssetStatus, CustomFieldDef, StockMovementType } from "../../contracts/types";
import type { AgentGrant, MemberRole, SectorFeature } from "../../shared/features";

export const patrimonioSchema = pgSchema("patrimonio");

// Pessoas são identificadas pelo E-MAIL (minúsculo), sem FK para auth.users: um plugin não lê o schema do core. O nome
// é guardado junto para o histórico não depender de outra leitura (e continuar legível se a conta sair do portal).
//
// Nada se apaga. Locais e categorias são desativados (`active`); o histórico de um equipamento (asset_events) só
// recebe inserções, e um erro se desfaz com um estorno, que é outro registro.

// Setor = a unidade do Patrimônio (Tecnologia, Almoxarifado, Impressoras, Editora...). Criado em /admin/patrimonio,
// que também escolhe os RECURSOS do setor (`features`, ver shared/features.ts) e os administradores dele. Equipamentos,
// categorias, lotes de etiquetas e itens de estoque pertencem a um setor; os locais são da instituição toda.
// Setor não se apaga: é desativado (`active`) e some de /patrimonio.
export const sectors = patrimonioSchema.table(
  "sectors",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Vai no endereço (/patrimonio/<slug>). Não muda quando o nome muda, para os links guardados continuarem valendo.
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    features: jsonb("features").$type<SectorFeature[]>().notNull().default([]),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("sectors_slug_key").on(table.slug), uniqueIndex("sectors_name_key").on(table.name)],
);

// Quem atua em cada setor. `role`: "admin" (definido em /admin/patrimonio; pode tudo no setor e cuida dos agentes) ou
// "agent" (incluído pelo administrador do setor, com as liberações de `grants`). É daqui, e não do RBAC do core, que
// sai o acesso a /patrimonio. Esta tabela é configuração, não histórico: tirar a pessoa apaga a linha (o nome dela
// continua nos registros que fez).
export const sectorMembers = patrimonioSchema.table(
  "sector_members",
  {
    sectorId: text("sector_id")
      .notNull()
      .references(() => sectors.id),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: text("role").$type<MemberRole>().notNull(),
    grants: jsonb("grants").$type<AgentGrant[]>().notNull().default([]),
    addedByName: text("added_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sectorId, table.email] }), index("sector_members_email_idx").on(table.email)],
);

// Locais da instituição: FEM > Unidade > Bloco/área > Sala (shared/rules/places.ts). FEM é a raiz fixa (não é linha);
// unidade e bloco são opcionais e escolhidos de listas. `name_key` é o nome comparável (sem acento, minúsculo, "Sl."
// por extenso, zeros à esquerda fora) e `scope` diz onde o item fica; o índice único parcial (só os ativos) impede
// "Sala 1" e "Sala 01" no mesmo bloco, mesmo com dois envios simultâneos. Nada se apaga: o que sai de uso é desativado.

// Unidade: Colégio Erasto Gaertner, Faculdade Fidelis, Lar Menonita...
export const units = patrimonioSchema.table(
  "units",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("units_name_key").on(table.nameKey).where(sql`${table.active}`)],
);

// Bloco ou área (Bloco A, Administrativo, 2º andar), dentro de uma unidade ou direto em FEM (`unit_id` nulo).
// `scope` = id da unidade, ou vazio.
export const locationAreas = patrimonioSchema.table(
  "location_areas",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    unitId: text("unit_id").references(() => units.id),
    scope: text("scope").notNull().default(""),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("location_areas_place_key").on(table.scope, table.nameKey).where(sql`${table.active}`)],
);

// Onde os equipamentos ficam: salas, laboratórios, depósitos. `scope` = "<unidade>/<bloco>" (vazio onde não há).
// `merged_into_id`: o local foi mesclado em outro (location_merges) e por isso está inativo.
export const locations = patrimonioSchema.table(
  "locations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    unitId: text("unit_id").references(() => units.id),
    areaId: text("area_id").references(() => locationAreas.id),
    scope: text("scope").notNull().default("/"),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    mergedIntoId: text("merged_into_id"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("locations_place_key").on(table.scope, table.nameKey).where(sql`${table.active}`)],
);

// Quem administra os locais da instituição: cria unidades e blocos e mescla locais (definido em /admin/patrimonio).
// Configuração, como sector_members: tirar a pessoa apaga a linha.
export const locationAdmins = patrimonioSchema.table("location_admins", {
  email: text("email").primaryKey(),
  name: text("name").notNull(),
  addedByName: text("added_by_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Mescla de locais: o local de origem (duplicado) sai das escolhas e o que estava nele vai para o destino. Cada
// equipamento movido ganha um registro "moved" com `mergeId` no histórico; os itens de estoque movidos ficam em
// `stock_item_ids`. Só inserções: o estorno é outra linha (`reverses_merge_id`, único: um estorno por mescla).
export const locationMerges = patrimonioSchema.table(
  "location_merges",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    fromLocationId: text("from_location_id")
      .notNull()
      .references(() => locations.id),
    toLocationId: text("to_location_id")
      .notNull()
      .references(() => locations.id),
    fromLabel: text("from_label").notNull(),
    toLabel: text("to_label").notNull(),
    assetCount: integer("asset_count").notNull().default(0),
    stockItemIds: jsonb("stock_item_ids").$type<string[]>().notNull().default([]),
    actorEmail: text("actor_email").notNull(),
    actorName: text("actor_name").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    reversesMergeId: text("reverses_merge_id"),
    reversedByMergeId: text("reversed_by_merge_id"),
  },
  (table) => [index("location_merges_seq_idx").on(table.seq), uniqueIndex("location_merges_reverses_key").on(table.reversesMergeId)],
);

// Projetor, Notebook, Impressora... `tracks_lamp_hours` liga os campos de horas de lâmpada (projetor).
// Equipes da instituição (lista única, como os locais): podem responder por equipamentos. Desativadas, nunca
// apagadas. Os membros veem os equipamentos da equipe em "Meus equipamentos".
export const teams = patrimonioSchema.table(
  "teams",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("teams_name_key").on(table.nameKey).where(sql`${table.active}`)],
);

// Membros de uma equipe. Configuração (como sector_members): tirar alguém apaga a linha.
export const teamMembers = patrimonioSchema.table(
  "team_members",
  {
    teamId: text("team_id")
      .notNull()
      .references(() => teams.id),
    email: text("email").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.teamId, table.email] }), index("team_members_email_idx").on(table.email)],
);

// Fornecedores e assistências da instituição (lista única, como locais e equipes): de quem se comprou e para onde o
// equipamento foi em manutenção. Desativados, nunca apagados.
export const suppliers = patrimonioSchema.table(
  "suppliers",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    // Telefone, e-mail, contato: texto livre.
    contact: text("contact").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("suppliers_name_key").on(table.nameKey).where(sql`${table.active}`)],
);

export const assetCategories = patrimonioSchema.table(
  "asset_categories",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sectorId: text("sector_id")
      .notNull()
      .references(() => sectors.id),
    name: text("name").notNull(),
    tracksLampHours: boolean("tracks_lamp_hours").notNull().default(false),
    // Campos a mais que esta categoria pede no cadastro (definidos pelo administrador do setor). Um campo que sai da
    // lista some da tela, mas o valor já gravado continua no equipamento e no histórico.
    customFields: jsonb("custom_fields").$type<CustomFieldDef[]>().notNull().default([]),
    // Prefixo das etiquetas desta categoria (3 letras, definidas pelo administrador do setor): "PRJ" dá PRJ AAA,
    // PRJ AAC... Nulo = a categoria ainda não gera etiquetas. Fixo depois do primeiro lote (já está impresso).
    labelPrefix: text("label_prefix"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // O prefixo é único na instituição: o código da etiqueta é único no portal e diz de que categoria é.
  (table) => [uniqueIndex("asset_categories_sector_name_key").on(table.sectorId, table.name), uniqueIndex("asset_categories_label_prefix_key").on(table.labelPrefix)],
);

// Um lote de etiquetas gerado de uma vez (uma folha de impressão).
export const labelBatches = patrimonioSchema.table("label_batches", {
  id: serial("id").primaryKey(),
  // O setor que gerou o lote: uma etiqueta livre só cadastra equipamento desse setor.
  sectorId: text("sector_id")
    .notNull()
    .references(() => sectors.id),
  // A categoria do lote (o prefixo dos códigos): a etiqueta só se liga a equipamento dessa categoria. Nulo nos lotes
  // de antes da 0.7 (códigos sorteados, de qualquer categoria).
  categoryId: text("category_id").references(() => assetCategories.id),
  quantity: integer("quantity").notNull(),
  createdByEmail: text("created_by_email").notNull(),
  createdByName: text("created_by_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Uma etiqueta: 6 caracteres (shared/rules/labels.ts). Livre enquanto target_type é nulo; depois de ligada, nunca
// troca de alvo. target_type: "asset" (equipamento) ou "material" (almoxarifado, a partir da 0.2).
export const labels = patrimonioSchema.table(
  "labels",
  {
    code: text("code").primaryKey(),
    batchId: integer("batch_id")
      .notNull()
      .references(() => labelBatches.id),
    targetType: text("target_type"),
    targetId: text("target_id"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("labels_batch_idx").on(table.batchId), uniqueIndex("labels_target_key").on(table.targetType, table.targetId)],
);

// Um equipamento. Datas sem hora (dia do calendário); dinheiro em centavos inteiros.
export const assets = patrimonioSchema.table(
  "assets",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sectorId: text("sector_id")
      .notNull()
      .references(() => sectors.id),
    // Número de patrimônio, em maiúsculas. Único na instituição, não só no setor. Pode ser corrigido: a etiqueta aponta para o id, não para o número.
    assetNumber: text("asset_number").notNull(),
    labelCode: text("label_code").references(() => labels.code),
    // Etiqueta patrimonial antiga (código sem QR já colado no bem), maiúsculas, só letras e números. Única.
    legacyTag: text("legacy_tag"),
    categoryId: text("category_id")
      .notNull()
      .references(() => assetCategories.id),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    serial: text("serial").notNull().default(""),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id),
    // Quem usa no dia a dia. Texto livre: nem todo usuário tem conta no portal.
    custodianName: text("custodian_name").notNull().default(""),
    // Responsável: uma pessoa com conta no portal (e-mail minúsculo, nome copiado) e/ou uma equipe da instituição.
    responsibleEmail: text("responsible_email"),
    responsibleName: text("responsible_name").notNull().default(""),
    teamId: text("team_id").references(() => teams.id),
    // Desde quando o responsável atual responde pelo equipamento: o aceite do termo só vale se for depois disto.
    responsibleSince: timestamp("responsible_since", { withTimezone: true }),
    // Valores dos campos a mais da categoria, por chave do campo. Texto (datas AAAA-MM-DD, números como texto).
    customValues: jsonb("custom_values").$type<Record<string, string>>().notNull().default({}),
    acquiredOn: date("acquired_on", { mode: "string" }),
    // Compra: de quem e com que nota fiscal (o valor fica em purchase_price_cents, só para quem vê valores).
    purchaseSupplierId: text("purchase_supplier_id").references(() => suppliers.id),
    invoiceNumber: text("invoice_number").notNull().default(""),
    // Manutenção em aberto (situação "em manutenção" ou "aguardando peça"): quando volta, com quem está e o que se
    // espera (peça, orçamento). Limpos quando a situação sai dessas duas. Retorno vencido é aviso, não situação.
    maintenanceDueOn: date("maintenance_due_on", { mode: "string" }),
    maintenanceSupplierId: text("maintenance_supplier_id").references(() => suppliers.id),
    maintenanceNote: text("maintenance_note").notNull().default(""),
    purchasePriceCents: integer("purchase_price_cents"),
    warrantyUntil: date("warranty_until", { mode: "string" }),
    status: text("status").$type<AssetStatus>().notNull().default("in_use"),
    lampHours: integer("lamp_hours"),
    lampLifeHours: integer("lamp_life_hours"),
    // Empréstimo em aberto: com quem está e até quando (dia). `loaned_to` nulo = não está emprestado.
    loanedTo: text("loaned_to"),
    loanDueOn: date("loan_due_on", { mode: "string" }),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("assets_asset_number_key").on(table.assetNumber),
    uniqueIndex("assets_label_code_key").on(table.labelCode),
    uniqueIndex("assets_legacy_tag_key").on(table.legacyTag),
    index("assets_sector_idx").on(table.sectorId),
    index("assets_location_idx").on(table.locationId),
    index("assets_status_idx").on(table.status),
    index("assets_responsible_idx").on(table.responsibleEmail),
    index("assets_team_idx").on(table.teamId),
  ],
);

// Aceite do termo de responsabilidade: a pessoa confirma que recebeu e responde pelos equipamentos listados. Só
// inserções (cada aceite é um registro, com os nomes copiados). Vale para o equipamento enquanto o responsável for o
// mesmo (`assets.responsible_since` anterior ao aceite).
export const responsibilityAcceptances = patrimonioSchema.table(
  "responsibility_acceptances",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    email: text("email").notNull(),
    name: text("name").notNull(),
    // Texto do termo aceito (a versão em vigor no momento), para o registro valer sozinho.
    termText: text("term_text").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("responsibility_acceptances_asset_idx").on(table.assetId, table.email)],
);

// Histórico do equipamento. Só inserções; a única atualização permitida é marcar `reversed_by_event_id` no registro
// que foi estornado. O índice único em `reverses_event_id` impede dois estornos do mesmo registro, mesmo com dois
// cliques ao mesmo tempo. `seq` dá a ordem (dois registros da mesma transação têm a mesma hora).
export const assetEvents = patrimonioSchema.table(
  "asset_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    type: text("type").$type<AssetEventType>().notNull(),
    data: jsonb("data").$type<AssetEventData>().notNull(),
    // Mão de obra da intervenção (serviço de terceiro), em centavos. Coluna própria para a soma de custos.
    laborCents: integer("labor_cents"),
    actorEmail: text("actor_email").notNull(),
    actorName: text("actor_name").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    reversesEventId: text("reverses_event_id"),
    reversedByEventId: text("reversed_by_event_id"),
  },
  (table) => [index("asset_events_asset_idx").on(table.assetId, table.seq), index("asset_events_seq_idx").on(table.seq), uniqueIndex("asset_events_reverses_key").on(table.reversesEventId)],
);

// Item de estoque: o que se conta por QUANTIDADE (material de consumo, suprimento, livro da editora), sem ficha por
// unidade. `quantity` é o saldo atual e só muda junto com um registro em stock_movements, na mesma transação.
// `code` é o código de quem usa (SKU, ISBN, referência do fornecedor); livre e opcional.
export const stockItems = patrimonioSchema.table(
  "stock_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sectorId: text("sector_id")
      .notNull()
      .references(() => sectors.id),
    code: text("code").notNull().default(""),
    name: text("name").notNull(),
    unit: text("unit").notNull().default("un"),
    locationId: text("location_id").references(() => locations.id),
    minQuantity: integer("min_quantity").notNull().default(0),
    quantity: integer("quantity").notNull().default(0),
    // Custo unitário da última entrada que informou valor, em centavos.
    lastUnitCostCents: integer("last_unit_cost_cents"),
    notes: text("notes").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("stock_items_sector_idx").on(table.sectorId), uniqueIndex("stock_items_sector_name_key").on(table.sectorId, table.name)],
);

// Movimentações do estoque. Só inserções, como asset_events: entrada, saída, ajuste (contagem) e estorno. `delta` é
// o quanto o saldo mudou (negativo na saída) e `balance_after` o saldo que ficou. O índice único em
// `reverses_movement_id` impede dois estornos do mesmo registro.
export const stockMovements = patrimonioSchema.table(
  "stock_movements",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    seq: integer("seq").notNull().generatedAlwaysAsIdentity(),
    itemId: text("item_id")
      .notNull()
      .references(() => stockItems.id),
    type: text("type").$type<StockMovementType>().notNull(),
    delta: integer("delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    unitCostCents: integer("unit_cost_cents"),
    // De onde veio (entrada) ou para quem/onde foi (saída). Texto livre.
    counterpart: text("counterpart").notNull().default(""),
    note: text("note").notNull().default(""),
    actorEmail: text("actor_email").notNull(),
    actorName: text("actor_name").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    reversesMovementId: text("reverses_movement_id"),
    reversedByMovementId: text("reversed_by_movement_id"),
  },
  (table) => [
    index("stock_movements_item_idx").on(table.itemId, table.seq),
    index("stock_movements_seq_idx").on(table.seq),
    uniqueIndex("stock_movements_reverses_key").on(table.reversesMovementId),
  ],
);

// Vínculo entre dois equipamentos do mesmo setor. `part_of`: asset_id FAZ PARTE de related_asset_id (monitor de uma
// estação, fonte de um notebook). `related`: usados juntos, sem hierarquia. Não se apaga: é desfeito (`removed_at`).
export const assetLinks = patrimonioSchema.table(
  "asset_links",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    relatedAssetId: text("related_asset_id")
      .notNull()
      .references(() => assets.id),
    kind: text("kind").$type<AssetLinkKind>().notNull(),
    note: text("note").notNull().default(""),
    createdByEmail: text("created_by_email").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedByName: text("removed_by_name"),
  },
  (table) => [
    uniqueIndex("asset_links_pair_key").on(table.assetId, table.relatedAssetId).where(sql`${table.removedAt} is null`),
    index("asset_links_related_idx").on(table.relatedAssetId),
  ],
);

// Conferência (inventário) de um local, por setor: o que deveria estar lá no início (`expected`) e o que foi achado
// (`found_at`). Equipamento achado que é de outro local entra com `expected` falso e o local de cadastro copiado.
// A conferência não muda equipamento nenhum: mudar de local é ação à parte, com registro próprio. Só recebe
// inserções e marcações; depois de encerrada (`closed_at`), não muda mais.
export const inventories = patrimonioSchema.table(
  "inventories",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sectorId: text("sector_id")
      .notNull()
      .references(() => sectors.id),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id),
    locationName: text("location_name").notNull(),
    startedByEmail: text("started_by_email").notNull(),
    startedByName: text("started_by_name").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closedByName: text("closed_by_name"),
  },
  (table) => [
    index("inventories_sector_idx").on(table.sectorId),
    // Uma conferência aberta por local em cada setor.
    uniqueIndex("inventories_open_key").on(table.sectorId, table.locationId).where(sql`${table.closedAt} is null`),
  ],
);

export const inventoryItems = patrimonioSchema.table(
  "inventory_items",
  {
    inventoryId: text("inventory_id")
      .notNull()
      .references(() => inventories.id),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    expected: boolean("expected").notNull(),
    // Onde o cadastro dizia que estava, quando não era este local.
    fromLocationName: text("from_location_name"),
    foundAt: timestamp("found_at", { withTimezone: true }),
    foundByName: text("found_by_name"),
  },
  (table) => [primaryKey({ columns: [table.inventoryId, table.assetId] })],
);

// Equipamento citado num chamado do Colabora (o plugin de chamados; dependência opcional). O chamado vive no Zammad:
// aqui ficam o id, o número e o título copiados na abertura. Só recebe inserções.
export const assetTickets = patrimonioSchema.table(
  "asset_tickets",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    assetId: text("asset_id")
      .notNull()
      .references(() => assets.id),
    ticketId: integer("ticket_id").notNull(),
    ticketNumber: text("ticket_number").notNull(),
    ticketTitle: text("ticket_title").notNull().default(""),
    openedByEmail: text("opened_by_email").notNull(),
    openedByName: text("opened_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("asset_tickets_pair_key").on(table.assetId, table.ticketId), index("asset_tickets_ticket_idx").on(table.ticketId)],
);

// Aparência dos códigos nas telas (configuração da instituição, uma linha só, `id = 'main'`): o tom do selo da
// etiqueta e o do número de patrimônio (shared/rules/badges.ts). Sem linha, valem os padrões. É configuração, não
// registro: a linha é regravada.
export const displaySettings = patrimonioSchema.table("display_settings", {
  id: text("id").primaryKey().default("main"),
  labelTone: text("label_tone").notNull().default("primary"),
  assetNumberTone: text("asset_number_tone").notNull().default("neutral"),
  // A etiqueta impressa leva logo: a imagem enviada em /admin/patrimonio (mídia do core) ou, sem ela, a da marca do portal.
  labelLogo: boolean("label_logo").notNull().default(true),
  labelLogoMediaId: text("label_logo_media_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
