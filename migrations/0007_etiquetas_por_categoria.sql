ALTER TABLE "patrimonio"."asset_categories" ADD COLUMN "label_prefix" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."display_settings" ADD COLUMN "label_logo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "patrimonio"."label_batches" ADD COLUMN "category_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."label_batches" ADD CONSTRAINT "label_batches_category_id_asset_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "patrimonio"."asset_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_categories_label_prefix_key" ON "patrimonio"."asset_categories" USING btree ("label_prefix");