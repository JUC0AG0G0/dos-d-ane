-- Provenance des captures (server/docs/etude-harmonisation-donnees.md) :
-- version du format commun, modèle de pose et traitement des points, pour
-- croiser les données et relancer des algorithmes sur le serveur.
-- Les captures existantes sont complétées d'après leur appareil :
-- - Pi (enregistrement, clientId rempli) : MoveNet Thunder, points bruts
--   (modèle par défaut du Pi, edge/posture/movenet.py) ;
-- - téléphone : points lissés, modèle inconnu (Lightning ou Thunder, non envoyé) ;
-- - autres : inconnus.

-- CreateEnum
CREATE TYPE "KeypointProcessing" AS ENUM ('raw', 'smoothed');

-- AlterTable
ALTER TABLE "captures" ADD COLUMN     "formatVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "processing" "KeypointProcessing";

UPDATE "captures" SET "model" = 'movenet-thunder', "processing" = 'raw'
WHERE "clientId" IS NOT NULL;

UPDATE "captures" c SET "processing" = 'smoothed'
FROM "deviceSessions" ds
WHERE ds."id" = c."deviceSessionId"
  AND c."clientId" IS NULL
  AND ds."deviceType" = 'mobile';
