CREATE TABLE "patrimonio"."responsibility_acceptances" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_id" text NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"term_text" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."team_members" (
	"team_id" text NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_members_team_id_email_pk" PRIMARY KEY("team_id","email")
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."teams" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patrimonio"."asset_categories" ADD COLUMN "custom_fields" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "responsible_email" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "responsible_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "team_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "responsible_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "custom_values" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."responsibility_acceptances" ADD CONSTRAINT "responsibility_acceptances_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "patrimonio"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "patrimonio"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "responsibility_acceptances_asset_idx" ON "patrimonio"."responsibility_acceptances" USING btree ("asset_id","email");--> statement-breakpoint
CREATE INDEX "team_members_email_idx" ON "patrimonio"."team_members" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_name_key" ON "patrimonio"."teams" USING btree ("name_key") WHERE "patrimonio"."teams"."active";--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD CONSTRAINT "assets_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "patrimonio"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_responsible_idx" ON "patrimonio"."assets" USING btree ("responsible_email");--> statement-breakpoint
CREATE INDEX "assets_team_idx" ON "patrimonio"."assets" USING btree ("team_id");