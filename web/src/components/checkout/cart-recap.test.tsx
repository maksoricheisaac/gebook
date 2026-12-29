import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CartLine } from "@gebook/shared/domain/cart-shared";
import { formatPrice } from "@gebook/shared/utils/format";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const checkoutCartAction = vi.fn();
const fetchWorkFormatsAction = vi.fn();
vi.mock("@/src/lib/actions/catalog-actions", () => ({
  fetchWorkFormatsAction: (...args: unknown[]) => fetchWorkFormatsAction(...args),
}));
vi.mock("@/src/lib/actions/order-actions", () => ({
  checkoutCartAction: (...args: unknown[]) => checkoutCartAction(...args),
}));

/**
 * Le panier est remplacé par un double pilotable plutôt que par le vrai
 * `CartProvider`.
 *
 * Ce n'est pas pour éviter `localStorage` — jsdom le fournit — mais parce que
 * l'état qui compte le plus ici est **`isHydrated: false`**, et qu'il est
 * inobservable à travers le vrai fournisseur : Testing Library vide la file
 * des effets avant de rendre la main, donc la lecture du stockage a déjà eu
 * lieu. Le seul moyen de vérifier ce que l'écran affiche *pendant* la lecture
 * est de maintenir cet état. La logique du panier elle-même est couverte
 * ailleurs (`cart-shared.test.ts`).
 */
const cart = {
  lines: [] as CartLine[],
  itemCount: 0,
  isHydrated: true,
  addItem: vi.fn(),
  removeItem: vi.fn(),
  replaceFormat: vi.fn(),
  setQuantity: vi.fn(),
  clear: vi.fn(),
};

vi.mock("@/src/components/providers/cart-provider", () => ({
  useCart: () => cart,
}));

const { CartRecap } = await import("@/src/components/checkout/cart-recap");

/**
 * Montant tel que Testing Library le verra.
 *
 * `formatPrice` s'appuie sur `Intl`, qui sépare les milliers par une espace
 * fine insécable (U+202F). Testing Library normalise les espaces du DOM mais
 * pas la chaîne recherchée : sans cette conversion, la comparaison échoue entre
 * deux textes visuellement identiques.
 */
function priceText(amount: number): string {
  return formatPrice(amount).replace(/\s/gu, " ");
}

function line(overrides: Partial<CartLine> = {}): CartLine {
  return {
    workFormatId: "fmt-1",
    quantity: 2,
    workSlug: "le-cercle-des-pluies",
    workTitle: "Le cercle des pluies",
    authorName: "A. Mbemba",
    coverPath: null,
    formatType: "ebook",
    formatLabel: "EPUB",
    deliveryType: "digital_download",
    price: "5000",
    tenantSlug: "editions-alpha",
    tenantName: "Éditions Alpha",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Par défaut, l'ouvrage n'a qu'un format : aucune liste d'alternatives.
  fetchWorkFormatsAction.mockResolvedValue({ formats: [] });
  cart.lines = [];
  cart.itemCount = 0;
  cart.isHydrated = true;
});

