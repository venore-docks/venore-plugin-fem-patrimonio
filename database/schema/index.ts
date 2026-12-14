import { boolean, date, index, integer, jsonb, pgSchema, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { AssetEventData, AssetEventType, AssetStatus } from "../../contracts/types";

export const patrimonioSchema = pgSchema("patrimonio");

// Pessoas são identificadas pelo E-MAIL (minúsculo), sem FK para auth.users: um plugin não lê o schema do core. O nome
// é guardado junto para o histórico não depender de outra leitura (e continuar legível se a conta sair do portal).
//
// Nada se apaga. Locais e categorias são desativados (`active`); o histórico de um equipamento (asset_events) só
// recebe inserções, e um erro se desfaz com um estorno, que é outro registro.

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
    name: text("name").notNull(),
    tracksLampHours: boolean("tracks_lamp_hours").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("asset_categories_name_key").on(table.name)],
);

// Um lote de etiquetas gerado de uma vez (uma folha de impressão).
export const labelBatches = patrimonioSchema.table("label_batches", {
  id: serial("id").primaryKey(),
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
    // Número de patrimônio, em maiúsculas. Pode ser corrigido: a etiqueta aponta para o id, não para o número.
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
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("assets_asset_number_key").on(table.assetNumber),
    uniqueIndex("assets_label_code_key").on(table.labelCode),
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
