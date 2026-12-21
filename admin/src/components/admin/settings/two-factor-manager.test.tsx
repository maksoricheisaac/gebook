import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AccountFetchOptions } from "@/src/lib/api/account-api";
import type { TwoFactorStatus } from "@/src/components/admin/settings/two-factor.schema";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

/**
 * `next/image` refuse une source `data:` sans configuration de domaine, ce
 * qu'un test ne peut pas fournir. Seul le composant est remplacé : l'attribut
 * `src` reste celui que l'API a renvoyé, donc l'assertion « le QR Code affiché
 * est bien celui-là » garde son sens.
 */
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { src, alt } = props as { src: string; alt: string };
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} />;
  },
}));

/**
 * Seul `accountFetch` est simulé ; `AccountApiError` reste la vraie classe,
 * sinon l'`instanceof` de `useTwoFactor` serait faux et le message affiché ne
 * serait pas celui que l'API produit en production.
 */
vi.mock("@/src/lib/api/account-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/lib/api/account-api")>();
  return { ...actual, accountFetch: vi.fn() };
});

const { AccountApiError, accountFetch } = await import("@/src/lib/api/account-api");
const { TwoFactorManager } =
  await import("@/src/components/admin/settings/two-factor-manager");
const { renderWithQuery } = await import("@/src/test/query-wrapper");

const INACTIVE: TwoFactorStatus = {
  enabled: false,
  confirmedAt: null,
  mandatory: false,
  required: false,
  recoveryCodes: { total: 0, remaining: 0 },
};

const ACTIVE: TwoFactorStatus = {
  enabled: true,
  confirmedAt: "2026-12-01T10:00:00.000Z",
  mandatory: false,
  required: false,
  recoveryCodes: { total: 10, remaining: 9 },
};

const ENROLLMENT = {
  qrCodeDataUrl: "data:image/png;base64,QUJD",
  manualEntryKey: "JBSWY3DPEHPK3PXP",
};

const TEN_CODES = [
  "ABCDE-FGHJK",
  "KMNPQ-RSTUV",
  "WXYZ2-34567",
  "89ABC-DEFGH",
  "JKMNP-QRSTU",
  "VWXYZ-23456",
  "789AB-CDEFG",
  "HJKMN-PQRST",
  "UVWXY-Z2345",
  "6789A-BCDEF",
];

/**
 * Les réponses sont routées par méthode et chemin, jamais par ordre d'appel.
 * La requête d'état se relance d'elle-même au montage et après chaque
 * invalidation : une file de `mockResolvedValueOnce` servirait un enrôlement à
 * la place d'un état dès que ce nombre de rafraîchissements change.
 */
let handlers: Record<string, () => Promise<unknown>> = {};
let served: TwoFactorStatus = INACTIVE;

function onPost(path: string, handler: () => Promise<unknown>): void {
  handlers[`POST ${path}`] = handler;
}

/** A-t-on tenté la route, quelle qu'en soit l'issue ? */
function posted(path: string): boolean {
  return vi
    .mocked(accountFetch)
    .mock.calls.some(
      ([called, options]) => called === path && options?.method === "POST",
    );
}

beforeEach(() => {
  vi.clearAllMocks();
  handlers = {};
  served = INACTIVE;
  vi.mocked(accountFetch).mockImplementation(
    async (path: string, options: AccountFetchOptions = {}) => {
      const method = options.method ?? "PATCH";
      if (path === "/me/2fa" && method === "GET") {
        return served as never;
      }
      const handler = handlers[`${method} ${path}`];
      if (!handler) {
        throw new Error(`Appel non prévu par le test : ${method} ${path}`);
      }
      return (await handler()) as never;
    },
  );
});

/**
 * Ce que ces tests couvrent et que les tests d'API ne peuvent pas : que le
 * parcours affiché est bien celui que le serveur impose. La règle « la 2FA
 * n'est jamais activée avant la vérification du premier code » est garantie
 * côté API par `confirmEnrollment`, mais une interface qui annoncerait
 * « Protection active » dès l'affichage du QR Code mentirait à l'utilisateur
 * sans qu'aucun test de service ne s'en aperçoive.
 */
