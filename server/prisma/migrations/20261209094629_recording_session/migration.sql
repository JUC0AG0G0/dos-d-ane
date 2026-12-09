-- Session d'enregistrement (edge/docs/liaison-serveur.md §9) : type de session,
-- accord et pseudonyme du volontaire, étapes du programme, et captures
-- étiquetées envoyées par le Pi. Les sessions existantes deviennent normal.

-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('normal', 'recording');

-- CreateEnum
CREATE TYPE "RecordingLabel" AS ENUM ('CALIBRATION', 'GOOD', 'FORWARD_HEAD', 'TRUNK_FORWARD', 'TRUNK_BACKWARD', 'NECK_FLEXION', 'TRANSITION');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('to_check', 'validated', 'removed');

-- CreateEnum
CREATE TYPE "BodySide" AS ENUM ('left', 'right');

-- AlterTable
ALTER TABLE "analysisSessions" ADD COLUMN     "kind" "SessionKind" NOT NULL DEFAULT 'normal',
ADD COLUMN     "pseudonym" TEXT,
ADD COLUMN     "recordingConsentAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "captures" ADD COLUMN     "clientId" TEXT,
ADD COLUMN     "label" "RecordingLabel",
ADD COLUMN     "side" "BodySide",
ADD COLUMN     "stepId" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pseudonym" TEXT;

-- CreateTable
CREATE TABLE "recordingSteps" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "analysisSessionId" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "label" "RecordingLabel" NOT NULL,
    "status" "StepStatus" NOT NULL DEFAULT 'to_check',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recordingSteps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "recordingSteps_analysisSessionId_index_key" ON "recordingSteps"("analysisSessionId", "index");

-- CreateIndex
CREATE INDEX "captures_stepId_idx" ON "captures"("stepId");

-- CreateIndex
CREATE UNIQUE INDEX "captures_deviceSessionId_clientId_key" ON "captures"("deviceSessionId", "clientId");

-- CreateIndex
CREATE UNIQUE INDEX "users_pseudonym_key" ON "users"("pseudonym");

-- AddForeignKey
ALTER TABLE "recordingSteps" ADD CONSTRAINT "recordingSteps_analysisSessionId_fkey" FOREIGN KEY ("analysisSessionId") REFERENCES "analysisSessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captures" ADD CONSTRAINT "captures_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "recordingSteps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ajouts à la main (Prisma ne sait pas les décrire).

-- Numéros des pseudonymes : P05, P06… (P01 à P04 sont les volontaires
-- enregistrés au terminal). Une séquence ne donne jamais deux fois le même
-- numéro, même pour deux enregistrements lancés en même temps.
CREATE SEQUENCE "pseudonymSeq" START 5;

-- Un enregistrement a toujours l'heure de l'accord et le pseudonyme ; une
-- session normale n'a ni l'un ni l'autre.
ALTER TABLE "analysisSessions" ADD CONSTRAINT "analysisSessions_recording_check"
    CHECK (("kind" = 'recording') = ("recordingConsentAt" IS NOT NULL)
       AND ("kind" = 'recording') = ("pseudonym" IS NOT NULL));

-- Une étape commence à 1 et sa consigne n'est jamais TRANSITION (étiquette
-- des images seulement).
ALTER TABLE "recordingSteps" ADD CONSTRAINT "recordingSteps_check"
    CHECK ("index" >= 1 AND "label" <> 'TRANSITION');

-- Capture d'un enregistrement : clientId, label et stepId ensemble ; side
-- seulement avec eux (null si le côté est douteux). Captures du téléphone :
-- aucun des quatre.
ALTER TABLE "captures" ADD CONSTRAINT "captures_recording_check"
    CHECK (("clientId" IS NULL) = ("label" IS NULL)
       AND ("clientId" IS NULL) = ("stepId" IS NULL)
       AND ("side" IS NULL OR "clientId" IS NOT NULL));
