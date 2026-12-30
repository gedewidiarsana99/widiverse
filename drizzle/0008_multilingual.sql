ALTER TABLE "pages" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "translation_group" uuid;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "translation_group" uuid;--> statement-breakpoint
CREATE INDEX "pages_translation_idx" ON "pages" USING btree ("translation_group");--> statement-breakpoint
CREATE INDEX "posts_translation_idx" ON "posts" USING btree ("translation_group");