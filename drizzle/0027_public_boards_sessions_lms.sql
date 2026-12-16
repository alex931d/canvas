CREATE TABLE "board_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"board_id" text NOT NULL,
	"reporter" text NOT NULL,
	"reason" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "board_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "drawing_sessions" (
	"drawing_id" uuid PRIMARY KEY NOT NULL,
	"started_by" uuid,
	"focus_minutes" integer DEFAULT 25 NOT NULL,
	"break_minutes" integer DEFAULT 5 NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"phase" text DEFAULT 'focus' NOT NULL,
	"ends_at" timestamp with time zone,
	"paused_left" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drawing_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "handin_files" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"drawing_id" uuid,
	"name" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"byte_size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "handin_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lms_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"base_url" text NOT NULL,
	"account_name" text DEFAULT '' NOT NULL,
	"token" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lms_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lms_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"drawing_id" uuid,
	"provider" text NOT NULL,
	"course_name" text NOT NULL,
	"assignment_name" text NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lms_submissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "published_boards" (
	"id" text PRIMARY KEY NOT NULL,
	"drawing_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"element_id" text,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"data" jsonb NOT NULL,
	"thumbnail" text,
	"listed" boolean DEFAULT true NOT NULL,
	"show_author" boolean DEFAULT true NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"hidden_at" timestamp with time zone,
	"hidden_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "published_boards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "board_reports" ADD CONSTRAINT "board_reports_board_id_published_boards_id_fk" FOREIGN KEY ("board_id") REFERENCES "public"."published_boards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawing_sessions" ADD CONSTRAINT "drawing_sessions_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawing_sessions" ADD CONSTRAINT "drawing_sessions_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handin_files" ADD CONSTRAINT "handin_files_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handin_files" ADD CONSTRAINT "handin_files_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_connections" ADD CONSTRAINT "lms_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_submissions" ADD CONSTRAINT "lms_submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_submissions" ADD CONSTRAINT "lms_submissions_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_boards" ADD CONSTRAINT "published_boards_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "published_boards" ADD CONSTRAINT "published_boards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "board_reports_once_idx" ON "board_reports" USING btree ("board_id","reporter");--> statement-breakpoint
CREATE INDEX "handin_files_user_idx" ON "handin_files" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lms_connections_user_provider_idx" ON "lms_connections" USING btree ("user_id","provider","base_url");--> statement-breakpoint
CREATE INDEX "lms_submissions_drawing_idx" ON "lms_submissions" USING btree ("drawing_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "published_boards_drawing_idx" ON "published_boards" USING btree ("drawing_id");--> statement-breakpoint
CREATE INDEX "published_boards_listed_idx" ON "published_boards" USING btree ("listed","updated_at");