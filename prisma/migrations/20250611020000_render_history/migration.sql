-- CreateTable
CREATE TABLE IF NOT EXISTS "render_history" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "roomType" TEXT NOT NULL,
    "creativity" INTEGER NOT NULL DEFAULT 50,
    "hd" BOOLEAN NOT NULL DEFAULT true,
    "predictionId" TEXT,
    "imageUrl" TEXT,
    "creditsCost" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'succeeded',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "render_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "render_history_userId_createdAt_idx" ON "render_history"("userId", "createdAt" DESC);

DO $$ BEGIN
  ALTER TABLE "render_history" ADD CONSTRAINT "render_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
