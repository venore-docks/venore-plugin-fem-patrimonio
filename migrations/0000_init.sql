CREATE SCHEMA "patrimonio";
--> statement-breakpoint
CREATE TABLE "patrimonio"."asset_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"tracks_lamp_hours" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."asset_events" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "patrimonio"."asset_events_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"asset_id" text NOT NULL,
	"type" text NOT NULL,
	"data" jsonb NOT NULL,
	"labor_cents" integer,
	"actor_email" text NOT NULL,
	"actor_name" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reverses_event_id" text,
	"reversed_by_event_id" text
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."assets" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_number" text NOT NULL,
	"label_code" text,
	"category_id" text NOT NULL,
	"brand" text NOT NULL,
	"model" text NOT NULL,
	"serial" text DEFAULT '' NOT NULL,
	"location_id" text NOT NULL,
	"custodian_name" text DEFAULT '' NOT NULL,
	"acquired_on" date,
	"purchase_price_cents" integer,
	"warranty_until" date,
	"status" text DEFAULT 'in_use' NOT NULL,
	"lamp_hours" integer,
	"lamp_life_hours" integer,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."label_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"quantity" integer NOT NULL,
	"created_by_email" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."labels" (
	"code" text PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"target_type" text,
	"target_id" text,
	"assigned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."locations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"area" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_events" ADD CONSTRAINT "asset_events_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_label_code_labels_code_fk" FOREIGN KEY ("label_code") REFERENCES "patrimonio"."labels"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_category_id_asset_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "patrimonio"."asset_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "patrimonio"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."labels" ADD CONSTRAINT "labels_batch_id_label_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "patrimonio"."label_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_categories_name_key" ON "patrimonio"."asset_categories" USING btree ("name");--> statement-breakpoint
CREATE INDEX "asset_events_asset_idx" ON "patrimonio"."asset_events" USING btree ("asset_id","seq");--> statement-breakpoint
CREATE INDEX "asset_events_seq_idx" ON "patrimonio"."asset_events" USING btree ("seq");--> statement-breakpoint
CREATE UNIQUE INDEX "asset_events_reverses_key" ON "patrimonio"."asset_events" USING btree ("reverses_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_asset_number_key" ON "patrimonio"."assets" USING btree ("asset_number");--> statement-breakpoint
CREATE UNIQUE INDEX "assets_label_code_key" ON "patrimonio"."assets" USING btree ("label_code");--> statement-breakpoint
CREATE INDEX "assets_location_idx" ON "patrimonio"."assets" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "assets_status_idx" ON "patrimonio"."assets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "labels_batch_idx" ON "patrimonio"."labels" USING btree ("batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "labels_target_key" ON "patrimonio"."labels" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_name_key" ON "patrimonio"."locations" USING btree ("name");