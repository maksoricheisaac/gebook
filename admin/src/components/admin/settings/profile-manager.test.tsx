import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentUser } from "@gebook/shared/domain/auth-shared";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("@/src/lib/api/account-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/lib/api/account-api")>();
  return { ...actual, accountFetch: vi.fn() };
});

const { accountFetch } = await import("@/src/lib/api/account-api");
const { ProfileManager } =
  await import("@/src/components/admin/settings/profile-manager");
const { renderWithQuery } = await import("@/src/test/query-wrapper");

const user: CurrentUser = {
  id: "user-1",
  email: "alice@example.test",
  firstName: "Alice",
  lastName: "Mbemba",
  roles: ["admin"],
} as CurrentUser;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(accountFetch).mockResolvedValue(undefined as never);
});

/**
 * Ce composant est le seul porteur de son schéma de validation : contrairement
 * aux autres modules d'administration, `profileSchema` et `passwordSchema` sont
 * déclarés *dans* le fichier et ne sont donc couverts par aucun test de schéma.
 * C'est ce qui l'a fait choisir ici, à la place de `work-editor` dont les
 * règles sont déjà vérifiées par `work-editor.schema.test.ts`.
 *
 * Ce que ces tests garantissent, et qu'un test de schéma ne pourrait pas : que
 * le résolveur est bien **câblé** au formulaire. Un schéma juste mais non
 * branché laisse passer n'importe quelle saisie, et aucun test d'unité ne le
 * verrait.
 */
describe("<ProfileManager />", () => {
  it("affiche l'identité et les rôles de l'utilisateur connecté", () => {
    renderWithQuery(<ProfileManager user={user} />);

    expect(screen.getByDisplayValue("Alice")).toBeVisible();
    expect(screen.getByDisplayValue("alice@example.test")).toBeVisible();
    expect(screen.getByText("Administrateur plateforme")).toBeVisible();
  });

  it("refuse un prénom trop court et n'appelle pas l'API", async () => {
    const actor = userEvent.setup();
    renderWithQuery(<ProfileManager user={user} />);

    const firstName = screen.getByLabelText(/Prénom/);
    await actor.clear(firstName);
    await actor.type(firstName, "A");
    await actor.click(
      screen.getByRole("button", { name: /Enregistrer les modifications/ }),
    );

    expect(
      await screen.findByText("Le prénom doit contenir au moins 2 caractères."),
    ).toBeVisible();
    // L'assertion qui compte : rien n'est parti vers le serveur. Un formulaire
    // qui affiche l'erreur *et* envoie la requête serait tout aussi faux.
    expect(accountFetch).not.toHaveBeenCalled();
  });

  it("refuse une adresse e-mail mal formée et n'appelle pas l'API", async () => {
    const actor = userEvent.setup();
    renderWithQuery(<ProfileManager user={user} />);

    const email = screen.getByLabelText(/Adresse e-mail/);
    await actor.clear(email);
    await actor.type(email, "alice@pas-une-adresse");
    await actor.click(
      screen.getByRole("button", { name: /Enregistrer les modifications/ }),
    );

    expect(await screen.findByText("Saisissez une adresse e-mail valide.")).toBeVisible();
    expect(accountFetch).not.toHaveBeenCalled();
  });

  it("enregistre le profil et rafraîchit la navigation serveur", async () => {
    const actor = userEvent.setup();
    vi.mocked(accountFetch).mockResolvedValue({
      ...user,
      firstName: "Alicia",
    } as never);

    renderWithQuery(<ProfileManager user={user} />);

    const firstName = screen.getByLabelText(/Prénom/);
    await actor.clear(firstName);
    await actor.type(firstName, "Alicia");
    await actor.click(
      screen.getByRole("button", { name: /Enregistrer les modifications/ }),
    );

    await waitFor(() =>
      expect(accountFetch).toHaveBeenCalledWith("/me", {
        method: "PATCH",
        body: {
          firstName: "Alicia",
          lastName: "Mbemba",
          email: "alice@example.test",
        },
      }),
    );

    // Sans ce rafraîchissement, la barre latérale et la topbar — rendues par le
    // layout serveur — continueraient d'afficher l'ancien prénom jusqu'à la
    // prochaine navigation complète.
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("n'envoie pas de nom de famille vide, pour ne pas écraser la valeur par une chaîne nulle", async () => {
    const actor = userEvent.setup();
    vi.mocked(accountFetch).mockResolvedValue({
      ...user,
      lastName: null,
    } as never);

    renderWithQuery(<ProfileManager user={user} />);

    await actor.clear(screen.getByLabelText("Nom"));
    await actor.click(
      screen.getByRole("button", { name: /Enregistrer les modifications/ }),
    );

    await waitFor(() => expect(accountFetch).toHaveBeenCalled());
    expect(vi.mocked(accountFetch).mock.calls[0]?.[1]).toMatchObject({
      body: { lastName: undefined },
    });
  });

  /**
   * La règle est portée par un `refine`, donc par le schéma dans son ensemble
   * et non par un champ : c'est exactement le genre de validation qu'un
   * résolveur mal câblé laisse passer silencieusement.
   */
  it("refuse un nouveau mot de passe dont la confirmation diffère", async () => {
    const actor = userEvent.setup();
    renderWithQuery(<ProfileManager user={user} />);

    await actor.type(screen.getByLabelText(/Mot de passe actuel/), "AncienMdp1");
    await actor.type(screen.getByLabelText(/Nouveau mot de passe/), "NouveauMdp1");
    await actor.type(
      screen.getByLabelText(/Confirmer le nouveau mot de passe/),
      "NouveauMdp2",
    );
    await actor.click(screen.getByRole("button", { name: /Changer le mot de passe/ }));

    expect(
      await screen.findByText("Les mots de passe ne correspondent pas."),
    ).toBeVisible();
    expect(accountFetch).not.toHaveBeenCalled();
  });

  it("refuse un mot de passe qui ne respecte pas la règle de composition", async () => {
    const actor = userEvent.setup();
    renderWithQuery(<ProfileManager user={user} />);

    await actor.type(screen.getByLabelText(/Mot de passe actuel/), "AncienMdp1");
    await actor.type(screen.getByLabelText(/Nouveau mot de passe/), "tropsimple");
    await actor.type(
      screen.getByLabelText(/Confirmer le nouveau mot de passe/),
      "tropsimple",
    );
    await actor.click(screen.getByRole("button", { name: /Changer le mot de passe/ }));

    expect(
      await screen.findByText(
        "Au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.",
      ),
    ).toBeVisible();
    expect(accountFetch).not.toHaveBeenCalled();
  });

  it("vide les champs de mot de passe après un changement réussi", async () => {
    const actor = userEvent.setup();
    renderWithQuery(<ProfileManager user={user} />);

    const current = screen.getByLabelText(/Mot de passe actuel/);
    await actor.type(current, "AncienMdp1");
    await actor.type(screen.getByLabelText(/Nouveau mot de passe/), "NouveauMdp1");
    await actor.type(
      screen.getByLabelText(/Confirmer le nouveau mot de passe/),
      "NouveauMdp1",
    );
    await actor.click(screen.getByRole("button", { name: /Changer le mot de passe/ }));

    await waitFor(() =>
      expect(accountFetch).toHaveBeenCalledWith("/me/password", {
        method: "POST",
        body: {
          currentPassword: "AncienMdp1",
          newPassword: "NouveauMdp1",
          newPasswordConfirmation: "NouveauMdp1",
        },
      }),
    );

    // Un mot de passe ne doit pas rester en clair dans le DOM après usage.
    await waitFor(() => expect(current).toHaveValue(""));
  });
});
