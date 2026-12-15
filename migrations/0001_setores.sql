CREATE TABLE "patrimonio"."sector_members" (
	"sector_id" text NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"grants" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"added_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sector_members_sector_id_email_pk" PRIMARY KEY("sector_id","email")
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."sectors" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."stock_items" (
	"id" text PRIMARY KEY NOT NULL,
	"sector_id" text NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"unit" text DEFAULT 'un' NOT NULL,
	"location_id" text,
	"min_quantity" integer DEFAULT 0 NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"last_unit_cost_cents" integer,
	"notes" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."stock_movements" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "patrimonio"."stock_movements_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"item_id" text NOT NULL,
	"type" text NOT NULL,
	"delta" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"unit_cost_cents" integer,
	"counterpart" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"actor_email" text NOT NULL,
	"actor_name" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reverses_movement_id" text,
	"reversed_by_movement_id" text
);
--> statement-breakpoint
DROP INDEX "patrimonio"."asset_categories_name_key";--> statement-breakpoint
-- Editado a mao: o que ja existia (0.1.0, sem setores) passa a ser do setor "Tecnologia". A coluna entra vazia, o
-- setor so e criado se ha dados para herdar, as linhas sao preenchidas e so entao a coluna vira obrigatoria.
-- O setor nasce SEM administrador: quem define e a administracao do portal, em /admin/patrimonio.
ALTER TABLE "patrimonio"."asset_categories" ADD COLUMN "sector_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "sector_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "loaned_to" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "loan_due_on" date;--> statement-breakpoint
ALTER TABLE "patrimonio"."label_batches" ADD COLUMN "sector_id" text;--> statement-breakpoint
INSERT INTO "patrimonio"."sectors" ("id", "slug", "name", "description", "features")
SELECT 'setor-tecnologia', 'tecnologia', 'Tecnologia', 'Equipamentos cadastrados antes da divisao por setores.', '["assets","maintenance","lamp_hours","labels","costs"]'::jsonb
WHERE EXISTS (SELECT 1 FROM "patrimonio"."asset_categories") OR EXISTS (SELECT 1 FROM "patrimonio"."assets") OR EXISTS (SELECT 1 FROM "patrimonio"."label_batches");--> statement-breakpoint
UPDATE "patrimonio"."asset_categories" SET "sector_id" = 'setor-tecnologia' WHERE "sector_id" IS NULL;--> statement-breakpoint
UPDATE "patrimonio"."assets" SET "sector_id" = 'setor-tecnologia' WHERE "sector_id" IS NULL;--> statement-breakpoint
UPDATE "patrimonio"."label_batches" SET "sector_id" = 'setor-tecnologia' WHERE "sector_id" IS NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_categories" ALTER COLUMN "sector_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ALTER COLUMN "sector_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."label_batches" ALTER COLUMN "sector_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."sector_members" ADD CONSTRAINT "sector_members_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."stock_items" ADD CONSTRAINT "stock_items_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."stock_items" ADD CONSTRAINT "stock_items_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "patrimonio"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."stock_movements" ADD CONSTRAINT "stock_movements_item_id_stock_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "patrimonio"."stock_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sector_members_email_idx" ON "patrimonio"."sector_members" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "sectors_slug_key" ON "patrimonio"."sectors" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "sectors_name_key" ON "patrimonio"."sectors" USING btree ("name");--> statement-breakpoint
CREATE INDEX "stock_items_sector_idx" ON "patrimonio"."stock_items" USING btree ("sector_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_items_sector_name_key" ON "patrimonio"."stock_items" USING btree ("sector_id","name");--> statement-breakpoint
CREATE INDEX "stock_movements_item_idx" ON "patrimonio"."stock_movements" USING btree ("item_id","seq");--> statement-breakpoint
CREATE INDEX "stock_movements_seq_idx" ON "patrimonio"."stock_movements" USING btree ("seq");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_reverses_key" ON "patrimonio"."stock_movements" USING btree ("reverses_movement_id");--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_categories" ADD CONSTRAINT "asset_categories_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."label_batches" ADD CONSTRAINT "label_batches_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_categories_sector_name_key" ON "patrimonio"."asset_categories" USING btree ("sector_id","name");--> statement-breakpoint
CREATE INDEX "assets_sector_idx" ON "patrimonio"."assets" USING btree ("sector_id");