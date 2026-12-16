CREATE TABLE "patrimonio"."display_settings" (
	"id" text PRIMARY KEY DEFAULT 'main' NOT NULL,
	"label_tone" text DEFAULT 'primary' NOT NULL,
	"asset_number_tone" text DEFAULT 'neutral' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
