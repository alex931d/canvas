CREATE TABLE "weekly_emails" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"off" boolean DEFAULT false NOT NULL,
	"last_week" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_emails_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "weekly_emails" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "weekly_emails" ADD CONSTRAINT "weekly_emails_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;