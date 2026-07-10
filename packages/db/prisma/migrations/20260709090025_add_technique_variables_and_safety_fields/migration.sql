-- AlterTable
ALTER TABLE "technique" ADD COLUMN     "contraindications" TEXT,
ADD COLUMN     "evidenceSource" TEXT,
ADD COLUMN     "indications" TEXT;

-- CreateTable
CREATE TABLE "technique_variable" (
    "id" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "options" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technique_variable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technique_variable_techniqueId_idx" ON "technique_variable"("techniqueId");

-- CreateIndex
CREATE UNIQUE INDEX "technique_variable_techniqueId_name_key" ON "technique_variable"("techniqueId", "name");

-- AddForeignKey
ALTER TABLE "technique_variable" ADD CONSTRAINT "technique_variable_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
