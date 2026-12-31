"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useState } from "react";
import { useForm } from "react-hook-form";
import {
  Check,
  Copy,
  Download,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gebook/shared/ui/dialog";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { formatDate } from "@gebook/shared/utils/format";
import { useTwoFactor } from "./use-two-factor";
import {
  EMPTY_CHALLENGE,
  EMPTY_CONFIRM,
  confirmTwoFactorSchema,
  recoveryCodesFileContent,
  twoFactorChallengeSchema,
  type ConfirmTwoFactorValues,
  type TwoFactorChallengeValues,
  type TwoFactorEnrollment,
  type TwoFactorStatus,
} from "./two-factor.schema";

/** Quelle modale est ouverte, s'il y en a une. */
type OpenDialog = "enrollment" | "recoveryCodes" | "disable" | "regenerate" | null;

/**
 * Section « Sécurité du compte » : état de la double authentification,
 * activation, codes de récupération et désactivation.
 *
 * Partagée par l'espace d'administration (`/admin/security`) et l'espace
 * lecteur (`/my-account/settings`) : la 2FA d'un compte ne dépend pas de l'écran
 * depuis lequel on la configure, et deux copies divergeraient à la première
 * correction. Seule l'obligation liée au rôle change, et elle vient de
 * `status.required`, calculé par l'API.
 *
 * Le secret TOTP ne vit jamais ailleurs que dans l'état local de ce composant,
 * le temps de l'enrôlement, et disparaît à la fermeture de la modale : il n'est
 * ni mis en cache par TanStack Query, ni réclamable par une seconde requête
 * une fois l'enrôlement confirmé.
 */
export function TwoFactorManager({ status: initialStatus }: { status: TwoFactorStatus }) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [enrollment, setEnrollment] = useState<TwoFactorEnrollment | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const confirmForm = useForm<ConfirmTwoFactorValues>({
    resolver: zodResolver(confirmTwoFactorSchema),
    defaultValues: EMPTY_CONFIRM,
  });

  const challengeForm = useForm<TwoFactorChallengeValues>({
    resolver: zodResolver(twoFactorChallengeSchema),
    defaultValues: EMPTY_CHALLENGE,
  });

  const closeDialogs = (): void => {
    setDialog(null);
    setError(null);
    // Le secret ne survit pas à la fermeture : rouvrir la modale repart d'un
    // enrôlement neuf plutôt que de réafficher un QR Code peut-être abandonné.
    setEnrollment(null);
    setCopied(false);
    confirmForm.reset(EMPTY_CONFIRM);
    challengeForm.reset(EMPTY_CHALLENGE);
  };

  const { status, startEnrollment, confirmEnrollment, regenerateRecoveryCodes, disable } =
    useTwoFactor(initialStatus, {
      onEnrollmentStarted: (started) => {
        setError(null);
        setEnrollment(started);
        setDialog("enrollment");
      },
      onRecoveryCodes: (codes) => {
        setError(null);
        setEnrollment(null);
        setRecoveryCodes(codes);
        confirmForm.reset(EMPTY_CONFIRM);
        challengeForm.reset(EMPTY_CHALLENGE);
        setDialog("recoveryCodes");
      },
      onDisabled: () => {
        setError(null);
        challengeForm.reset(EMPTY_CHALLENGE);
        setDialog(null);
      },
      onError: setError,
    });

  const downloadRecoveryCodes = (): void => {
    if (!recoveryCodes) return;

    const blob = new Blob([recoveryCodesFileContent(recoveryCodes, new Date())], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "codes-recuperation-gebook.txt";
    link.click();
    // Sans cette libération, l'URL d'objet retient le contenu en mémoire pour
    // toute la durée de vie du document.
    URL.revokeObjectURL(url);
  };

  const copyRecoveryCodes = async (): Promise<void> => {
    if (!recoveryCodes) return;
    await navigator.clipboard.writeText(recoveryCodes.join("\n"));
    setCopied(true);
  };

  return (
    <div className="space-y-6">
      {status.required && (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/5 flex items-start gap-3 rounded-card border p-4"
        >
          <ShieldAlert aria-hidden className="text-destructive mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-secondary text-sm font-semibold">
              La double authentification est obligatoire pour votre rôle.
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              Tant qu’elle n’est pas activée, l’administration reste inaccessible.
              Activez-la ci-dessous pour retrouver l’accès.
            </p>
          </div>
        </div>
      )}

      <AdminPanel
        title="Double authentification"
        description="Un code à usage unique, en plus de votre mot de passe, à chaque connexion."
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span
              aria-hidden
              className={
                status.enabled
                  ? "bg-primary/10 grid size-12 shrink-0 place-items-center rounded-full"
                  : "bg-muted grid size-12 shrink-0 place-items-center rounded-full"
              }
            >
              {status.enabled ? (
                <ShieldCheck className="text-primary size-6" />
              ) : (
                <ShieldOff className="text-muted-foreground size-6" />
              )}
            </span>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-secondary text-sm font-semibold">
                  {status.enabled ? "Protection active" : "Protection inactive"}
                </p>
                <Badge variant={status.enabled ? "success" : "neutral"}>
                  {status.enabled ? "Activée" : "Désactivée"}
                </Badge>
              </div>

              <p className="text-muted-foreground mt-1 text-sm">
                {status.enabled && status.confirmedAt
                  ? `Activée le ${formatDate(status.confirmedAt)}. Il vous reste ${status.recoveryCodes.remaining} code${status.recoveryCodes.remaining > 1 ? "s" : ""} de récupération sur ${status.recoveryCodes.total}.`
                  : "Votre compte est protégé par votre seul mot de passe et un code envoyé par e-mail."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {status.enabled ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    setDialog("regenerate");
                  }}
                >
                  <KeyRound aria-hidden />
                  Régénérer les codes
                </Button>

                {/* Un administrateur ne peut pas désactiver : son rôle l'impose,
                    et l'API refuse de toute façon. Masquer le bouton évite de
                    proposer une action qui ne peut qu'échouer. On lit ici
                    `mandatory` et non `required` : cette dernière retombe à faux
                    dès l'activation, donc le bouton réapparaîtrait aussitôt. */}
                {!status.mandatory && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setDialog("disable");
                    }}
                  >
                    <ShieldOff aria-hidden />
                    Désactiver
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                isLoading={startEnrollment.isPending}
                onClick={() => startEnrollment.mutate()}
              >
                <ShieldCheck aria-hidden />
                Activer la double authentification
              </Button>
            )}
          </div>
        </div>

        {error && dialog === null && (
          <div className="mt-5">
            <FormError message={error} />
          </div>
        )}
      </AdminPanel>

      {/* -------------------------------------------------- Enrôlement */}
      <Dialog
        open={dialog === "enrollment"}
        onOpenChange={(open) => !open && closeDialogs()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configurer votre application</DialogTitle>
            <DialogDescription>
              Compatible avec Google Authenticator, Microsoft Authenticator, Aegis et
              2FAS.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={confirmForm.handleSubmit((values) =>
              confirmEnrollment.mutate(values.code),
            )}
          >
            <DialogBody className="space-y-5">
              <FormError message={error ?? undefined} />

              <ol className="text-muted-foreground space-y-5 text-sm">
                <li className="space-y-3">
                  <p className="text-secondary font-semibold">1. Scannez ce QR Code</p>
                  {enrollment && (
                    <div className="border-border bg-card mx-auto w-fit rounded-card border p-3">
                      <Image
                        src={enrollment.qrCodeDataUrl}
                        alt="QR Code de configuration de la double authentification"
                        width={200}
                        height={200}
                        // Image en data URI produite par l'API : il n'y a rien à
                        // optimiser, et l'optimiseur refuserait une telle source.
                        unoptimized
                      />
                    </div>
                  )}
                </li>

                <li className="space-y-2">
                  <p className="text-secondary font-semibold">
                    2. Ou saisissez cette clé à la main
                  </p>
                  <p>
                    Si votre appareil ne peut pas scanner le code, recopiez cette clé dans
                    votre application.
                  </p>
                  {enrollment && (
                    <code className="border-border bg-muted text-secondary block rounded-field border px-3 py-2 text-center text-sm font-semibold tracking-wider break-all">
                      {enrollment.manualEntryKey}
                    </code>
                  )}
                </li>

                <li className="space-y-1">
                  <p className="text-secondary font-semibold">
                    3. Saisissez le code affiché
                  </p>
                  <p>
                    La protection ne sera activée qu’une fois ce premier code vérifié.
                  </p>
                </li>
              </ol>

              <Field
                id="two-factor-confirm-code"
                label="Code de vérification"
                required
                error={confirmForm.formState.errors.code?.message}
              >
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  placeholder="123 456"
                  className="text-center text-lg tracking-[0.3em] tabular-nums"
                  {...confirmForm.register("code")}
                />
              </Field>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialogs}>
                Annuler
              </Button>
              <Button type="submit" isLoading={confirmEnrollment.isPending}>
                <Smartphone aria-hidden />
                Activer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------ Codes de récupération */}
      <Dialog
        open={dialog === "recoveryCodes"}
        onOpenChange={(open) => {
          if (!open) {
            setRecoveryCodes(null);
            closeDialogs();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vos codes de récupération</DialogTitle>
            <DialogDescription>
              Conservez-les maintenant : ils ne seront plus jamais affichés.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-5">
            <div
              role="alert"
              className="border-accent-strong/40 bg-accent/10 flex items-start gap-3 rounded-card border p-3"
            >
              <ShieldAlert
                aria-hidden
                className="text-accent-strong mt-0.5 size-5 shrink-0"
              />
              <p className="text-secondary text-sm">
                Chaque code ne fonctionne qu’une seule fois. Rangez-les ailleurs que dans
                votre téléphone — ils servent précisément lorsque vous n’y avez plus
                accès.
              </p>
            </div>

            <ul className="border-border bg-muted grid grid-cols-2 gap-x-6 gap-y-2 rounded-card border p-4 font-mono text-sm">
              {recoveryCodes?.map((code) => (
                <li key={code} className="text-secondary tracking-wider">
                  {code}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={downloadRecoveryCodes}>
                <Download aria-hidden />
                Télécharger
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void copyRecoveryCodes()}
              >
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? "Copiés" : "Copier"}
              </Button>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                setRecoveryCodes(null);
                closeDialogs();
              }}
            >
              J’ai conservé mes codes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------- Désactivation / régénération (même preuve) */}
      <Dialog
        open={dialog === "disable" || dialog === "regenerate"}
        onOpenChange={(open) => !open && closeDialogs()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "disable"
                ? "Désactiver la double authentification"
                : "Régénérer les codes de récupération"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "disable"
                ? "Votre compte reviendra à un mot de passe et un code envoyé par e-mail. Vos autres sessions seront déconnectées."
                : "Les dix codes actuels seront invalidés et remplacés. Les anciens cesseront immédiatement de fonctionner."}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={challengeForm.handleSubmit((values) => {
              if (dialog === "disable") {
                disable.mutate(values);
              } else {
                regenerateRecoveryCodes.mutate(values);
              }
            })}
          >
            <DialogBody className="space-y-5">
              <FormError message={error ?? undefined} />

              <Field
                id="two-factor-password"
                label="Mot de passe actuel"
                required
                error={challengeForm.formState.errors.password?.message}
              >
                <Input
                  type="password"
                  autoComplete="current-password"
                  {...challengeForm.register("password")}
                />
              </Field>

              <Field
                id="two-factor-challenge-code"
                label="Code de vérification"
                hint="Le code à 6 chiffres de votre application, ou l’un de vos codes de récupération."
                required
                error={challengeForm.formState.errors.code?.message}
              >
                <Input
                  type="text"
                  autoComplete="one-time-code"
                  spellCheck={false}
                  {...challengeForm.register("code")}
                />
              </Field>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialogs}>
                Annuler
              </Button>
              <Button
                type="submit"
                variant={dialog === "disable" ? "destructive" : "default"}
                isLoading={disable.isPending || regenerateRecoveryCodes.isPending}
              >
                {dialog === "disable" ? "Désactiver" : "Régénérer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