describe("<TwoFactorManager />", () => {
  it("annonce une protection inactive et propose l'activation", () => {
    renderWithQuery(<TwoFactorManager status={INACTIVE} />);

    expect(screen.getByText("Protection inactive")).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Désactiver$/ })).toBeNull();
  });

  it("affiche l'obligation faite aux administrateurs non protégés", () => {
    served = { ...INACTIVE, mandatory: true, required: true };
    renderWithQuery(<TwoFactorManager status={served} />);

    expect(
      within(screen.getByRole("alert")).getByText(/obligatoire pour votre rôle/),
    ).toBeVisible();
  });

  /**
   * Un administrateur protégé n'a plus de bannière d'obligation — elle est
   * satisfaite — mais ne doit pas pour autant se voir proposer une
   * désactivation : l'API la refuserait. C'est toute la distinction entre
   * `required` et `mandatory`, et elle ne se voit que d'ici.
   */
  it("ne propose jamais la désactivation à un compte dont le rôle impose la 2FA", () => {
    served = { ...ACTIVE, mandatory: true, required: false };
    renderWithQuery(<TwoFactorManager status={served} />);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Désactiver$/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Régénérer les codes/ })).toBeVisible();
  });

  it("affiche le QR Code et la clé manuelle sans annoncer la protection active", async () => {
    const actor = userEvent.setup();
    onPost("/me/2fa", () => Promise.resolve(ENROLLMENT));

    renderWithQuery(<TwoFactorManager status={INACTIVE} />);
    await actor.click(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    );

    expect(await screen.findByAltText(/QR Code de configuration/)).toHaveAttribute(
      "src",
      ENROLLMENT.qrCodeDataUrl,
    );
    expect(screen.getByText(ENROLLMENT.manualEntryKey)).toBeVisible();
    // L'enrôlement n'est pas une activation : la carte doit continuer de dire
    // la vérité tant que le premier code n'a pas été vérifié.
    expect(screen.getByText("Protection inactive")).toBeVisible();
  });

  it("refuse un code à moins de six chiffres sans appeler l'API", async () => {
    const actor = userEvent.setup();
    onPost("/me/2fa", () => Promise.resolve(ENROLLMENT));

    renderWithQuery(<TwoFactorManager status={INACTIVE} />);
    await actor.click(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    );
    await screen.findByAltText(/QR Code de configuration/);

    await actor.type(screen.getByLabelText(/Code de vérification/), "123");
    await actor.click(screen.getByRole("button", { name: /^Activer$/ }));

    expect(await screen.findByText("Le code doit contenir 6 chiffres.")).toBeVisible();
    expect(posted("/me/2fa/confirm")).toBe(false);
  });

  it("remonte le refus de l'API sans activer la protection", async () => {
    const actor = userEvent.setup();
    onPost("/me/2fa", () => Promise.resolve(ENROLLMENT));
    onPost("/me/2fa/confirm", () =>
      Promise.reject(new AccountApiError("Code de vérification invalide.")),
    );

    renderWithQuery(<TwoFactorManager status={INACTIVE} />);
    await actor.click(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    );
    await screen.findByAltText(/QR Code de configuration/);

    await actor.type(screen.getByLabelText(/Code de vérification/), "000000");
    await actor.click(screen.getByRole("button", { name: /^Activer$/ }));

    expect(await screen.findByText("Code de vérification invalide.")).toBeVisible();
    expect(screen.getByText("Protection inactive")).toBeVisible();
  });

  it("confirme l'activation et remet les dix codes de récupération", async () => {
    const actor = userEvent.setup();
    onPost("/me/2fa", () => Promise.resolve(ENROLLMENT));
    onPost("/me/2fa/confirm", () => {
      served = { ...ACTIVE, recoveryCodes: { total: 10, remaining: 10 } };
      return Promise.resolve({ recoveryCodes: TEN_CODES });
    });

    renderWithQuery(<TwoFactorManager status={INACTIVE} />);
    await actor.click(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    );
    await screen.findByAltText(/QR Code de configuration/);

    await actor.type(screen.getByLabelText(/Code de vérification/), "123 456");
    await actor.click(screen.getByRole("button", { name: /^Activer$/ }));

    await waitFor(() =>
      expect(accountFetch).toHaveBeenCalledWith("/me/2fa/confirm", {
        method: "POST",
        // Les espaces de présentation sont retirés par le schéma, pas envoyés.
        body: { code: "123456" },
      }),
    );

    expect(await screen.findByText("Vos codes de récupération")).toBeVisible();
    for (const code of TEN_CODES) {
      expect(screen.getByText(code)).toBeVisible();
    }
    // Sans ce rafraîchissement, le layout serveur continuerait de rediriger un
    // administrateur vers `/admin/securite` alors que l'obligation est levée.
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("ne réaffiche ni les codes ni le secret une fois la modale fermée", async () => {
    const actor = userEvent.setup();
    onPost("/me/2fa", () => Promise.resolve(ENROLLMENT));
    onPost("/me/2fa/confirm", () => {
      served = ACTIVE;
      return Promise.resolve({ recoveryCodes: TEN_CODES });
    });

    renderWithQuery(<TwoFactorManager status={INACTIVE} />);
    await actor.click(
      screen.getByRole("button", {
        name: /Activer la double authentification/,
      }),
    );
    await screen.findByAltText(/QR Code de configuration/);
    await actor.type(screen.getByLabelText(/Code de vérification/), "123456");
    await actor.click(screen.getByRole("button", { name: /^Activer$/ }));

    await actor.click(
      await screen.findByRole("button", { name: /J’ai conservé mes codes/ }),
    );

    await waitFor(() => expect(screen.queryByText(TEN_CODES[0]!)).toBeNull());
    expect(screen.queryByText(ENROLLMENT.manualEntryKey)).toBeNull();
  });

  /**
   * Les deux champs portent l'attribut `required` (posé par `Field`), donc un
   * envoi entièrement vide est arrêté par le navigateur lui-même, avant React.
   * Ce qu'il faut vérifier ici est la couche d'après : un code trop court
   * passe la validation native et doit être refusé par le résolveur, sans
   * qu'aucune requête ne parte.
   */
  it("refuse un code trop court pour désactiver, sans rien envoyer", async () => {
    const actor = userEvent.setup();
    served = ACTIVE;
    renderWithQuery(<TwoFactorManager status={ACTIVE} />);

    await actor.click(screen.getByRole("button", { name: /^Désactiver$/ }));
    await actor.type(
      await screen.findByLabelText(/Mot de passe actuel/),
      "MonMotDePasse1",
    );
    await actor.type(screen.getByLabelText(/Code de vérification/), "123");
    await actor.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /^Désactiver$/,
      }),
    );

    expect(await screen.findByText("Saisissez un code de vérification.")).toBeVisible();
    expect(posted("/me/2fa/disable")).toBe(false);
  });

  it("désactive avec un code de récupération, que le serveur tranchera", async () => {
    const actor = userEvent.setup();
    served = ACTIVE;
    onPost("/me/2fa/disable", () => {
      served = INACTIVE;
      return Promise.resolve(undefined);
    });

    renderWithQuery(<TwoFactorManager status={ACTIVE} />);
    await actor.click(screen.getByRole("button", { name: /^Désactiver$/ }));

    await actor.type(
      await screen.findByLabelText(/Mot de passe actuel/),
      "MonMotDePasse1",
    );
    // Le champ accepte aussi bien six chiffres qu'un code de récupération :
    // une validation stricte côté navigateur refuserait l'un des deux.
    await actor.type(screen.getByLabelText(/Code de vérification/), "ABCDE-FGHJK");
    await actor.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /^Désactiver$/,
      }),
    );

    await waitFor(() =>
      expect(accountFetch).toHaveBeenCalledWith("/me/2fa/disable", {
        method: "POST",
        body: { password: "MonMotDePasse1", code: "ABCDE-FGHJK" },
      }),
    );
  });

  it("régénère les codes et affiche les nouveaux", async () => {
    const actor = userEvent.setup();
    served = ACTIVE;
    onPost("/me/2fa/recovery-codes", () => {
      served = { ...ACTIVE, recoveryCodes: { total: 10, remaining: 10 } };
      return Promise.resolve({ recoveryCodes: TEN_CODES });
    });

    renderWithQuery(<TwoFactorManager status={ACTIVE} />);
    await actor.click(screen.getByRole("button", { name: /Régénérer les codes/ }));

    await actor.type(
      await screen.findByLabelText(/Mot de passe actuel/),
      "MonMotDePasse1",
    );
    await actor.type(screen.getByLabelText(/Code de vérification/), "123456");
    await actor.click(screen.getByRole("button", { name: /^Régénérer$/ }));

    await waitFor(() =>
      expect(accountFetch).toHaveBeenCalledWith("/me/2fa/recovery-codes", {
        method: "POST",
        body: { password: "MonMotDePasse1", code: "123456" },
      }),
    );
    expect(await screen.findByText("Vos codes de récupération")).toBeVisible();
    expect(screen.getByText(TEN_CODES[9]!)).toBeVisible();
  });
});
