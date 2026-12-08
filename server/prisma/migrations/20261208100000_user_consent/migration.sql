-- Consentement obligatoire pour utiliser l'application : dernière version de
-- la politique de confidentialité acceptée (CONSENT_VERSION côté serveur).

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "consentVersion" TEXT,
ADD COLUMN     "consentedAt" TIMESTAMPTZ(3);

-- Les comptes existants ont accepté les conditions à l'inscription : ils sont
-- considérés comme ayant accepté la version courante.
UPDATE "users" SET "consentedAt" = "createdAt", "consentVersion" = '2026-12-08';

-- Contraintes ajoutées à la main (Prisma ne sait pas les décrire).

ALTER TABLE "users" ADD CONSTRAINT "users_consent_check"
    CHECK (("consentedAt" IS NULL) = ("consentVersion" IS NULL));
