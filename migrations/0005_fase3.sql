CREATE TABLE "patrimonio"."asset_links" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"related_asset_id" text NOT NULL,
	"kind" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by_email" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by_name" text
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."asset_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"ticket_id" integer NOT NULL,
	"ticket_number" text NOT NULL,
	"ticket_title" text DEFAULT '' NOT NULL,
	"opened_by_email" text NOT NULL,
	"opened_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."inventories" (
	"id" text PRIMARY KEY NOT NULL,
	"sector_id" text NOT NULL,
	"location_id" text NOT NULL,
	"location_name" text NOT NULL,
	"started_by_email" text NOT NULL,
	"started_by_name" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by_name" text
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."inventory_items" (
	"inventory_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"expected" boolean NOT NULL,
	"from_location_name" text,
	"found_at" timestamp with time zone,
	"found_by_name" text,
	CONSTRAINT "inventory_items_inventory_id_asset_id_pk" PRIMARY KEY("inventory_id","asset_id")
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "purchase_supplier_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "invoice_number" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "maintenance_due_on" date;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "maintenance_supplier_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "maintenance_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_links" ADD CONSTRAINT "asset_links_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_links" ADD CONSTRAINT "asset_links_related_asset_id_assets_id_fk" FOREIGN KEY ("related_asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_tickets" ADD CONSTRAINT "asset_tickets_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."inventories" ADD CONSTRAINT "inventories_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "patrimonio"."sectors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."inventories" ADD CONSTRAINT "inventories_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "patrimonio"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."inventory_items" ADD CONSTRAINT "inventory_items_inventory_id_inventories_id_fk" FOREIGN KEY ("inventory_id") REFERENCES "patrimonio"."inventories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."inventory_items" ADD CONSTRAINT "inventory_items_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_links_pair_key" ON "patrimonio"."asset_links" USING btree ("asset_id","related_asset_id") WHERE "patrimonio"."asset_links"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "asset_links_related_idx" ON "patrimonio"."asset_links" USING btree ("related_asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "asset_tickets_pair_key" ON "patrimonio"."asset_tickets" USING btree ("asset_id","ticket_id");--> statement-breakpoint
CREATE INDEX "asset_tickets_ticket_idx" ON "patrimonio"."asset_tickets" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "inventories_sector_idx" ON "patrimonio"."inventories" USING btree ("sector_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventories_open_key" ON "patrimonio"."inventories" USING btree ("sector_id","location_id") WHERE "patrimonio"."inventories"."closed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_name_key" ON "patrimonio"."suppliers" USING btree ("name_key") WHERE "patrimonio"."suppliers"."active";--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_purchase_supplier_id_suppliers_id_fk" FOREIGN KEY ("purchase_supplier_id") REFERENCES "patrimonio"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_maintenance_supplier_id_suppliers_id_fk" FOREIGN KEY ("maintenance_supplier_id") REFERENCES "patrimonio"."suppliers"("id") ON DELETE no action ON UPDATE no action;