-- Double authentification TOTP (RFC 6238).
--
-- Trois tables, aucune modification des tables métier ni des données existantes :
-- un compte sans ligne dans `user_two_factor` continue de se connecter par code
-- e-mail (`login_otps`), qui reste en place et inchangé.
--
-- Pas de politique RLS ici, délibérément : comme `sessions`, `login_otps` et
-- `users`, ces tables ne sont pas scopées à un tenant — elles sont lues et
-- écrites par la couche d'authentification avant même qu'un tenant actif ne
-- soit connu, et le filtrage se fait toujours par `user_id` explicite.

-- CreateTable
CREATE TABLE "user_two_factor" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "secret_encrypted" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "confirmed_at" TIMESTAMPTZ(6),
    "last_accepted_counter" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_two_factor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_two_factor_user" ON "user_two_factor"("user_id");

-- AddForeignKey
ALTER TABLE "user_two_factor" ADD CONSTRAINT "fk_user_two_factor_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "two_factor_recovery_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_two_factor_recovery_codes_user" ON "two_factor_recovery_codes"("user_id");

-- AddForeignKey
ALTER TABLE "two_factor_recovery_codes" ADD CONSTRAINT "fk_two_factor_recovery_codes_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "pending_logins" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_logins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_pending_logins_token_hash" ON "pending_logins"("token_hash");

-- CreateIndex
CREATE INDEX "idx_pending_logins_user" ON "pending_logins"("user_id");

-- AddForeignKey
ALTER TABLE "pending_logins" ADD CONSTRAINT "fk_pending_logins_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
