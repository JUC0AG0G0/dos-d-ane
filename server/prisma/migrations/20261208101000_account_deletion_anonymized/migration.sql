-- Suppression de compte : les données de posture sont gardées, détachées du
-- compte et de ses appareils (userId et deviceId mis à null), pour
-- l'entraînement des modèles. deviceType garde le type de l'appareil.

-- DropForeignKey
ALTER TABLE "analysisSessions" DROP CONSTRAINT "analysisSessions_userId_fkey";

-- DropForeignKey
ALTER TABLE "deviceSessions" DROP CONSTRAINT "deviceSessions_deviceId_fkey";

-- AlterTable
ALTER TABLE "analysisSessions" ALTER COLUMN "userId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "deviceSessions" ADD COLUMN     "deviceType" TEXT,
ALTER COLUMN "deviceId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "analysisSessions" ADD CONSTRAINT "analysisSessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deviceSessions" ADD CONSTRAINT "deviceSessions_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Participations existantes : type de leur appareil.
UPDATE "deviceSessions" SET "deviceType" = "devices"."type"
    FROM "devices" WHERE "devices"."id" = "deviceSessions"."deviceId";
