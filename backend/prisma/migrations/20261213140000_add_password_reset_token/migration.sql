-- Réinitialisation de mot de passe (« mot de passe oublié »).
--
-- Une table, aucune modification des tables existantes : un compte sans ligne
-- ici se connecte exactement comme avant.
--
-- Pas de politique RLS, délibérément et pour la même raison que
-- `email_verification_tokens`, `login_otps` et `sessions` : cette table n'est
-- pas scopée à un tenant. Elle est lue et écrite par la couche
-- d'authentification avant qu'un tenant actif ne soit connu, et le filtrage se
-- fait toujours par `user_id` explicite.
--
-- `token_hash` est le SHA-256 du jeton parti dans le lien, jamais le jeton
-- lui-même : une fuite du dump SQL ne permet pas de reprendre un compte.

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_password_reset_tokens_token_hash" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_user" ON "password_reset_tokens"("user_id");

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "fk_password_reset_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
