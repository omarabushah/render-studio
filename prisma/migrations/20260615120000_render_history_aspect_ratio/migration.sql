-- AlterTable: add aspectratio to render_history (backward-compatible, existing rows default to 'match')
-- Note: column name is lowercase because PostgreSQL folds unquoted identifiers.
-- Prisma maps field `aspectRatio` -> column `aspectratio` via @map("aspectratio").
ALTER TABLE "render_history" ADD COLUMN IF NOT EXISTS "aspectratio" TEXT NOT NULL DEFAULT 'match';
