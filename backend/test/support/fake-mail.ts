import type { MailMessage } from '@modules/mail/mail.service';

/**
 * Remplace `MailService` dans les tests e2e : ceux-ci exercent la logique de
 * vérification d'adresse (jeton, expiration, connexion au clic), pas la
 * disponibilité d'un vrai compte Resend — même principe que
 * `fakeVirusScanner` pour `clamd`. Les e-mails « envoyés » sont conservés en
 * mémoire, ce qui permet à un test d'en extraire le jeton de vérification
 * exactement comme un utilisateur cliquerait le lien reçu.
 */
export function fakeMailService(): {
  isConfigured: () => boolean;
  send: (message: MailMessage) => Promise<void>;
  sent: MailMessage[];
} {
  const sent: MailMessage[] = [];
  return {
    isConfigured: () => true,
    send: (message: MailMessage) => {
      sent.push(message);
      return Promise.resolve();
    },
    sent,
  };
}

/** Extrait le jeton du lien `/verifier-email?token=...` d'un e-mail capturé. */
export function extractVerificationToken(html: string): string {
  const match = /verifier-email\?token=([^"&\s]+)/.exec(html);
  if (!match) {
    throw new Error("Aucun jeton de vérification trouvé dans l'e-mail.");
  }
  return decodeURIComponent(match[1]);
}

/**
 * Extrait le code de connexion (6 chiffres, éventuellement espacés
 * "123 456" — voir `LoginOtpService.send()`) d'un e-mail capturé.
 */
export function extractLoginOtp(html: string): string {
  const match = />(\d{3})\s(\d{3})</.exec(html);
  if (!match) {
    throw new Error("Aucun code de connexion trouvé dans l'e-mail.");
  }
  return `${match[1]}${match[2]}`;
}

/** Extrait le jeton du lien `/mot-de-passe/reinitialiser?token=...`. */
export function extractPasswordResetToken(html: string): string {
  const match = /reinitialiser\?token=([^"&\s]+)/.exec(html);
  if (!match) {
    throw new Error("Aucun jeton de réinitialisation trouvé dans l'e-mail.");
  }
  return decodeURIComponent(match[1]);
}
