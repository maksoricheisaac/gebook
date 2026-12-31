import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import type { AuthFormState } from "@/src/lib/actions/auth-actions";

/**
 * Les deux actions sont des actions serveur : elles ne peuvent pas s'exécuter
 * sous jsdom. Elles sont remplacées par des fonctions qui renvoient un état,
 * exactement comme `useActionState` les consomme en production — ce que le test
 * observe, c'est le câblage du formulaire, pas la vérification du code, qui est
 * couverte par `two-factor.e2e-spec.ts`.
 */
vi.mock("@/src/lib/actions/auth-actions", () => ({
  verifyTotpAction: vi.fn(),
  verifyRecoveryCodeAction: vi.fn(),
}));

const { verifyRecoveryCodeAction, verifyTotpAction } =
  await import("@/src/lib/actions/auth-actions");
const { TotpLoginForm } = await import("@/src/components/auth/totp-login-form");

const OK: AuthFormState = {};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(verifyTotpAction).mockResolvedValue(OK);
  vi.mocked(verifyRecoveryCodeAction).mockResolvedValue(OK);
});

/** Le `FormData` reçu par la dernière invocation d'une action simulée. */
function submittedData(action: typeof verifyTotpAction): FormData {
  const call = vi.mocked(action).mock.calls.at(-1);
  return call?.[1] as FormData;
}

describe("<TotpLoginForm />", () => {
  it("envoie le code à six chiffres à l'action de vérification", async () => {
    const actor = userEvent.setup();
    render(<TotpLoginForm />);

    await actor.type(screen.getByLabelText(/Code de vérification/), "123456");
    await actor.click(screen.getByRole("button", { name: /Valider le code/ }));

    await waitFor(() => expect(verifyTotpAction).toHaveBeenCalledTimes(1));
    expect(submittedData(verifyTotpAction).get("code")).toBe("123456");
    expect(verifyRecoveryCodeAction).not.toHaveBeenCalled();
  });

  it("transmet la destination de retour, pour ne pas perdre la page demandée", async () => {
    const actor = userEvent.setup();
    render(<TotpLoginForm redirectTo="/admin/works" />);

    await actor.type(screen.getByLabelText(/Code de vérification/), "123456");
    await actor.click(screen.getByRole("button", { name: /Valider le code/ }));

    await waitFor(() => expect(verifyTotpAction).toHaveBeenCalled());
    expect(submittedData(verifyTotpAction).get("redirect")).toBe("/admin/works");
  });

  it("affiche le refus renvoyé par le serveur", async () => {
    const actor = userEvent.setup();
    vi.mocked(verifyTotpAction).mockResolvedValue({ error: "Code invalide." });
    render(<TotpLoginForm />);

    await actor.type(screen.getByLabelText(/Code de vérification/), "000000");
    await actor.click(screen.getByRole("button", { name: /Valider le code/ }));

    expect(await screen.findByText("Code invalide.")).toBeVisible();
  });

  /**
   * Quelqu'un qui découvre à cette étape qu'il n'a plus son téléphone doit
   * pouvoir basculer sans repartir d'une nouvelle saisie de mot de passe : la
   * bascule ne navigue pas, et l'étape intermédiaire reste la même.
   */
  it("bascule vers le code de récupération sans traîner l'erreur précédente", async () => {
    const actor = userEvent.setup();
    vi.mocked(verifyTotpAction).mockResolvedValue({ error: "Code invalide." });
    render(<TotpLoginForm />);

    await actor.type(screen.getByLabelText(/Code de vérification/), "000000");
    await actor.click(screen.getByRole("button", { name: /Valider le code/ }));
    await screen.findByText("Code invalide.");

    await actor.click(
      screen.getByRole("button", { name: /Je n’ai plus accès à mon application/ }),
    );

    expect(screen.getByLabelText(/Code de récupération/)).toBeVisible();
    // Un état partagé entre les deux modes laisserait ce message affiché alors
    // qu'il ne concerne plus le champ visible.
    expect(screen.queryByText("Code invalide.")).toBeNull();
  });

  it("envoie le code de récupération à sa propre action", async () => {
    const actor = userEvent.setup();
    render(<TotpLoginForm redirectTo="/my-account" />);

    await actor.click(
      screen.getByRole("button", { name: /Je n’ai plus accès à mon application/ }),
    );
    await actor.type(screen.getByLabelText(/Code de récupération/), "ABCDE-FGHJK");
    await actor.click(screen.getByRole("button", { name: /Utiliser ce code/ }));

    await waitFor(() => expect(verifyRecoveryCodeAction).toHaveBeenCalledTimes(1));
    const data = submittedData(verifyRecoveryCodeAction);
    expect(data.get("code")).toBe("ABCDE-FGHJK");
    expect(data.get("redirect")).toBe("/my-account");
    expect(verifyTotpAction).not.toHaveBeenCalled();
  });

  it("revient au code d'application et laisse l'erreur de récupération derrière", async () => {
    const actor = userEvent.setup();
    vi.mocked(verifyRecoveryCodeAction).mockResolvedValue({
      fieldErrors: { code: ["Ce code a déjà été utilisé."] },
    });
    render(<TotpLoginForm />);

    await actor.click(
      screen.getByRole("button", { name: /Je n’ai plus accès à mon application/ }),
    );
    await actor.type(screen.getByLabelText(/Code de récupération/), "ABCDE-FGHJK");
    await actor.click(screen.getByRole("button", { name: /Utiliser ce code/ }));
    await screen.findByText("Ce code a déjà été utilisé.");

    await actor.click(
      screen.getByRole("button", { name: /J’ai retrouvé mon application/ }),
    );

    expect(screen.getByLabelText(/Code de vérification/)).toBeVisible();
    expect(screen.queryByText("Ce code a déjà été utilisé.")).toBeNull();
  });
});
