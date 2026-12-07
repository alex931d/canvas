CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"icon" text DEFAULT '📘' NOT NULL,
	"color" text DEFAULT 'sky' NOT NULL,
	"cover" text DEFAULT 'forest' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "goal_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goal_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"best_score" real,
	"tests" integer DEFAULT 0 NOT NULL,
	"mastered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "goal_steps" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"course_id" uuid,
	"title" text NOT NULL,
	"why" text,
	"target_date" text,
	"source" text DEFAULT 'text' NOT NULL,
	"drawing_id" uuid,
	"tutor_note" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "goals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "study_spaces" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"cover" text DEFAULT 'dusk' NOT NULL,
	"cover_image" "bytea",
	"cover_mime" text,
	"title" text,
	"quote" text,
	"icon" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_spaces" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_tests" ALTER COLUMN "drawing_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_tests" ALTER COLUMN "frame_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_tests" ADD COLUMN "goal_step_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_tests" ADD COLUMN "time_limit" integer;--> statement-breakpoint
ALTER TABLE "drawings" ADD COLUMN "course_id" uuid;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_steps" ADD CONSTRAINT "goal_steps_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_drawing_id_drawings_id_fk" FOREIGN KEY ("drawing_id") REFERENCES "public"."drawings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_spaces" ADD CONSTRAINT "study_spaces_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courses_user_idx" ON "courses" USING btree ("user_id","position");--> statement-breakpoint
CREATE INDEX "goal_steps_goal_idx" ON "goal_steps" USING btree ("goal_id","position");--> statement-breakpoint
CREATE INDEX "goals_user_idx" ON "goals" USING btree ("user_id","status","created_at");--> statement-breakpoint
ALTER TABLE "ai_tests" ADD CONSTRAINT "ai_tests_goal_step_id_goal_steps_id_fk" FOREIGN KEY ("goal_step_id") REFERENCES "public"."goal_steps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drawings" ADD CONSTRAINT "drawings_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;