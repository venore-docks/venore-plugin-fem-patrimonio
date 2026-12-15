import { boolean, date, index, integer, jsonb, pgSchema, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AssetEventData, AssetEventType, AssetStatus, StockMovementType } from "../../contracts/types";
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

// Onde os equipamentos ficam: salas, laboratórios, depósitos. `area` agrupa na tela (bloco, andar).
export const locations = patrimonioSchema.table(
  "locations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    area: text("area").notNull().default(""),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("locations_name_key").on(table.name)],
);

// Projetor, Notebook, Impressora... `tracks_lamp_hours` liga os campos de horas de lâmpada (projetor).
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
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("asset_categories_sector_name_key").on(table.sectorId, table.name)],
);

// Um lote de etiquetas gerado de uma vez (uma folha de impressão).
export const labelBatches = patrimonioSchema.table("label_batches", {
  id: serial("id").primaryKey(),
  // O setor que gerou o lote: uma etiqueta livre só cadastra equipamento desse setor.
  sectorId: text("sector_id")
    .notNull()
    .references(() => sectors.id),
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
    categoryId: text("category_id")
      .notNull()
      .references(() => assetCategories.id),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    serial: text("serial").notNull().default(""),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id),
    // Quem usa no dia a dia. Texto livre: nem todo responsável tem conta no portal.
    custodianName: text("custodian_name").notNull().default(""),
    acquiredOn: date("acquired_on", { mode: "string" }),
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
    index("assets_sector_idx").on(table.sectorId),
    index("assets_location_idx").on(table.locationId),
    index("assets_status_idx").on(table.status),
  ],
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
