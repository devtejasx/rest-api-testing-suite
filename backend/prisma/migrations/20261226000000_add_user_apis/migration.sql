-- CreateTable
CREATE TABLE "user_apis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" TEXT NOT NULL,
    "lastRun" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_apis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_apis_userId_idx" ON "user_apis"("userId");

-- AddForeignKey
ALTER TABLE "user_apis" ADD CONSTRAINT "user_apis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

