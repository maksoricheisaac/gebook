import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Payment } from "@/src/lib/shared/payment-shared";

/**
 * Les Server Actions ne peuvent pas s'exécuter dans jsdom : il n'y a pas de
 * serveur Next.js pour les recevoir. Elles sont donc remplacées par des
 * fonctions qui renvoient l'état initial. Ce que ce fichier vérifie ne dépend
 * pas d'elles — c'est ce que l'écran annonce, et ce qu'il refuse d'annoncer.
 */
vi.mock("@/src/lib/actions/payment-actions", () => ({
  startPaymentAction: vi.fn(() => Promise.resolve({})),
  simulatePaymentAction: vi.fn(() => Promise.resolve({})),
}));

vi.mock("@/src/lib/actions/order-actions", () => ({
  cancelOrderAction: vi.fn(() => Promise.resolve({})),
}));

const { PaymentPanel } = await import("@/src/components/payment/payment-panel");

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    providerCode: "fake",
    status: "pending",
    expectedAmount: "12000",
    paidAmount: null,
    currency: "XAF",
    checkoutUrl: null,
    paidAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function renderPanel(props: Partial<Parameters<typeof PaymentPanel>[0]> = {}) {
  return render(
    <PaymentPanel
      orderNumber="CMD-0001"
      orderStatus="pending"
      totalAmount="12000"
      paidAt={null}
      payments={[]}
      {...props}
    />,
  );
}

describe("<PaymentPanel />", () => {
  /**
   * La règle que ce composant existe pour tenir, écrite en tête de son
   * fichier : « Le composant n'annonce JAMAIS un paiement qui n'a pas eu
   * lieu. » Un seul statut autorise « Paiement confirmé », et c'est celui que
   * l'API a confirmé — pas une tentative en cours, pas un échec.
   */
  it("n'annonce un paiement confirmé que lorsque la commande est payée", () => {
    const { unmount } = renderPanel({
      orderStatus: "paid",
      paidAt: "2026-12-02T08:30:00.000Z",
    });

    expect(screen.getByText("Paiement confirmé")).toBeVisible();
    // Rien à régler : le bouton de paiement ne doit même pas exister.
    expect(
      screen.queryByRole("button", { name: /Ouvrir une tentative de paiement/ }),
    ).toBeNull();
    unmount();

    for (const status of ["pending", "awaiting_payment", "failed"]) {
      const view = renderPanel({ orderStatus: status });
      expect(screen.queryByText("Paiement confirmé")).toBeNull();
      view.unmount();
    }
  });

  it("refuse le règlement d'une commande qui ne l'attend plus", () => {
    renderPanel({ orderStatus: "cancelled" });

    expect(screen.getByText(/Cette commande n’attend plus de paiement/)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Ouvrir une tentative de paiement/ }),
    ).toBeNull();
  });

  /**
   * L'avertissement doit précéder le bouton, et non le suivre : « le visiteur
   * doit savoir ce qui va se passer avant de cliquer, pas le découvrir
   * ensuite ». Un ordre dans le DOM est une décision d'interface, donc
   * vérifiable — une reprise de maquette peut le casser sans rien changer au
   * texte.
   */
  it("avertit que le paiement n'est pas ouvert AVANT le bouton, pas après", () => {
    renderPanel({ orderStatus: "pending" });

    const warning = screen.getByText("Le paiement en ligne n’est pas encore ouvert");
    const button = screen.getByRole("button", {
      name: /Ouvrir une tentative de paiement/,
    });

    expect(
      warning.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("n'offre les boutons de simulation que pour le prestataire de simulation", () => {
    const { unmount } = renderPanel({
      payments: [payment({ providerCode: "fake", status: "pending" })],
    });

    expect(
      screen.getByRole("button", { name: "Simuler un règlement réussi" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Simuler un échec" })).toBeVisible();
    unmount();

    renderPanel({
      payments: [
        payment({
          providerCode: "feexpay",
          status: "pending",
          checkoutUrl: "https://paiement.example.test/abc",
        }),
      ],
    });

    // Un vrai prestataire : aucun bouton de simulation, et le lien de reprise
    // à la place.
    expect(
      screen.queryByRole("button", { name: "Simuler un règlement réussi" }),
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: /Reprendre le paiement chez le prestataire/ }),
    ).toHaveAttribute("href", "https://paiement.example.test/abc");
  });

  it("ne propose pas d'ouvrir une seconde tentative quand une tentative est en cours", () => {
    renderPanel({ payments: [payment({ status: "initialized" })] });

    expect(
      screen.queryByRole("button", { name: /Ouvrir une tentative de paiement/ }),
    ).toBeNull();
    expect(screen.getByText(/Dernière tentative : Initialisée\./)).toBeVisible();
  });
});
