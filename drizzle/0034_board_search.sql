CREATE TABLE "board_index" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drawing_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"layer" text DEFAULT 'sketch' NOT NULL,
	"element_id" text,
	"text" text NOT NULL,
	"box" jsonb
);
--> statement-breakpoint
ALTER TABLE "board_index" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "board_index_state" (
	"drawing_id" uuid PRIMARY KEY NOT NULL,
	"version" bigint DEFAULT -1 NOT NULL,
	"ink_version" bigint DEFAULT -1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "board_index_state" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ink_reads" (
	"drawing_id" uuid NOT NULL,
	"hash" text NOT NULL,
	"layer" text DEFAULT 'sketch' NOT NULL,
	"box" jsonb NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"diagram" text DEFAULT '' NOT NULL,
	"user_id" uuid,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ink_reads_drawing_id_hash_pk" PRIMARY KEY("drawing_id","hash")
);
--> statement-breakpoint
ALTER TABLE "ink_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "board_index" ADD CONSTRAINT "board_index_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_index_state" ADD CONSTRAINT "board_index_state_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ink_reads" ADD CONSTRAINT "ink_reads_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ink_reads" ADD CONSTRAINT "ink_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "board_index_drawing_idx" ON "board_index" USING btree ("drawing_id");--> statement-breakpoint
CREATE INDEX "board_index_text_idx" ON "board_index" USING gin (to_tsvector('simple', "text"));--> statement-breakpoint
CREATE INDEX "ink_reads_user_at_idx" ON "ink_reads" USING btree ("user_id","read_at");