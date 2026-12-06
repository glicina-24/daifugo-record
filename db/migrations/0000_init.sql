CREATE TABLE "app_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"passphrase_hash" text NOT NULL,
	"passphrase_version" integer DEFAULT 1 NOT NULL,
	"point_rules_updated_at" timestamp with time zone,
	CONSTRAINT "app_settings_single_row" CHECK ("app_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "match_results" (
	"match_id" bigint NOT NULL,
	"player_id" bigint NOT NULL,
	"rank" smallint NOT NULL,
	CONSTRAINT "match_results_match_id_player_id_pk" PRIMARY KEY("match_id","player_id"),
	CONSTRAINT "match_results_rank_range" CHECK ("match_results"."rank" BETWEEN 1 AND 8)
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "matches_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"played_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"request_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matches_request_key_unique" UNIQUE("request_key")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "players_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_name_key_unique" UNIQUE("name_key"),
	CONSTRAINT "players_name_not_empty" CHECK ("players"."name" <> '')
);
--> statement-breakpoint
CREATE TABLE "point_rules" (
	"player_count" smallint NOT NULL,
	"rank" smallint NOT NULL,
	"points" integer NOT NULL,
	CONSTRAINT "point_rules_player_count_rank_pk" PRIMARY KEY("player_count","rank"),
	CONSTRAINT "point_rules_player_count_range" CHECK ("point_rules"."player_count" BETWEEN 3 AND 8),
	CONSTRAINT "point_rules_rank_range" CHECK ("point_rules"."rank" BETWEEN 1 AND "point_rules"."player_count")
);
--> statement-breakpoint
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_results" ADD CONSTRAINT "match_results_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_results_player_id_match_id_idx" ON "match_results" USING btree ("player_id","match_id");--> statement-breakpoint
CREATE INDEX "matches_played_at_id_idx" ON "matches" USING btree ("played_at","id");