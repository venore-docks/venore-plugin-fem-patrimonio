CREATE TABLE "patrimonio"."location_admins" (
	"email" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"added_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."location_areas" (
	"id" text PRIMARY KEY NOT NULL,
	"unit_id" text,
	"scope" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."location_merges" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "patrimonio"."location_merges_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"from_location_id" text NOT NULL,
	"to_location_id" text NOT NULL,
	"from_label" text NOT NULL,
	"to_label" text NOT NULL,
	"asset_count" integer DEFAULT 0 NOT NULL,
	"stock_item_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"actor_email" text NOT NULL,
	"actor_name" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reverses_merge_id" text,
	"reversed_by_merge_id" text
);
--> statement-breakpoint
CREATE TABLE "patrimonio"."units" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "patrimonio"."locations_name_key";--> statement-breakpoint
ALTER TABLE "patrimonio"."assets" ADD COLUMN "legacy_tag" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD COLUMN "unit_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD COLUMN "area_id" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD COLUMN "scope" text DEFAULT '/' NOT NULL;--> statement-breakpoint
-- name_key entra vazia: os locais que ja existem ganham a chave abaixo, e so depois a coluna passa a NOT NULL.
ALTER TABLE "patrimonio"."locations" ADD COLUMN "name_key" text;--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD COLUMN "merged_into_id" text;--> statement-breakpoint
-- Chave de comparacao, igual a placeKey() de shared/rules/places.ts: sem acento, minuscula, numero separado da
-- palavra, pontuacao vira espaco, abreviacoes por extenso, zeros a esquerda fora. Funcao temporaria desta migration.
CREATE FUNCTION "patrimonio"."migration_place_key"(value text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  k text;
BEGIN
  k := lower(translate(coalesce(value, ''),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'));
  k := regexp_replace(k, '([a-z])([0-9])', '\1 \2', 'g');
  k := regexp_replace(k, '([0-9])([a-z])', '\1 \2', 'g');
  k := regexp_replace(k, '[^a-z0-9]+', ' ', 'g');
  k := regexp_replace(k, '\msl\M', 'sala', 'g');
  k := regexp_replace(k, '\mlabs?\M', 'laboratorio', 'g');
  k := regexp_replace(k, '\mblc?\M', 'bloco', 'g');
  k := regexp_replace(k, '\mdep\M', 'deposito', 'g');
  k := regexp_replace(k, '\msec\M', 'secretaria', 'g');
  k := regexp_replace(k, '\madm(in)?\M', 'administrativo', 'g');
  k := regexp_replace(k, '\maud\M', 'auditorio', 'g');
  k := regexp_replace(k, '\mbib\M', 'biblioteca', 'g');
  k := regexp_replace(k, '\mcoord\M', 'coordenacao', 'g');
  k := regexp_replace(k, '\m0+([0-9])', '\1', 'g');
  RETURN regexp_replace(trim(k), '\s+', ' ', 'g');
END;
$$;--> statement-breakpoint
-- Unidades da FEM. Os locais que ja existem ficam direto em FEM (sem unidade) ate alguem corrigir.
INSERT INTO "patrimonio"."units" ("id", "name", "name_key") VALUES
  ('unidade-colegio-erasto-gaertner', 'Colégio Erasto Gaertner', 'colegio erasto gaertner'),
  ('unidade-faculdade-fidelis', 'Faculdade Fidelis', 'faculdade fidelis'),
  ('unidade-lar-menonita', 'Lar Menonita', 'lar menonita')
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
-- O antigo "Bloco ou area" (texto livre) vira a lista de blocos em FEM, um por chave ("Bloco A" e "Bl. A" viram um so).
INSERT INTO "patrimonio"."location_areas" ("id", "unit_id", "scope", "name", "name_key")
SELECT gen_random_uuid()::text, NULL, '', min(trim(s."area")), s."key"
FROM (
  SELECT "area", "patrimonio"."migration_place_key"("area") AS "key" FROM "patrimonio"."locations" WHERE trim("area") <> ''
) s
WHERE s."key" <> ''
GROUP BY s."key";--> statement-breakpoint
UPDATE "patrimonio"."locations" l SET "area_id" = a."id"
FROM "patrimonio"."location_areas" a
WHERE trim(l."area") <> '' AND a."unit_id" IS NULL AND a."name_key" = "patrimonio"."migration_place_key"(l."area");--> statement-breakpoint
UPDATE "patrimonio"."locations" SET "scope" = '/' || coalesce("area_id", ''), "name_key" = "patrimonio"."migration_place_key"("name");--> statement-breakpoint
-- Duplicados que ja existiam ("Sala 1" e "Sala 01" no mesmo bloco) nao podem impedir o indice unico: o mais antigo
-- fica com a chave e os outros ganham um sufixo. A tela de locais aponta os duplicados para mesclar.
UPDATE "patrimonio"."locations" l SET "name_key" = l."name_key" || ' ~' || l."id"
WHERE l."active" AND EXISTS (
  SELECT 1 FROM "patrimonio"."locations" o
  WHERE o."active" AND o."scope" = l."scope" AND o."name_key" = l."name_key" AND (o."created_at", o."id") < (l."created_at", l."id")
);--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ALTER COLUMN "name_key" SET NOT NULL;--> statement-breakpoint
DROP FUNCTION "patrimonio"."migration_place_key"(text);--> statement-breakpoint
ALTER TABLE "patrimonio"."location_areas" ADD CONSTRAINT "location_areas_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "patrimonio"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."location_merges" ADD CONSTRAINT "location_merges_from_location_id_locations_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "patrimonio"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."location_merges" ADD CONSTRAINT "location_merges_to_location_id_locations_id_fk" FOREIGN KEY ("to_location_id") REFERENCES "patrimonio"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "location_areas_place_key" ON "patrimonio"."location_areas" USING btree ("scope","name_key") WHERE "patrimonio"."location_areas"."active";--> statement-breakpoint
CREATE INDEX "location_merges_seq_idx" ON "patrimonio"."location_merges" USING btree ("seq");--> statement-breakpoint
CREATE UNIQUE INDEX "location_merges_reverses_key" ON "patrimonio"."location_merges" USING btree ("reverses_merge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "units_name_key" ON "patrimonio"."units" USING btree ("name_key") WHERE "patrimonio"."units"."active";--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD CONSTRAINT "locations_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "patrimonio"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patrimonio"."locations" ADD CONSTRAINT "locations_area_id_location_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "patrimonio"."location_areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assets_legacy_tag_key" ON "patrimonio"."assets" USING btree ("legacy_tag");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_place_key" ON "patrimonio"."locations" USING btree ("scope","name_key") WHERE "patrimonio"."locations"."active";