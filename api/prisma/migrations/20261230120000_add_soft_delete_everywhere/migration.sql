-- Suppression douce généralisée aux entités que l'application supprime pour le
-- compte d'une personne : auteurs, catégories, formats d'œuvre, règles de
-- commission et appartenances d'équipe. Les œuvres et les prestataires de
-- paiement avaient déjà leur colonne.
--
-- Les tables d'authentification (sessions, jetons, codes à usage unique) et les
-- tables en ajout seul (journal d'activité, évènements de paiement) gardent un
-- DELETE réel : un jeton « supprimé » qui existe encore serait une faille, et
-- une ligne de journal n'est jamais supprimée par qui que ce soit.

-- AlterTable
ALTER TABLE "tenant_members" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);
ALTER TABLE "authors" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);
ALTER TABLE "categories" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);
ALTER TABLE "work_formats" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);
ALTER TABLE "commission_rules" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE INDEX "idx_tenant_members_deleted_at" ON "tenant_members"("deleted_at");
CREATE INDEX "idx_authors_deleted_at" ON "authors"("deleted_at");
CREATE INDEX "idx_categories_deleted_at" ON "categories"("deleted_at");
CREATE INDEX "idx_work_formats_deleted_at" ON "work_formats"("deleted_at");
CREATE INDEX "idx_commission_rules_deleted_at" ON "commission_rules"("deleted_at");