describe("<CartRecap />", () => {
  /**
   * Le défaut que cette branche corrige a été constaté en navigateur : à
   * chaque rechargement, un panier réellement plein affichait un instant
   * « Votre panier est vide. » — `lines` vaut `[]` jusqu'à ce que la lecture
   * de `localStorage` s'exécute. Annoncer un panier vide à quelqu'un dont le
   * panier est plein est le genre de défaut qui fait abandonner un achat.
   */
  it("n'annonce jamais un panier vide avant d'avoir lu le stockage", () => {
    cart.isHydrated = false;
    cart.lines = [];

    render(<CartRecap isAuthenticated />);

    expect(screen.queryByText("Votre panier est vide.")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Continuer$/ })).toBeNull();
  });

  it("annonce le panier vide une fois le stockage lu, et renvoie au catalogue", () => {
    cart.isHydrated = true;
    cart.lines = [];

    render(<CartRecap isAuthenticated />);

    expect(screen.getByText("Votre panier est vide.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Parcourir le catalogue" })).toHaveAttribute(
      "href",
      "/livres",
    );
  });

  it("affiche le sous-total de chaque ligne et le total du panier", () => {
    cart.lines = [
      line({ workFormatId: "fmt-1", price: "5000", quantity: 2 }),
      line({ workFormatId: "fmt-2", price: "3000", quantity: 1, workTitle: "Sables" }),
    ];
    cart.itemCount = 3;

    render(<CartRecap isAuthenticated />);

    // 2 × 5 000 = 10 000 ; 1 × 3 000 = 3 000 ; total 13 000. Les montants
    // attendus sont produits par `formatPrice`, déjà testé à part
    // (`format.test.ts`) : le séparateur de milliers français d'`Intl` est une
    // connaissance qui n'a pas à être redupliquée ici, et le codage en dur
    // d'une espace insécable rendrait ce test faux à la prochaine mise à jour
    // d'ICU.
    expect(screen.getByText(priceText(10000))).toBeVisible();
    expect(screen.getByText(priceText(3000))).toBeVisible();
    // Le total paraît deux fois, comme dans le document validé : « Sous-total »
    // puis « Total à payer ». Aucun frais n'est intercalé — il n'en existe pas
    // encore à cette étape, aucune commande n'ayant été créée.
    expect(screen.getAllByText(priceText(13000))).toHaveLength(2);
    expect(screen.getByText("3 articles de 1 éditeur.")).toBeVisible();
  });

  it("accorde le décompte aux éditeurs du panier", () => {
    cart.lines = [
      line({ workFormatId: "fmt-1", quantity: 1 }),
      line({
        workFormatId: "fmt-2",
        quantity: 1,
        workTitle: "Sables",
        tenantSlug: "kongo-books",
        tenantName: "Kongo Books",
      }),
    ];
    cart.itemCount = 2;

    render(<CartRecap isAuthenticated />);

    expect(screen.getByText("2 articles de 2 éditeurs.")).toBeVisible();
  });

  /**
   * Le document validé décrit un récapitulatif à un article : la colonne
   * « Votre commande » y nomme l'ouvrage plutôt que d'en compter.
   */
  it("nomme l'ouvrage au lieu de le compter quand il est seul", async () => {
    cart.lines = [line({ quantity: 1 })];
    cart.itemCount = 1;

    render(<CartRecap isAuthenticated />);

    await waitFor(() =>
      expect(fetchWorkFormatsAction).toHaveBeenCalledWith("le-cercle-des-pluies"),
    );
    expect(screen.queryByText(/article de/)).toBeNull();
    expect(screen.getByRole("link", { name: "Revenir au livre" })).toHaveAttribute(
      "href",
      "/livres/le-cercle-des-pluies",
    );
  });

  /**
   * « Vous pouvez encore changer de format » ne s'affiche que lorsqu'il y a
   * réellement un autre format : annoncer une alternative inexistante sur un
   * ouvrage publié en un seul format serait un bouton décoratif déguisé en
   * phrase.
   */
  it("n'annonce aucun changement de format quand l'ouvrage n'en a qu'un", async () => {
    cart.lines = [line({ quantity: 1 })];
    cart.itemCount = 1;
    fetchWorkFormatsAction.mockResolvedValue({
      formats: [
        {
          id: "fmt-1",
          formatType: "pdf",
          label: "EPUB",
          price: "5000",
          currency: "XAF",
          deliveryType: "digital_download",
          isAvailable: true,
          hasSample: false,
        },
      ],
    });

    render(<CartRecap isAuthenticated />);

    await waitFor(() => expect(fetchWorkFormatsAction).toHaveBeenCalled());
    expect(screen.queryByText("Vous pouvez encore changer de format.")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Format" })).toBeNull();
  });

  it("change le format de la ligne sans la retirer du panier", async () => {
    const user = userEvent.setup();
    cart.lines = [line({ workFormatId: "fmt-1", quantity: 1, price: "5000" })];
    cart.itemCount = 1;
    fetchWorkFormatsAction.mockResolvedValue({
      formats: [
        {
          id: "fmt-1",
          formatType: "pdf",
          label: "EPUB",
          price: "5000",
          currency: "XAF",
          deliveryType: "digital_download",
          isAvailable: true,
          hasSample: false,
        },
        {
          id: "fmt-2",
          formatType: "paper",
          label: "Broché",
          price: "11000",
          currency: "XAF",
          deliveryType: "physical_delivery",
          isAvailable: true,
          hasSample: false,
        },
      ],
    });

    render(<CartRecap isAuthenticated />);

    const paper = await screen.findByRole("radio", { name: /Broché/ });
    await user.click(paper);

    expect(cart.replaceFormat).toHaveBeenCalledWith(
      "fmt-1",
      expect.objectContaining({
        workFormatId: "fmt-2",
        formatType: "paper",
        formatLabel: "Broché",
        deliveryType: "physical_delivery",
        price: "11000",
      }),
    );
    // La ligne n'est jamais retirée puis rajoutée : elle garderait sa place
    // et sa quantité, mais passerait en fin de panier.
    expect(cart.removeItem).not.toHaveBeenCalled();
  });

  it("ajuste la quantité d'une ligne de un, dans les deux sens", async () => {
    const user = userEvent.setup();
    cart.lines = [line({ workFormatId: "fmt-1", quantity: 2 })];
    cart.itemCount = 2;

    render(<CartRecap isAuthenticated />);

    await user.click(screen.getByRole("button", { name: "Augmenter la quantité" }));
    expect(cart.setQuantity).toHaveBeenCalledWith("fmt-1", 3);

    await user.click(screen.getByRole("button", { name: "Diminuer la quantité" }));
    expect(cart.setQuantity).toHaveBeenCalledWith("fmt-1", 1);
  });

  it("envoie un visiteur anonyme se connecter sans tenter de commander", async () => {
    const user = userEvent.setup();
    cart.lines = [line()];
    cart.itemCount = 2;

    render(<CartRecap isAuthenticated={false} />);

    await user.click(screen.getByRole("button", { name: "Se connecter pour continuer" }));

    expect(push).toHaveBeenCalledWith("/connexion?retour=%2Fpanier");
    // Aucune commande n'est tentée : l'API la refuserait, et l'échec
    // s'afficherait comme une erreur alors que rien n'est anormal.
    expect(checkoutCartAction).not.toHaveBeenCalled();
  });

  /**
   * La règle énoncée en tête du composant : « vider le panier seulement après
   * un succès confirmé ». Un panier vidé sur un échec ferait perdre au lecteur
   * une sélection qu'il devrait refaire entièrement.
   */
  it("ne vide pas le panier quand la commande échoue", async () => {
    const user = userEvent.setup();
    cart.lines = [line()];
    cart.itemCount = 2;
    checkoutCartAction.mockResolvedValue({ error: "Stock insuffisant." });

    render(<CartRecap isAuthenticated />);
    await user.click(screen.getByRole("button", { name: "Continuer" }));

    expect(await screen.findByText("Stock insuffisant.")).toBeVisible();
    expect(cart.clear).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("vide le panier et mène au paiement quand la commande aboutit", async () => {
    const user = userEvent.setup();
    cart.lines = [line()];
    cart.itemCount = 2;
    checkoutCartAction.mockResolvedValue({ orderNumber: "CMD-0007" });

    render(<CartRecap isAuthenticated />);
    await user.click(screen.getByRole("button", { name: "Continuer" }));

    await waitFor(() => expect(cart.clear).toHaveBeenCalledTimes(1));
    expect(push).toHaveBeenCalledWith("/paiement/CMD-0007");
  });

  /**
   * Défaut constaté en navigateur : après être passé de l'EPUB au broché, le
   * récapitulatif continuait d'annoncer « Accessible dans votre bibliothèque ».
   * Un exemplaire imprimé n'y entre jamais — le webhook n'inscrit dans
   * `reader_library` que les formats `digital_download`.
   */
  it("ne promet la bibliothèque que pour ce qui s'y range vraiment", () => {
    cart.lines = [line({ deliveryType: "physical_delivery" })];
    cart.itemCount = 1;

    const view = render(<CartRecap isAuthenticated />);

    expect(
      screen.queryByText(
        "Accessible dans votre bibliothèque après confirmation du paiement.",
      ),
    ).toBeNull();
    expect(
      screen.getByText(
        "Les exemplaires imprimés sont préparés par le vendeur, puis remis.",
      ),
    ).toBeVisible();
    view.unmount();

    cart.lines = [line({ deliveryType: "digital_download" })];
    render(<CartRecap isAuthenticated />);

    expect(
      screen.getByText(
        "Accessible dans votre bibliothèque après confirmation du paiement.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByText(
        "Les exemplaires imprimés sont préparés par le vendeur, puis remis.",
      ),
    ).toBeNull();
  });

  it("demande une adresse de livraison dès qu'une ligne en exige une", () => {
    cart.lines = [line({ deliveryType: "physical_delivery" })];
    cart.itemCount = 1;

    render(<CartRecap isAuthenticated />);

    expect(screen.getByText("Où livrer votre commande ?")).toBeVisible();
    expect(screen.getByLabelText("Adresse")).toBeVisible();
    expect(screen.getByLabelText("Ville")).toBeVisible();
  });

  /**
   * L'API n'accepte qu'une adresse par commande : c'est donc la ligne la plus
   * exigeante qui décide. Un panier mêlant un retrait sur place et une
   * livraison doit demander l'adresse, pas le simple contact — l'inverse
   * produirait une commande que l'API refuse.
   */
  it("retient l'exigence la plus forte quand le panier mélange les modes de remise", () => {
    cart.lines = [
      line({ workFormatId: "fmt-1", deliveryType: "pickup" }),
      line({ workFormatId: "fmt-2", deliveryType: "physical_delivery" }),
    ];
    cart.itemCount = 2;

    render(<CartRecap isAuthenticated />);

    expect(screen.getByText("Où livrer votre commande ?")).toBeVisible();
    expect(screen.queryByText("Qui vient retirer la commande ?")).toBeNull();
  });
});
