-- Postman folders each collection runs. Empty means the collection has no tests linked.
ALTER TABLE "collections" ADD COLUMN "folders" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
