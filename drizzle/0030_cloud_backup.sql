CREATE TABLE "cloud_backups" (
	"drawing_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"pdf_file_id" text,
	"json_file_id" text,
	"web_url" text,
	"auto" boolean DEFAULT false NOT NULL,
	"version" bigint,
	"backed_up_at" timestamp with time zone,
	"error" text,
	CONSTRAINT "cloud_backups_drawing_id_connection_id_pk" PRIMARY KEY("drawing_id","connection_id")
);
--> statement-breakpoint
ALTER TABLE "cloud_backups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cloud_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"account_name" text DEFAULT '' NOT NULL,
	"refresh_token" "bytea" NOT NULL,
	"access_token" "bytea",
	"access_expires_at" timestamp with time zone,
	"folder_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cloud_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cloud_backups" ADD CONSTRAINT "cloud_backups_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cloud_backups" ADD CONSTRAINT "cloud_backups_connection_id_cloud_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."cloud_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cloud_connections" ADD CONSTRAINT "cloud_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cloud_connections_user_provider_idx" ON "cloud_connections" USING btree ("user_id","provider");