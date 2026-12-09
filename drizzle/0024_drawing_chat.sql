CREATE TABLE "drawing_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drawing_id" uuid NOT NULL,
	"user_id" uuid,
	"body" text NOT NULL,
	"at" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drawing_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "drawing_messages" ADD CONSTRAINT "drawing_messages_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawing_messages" ADD CONSTRAINT "drawing_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "drawing_messages_drawing_idx" ON "drawing_messages" USING btree ("drawing_id","created_at");