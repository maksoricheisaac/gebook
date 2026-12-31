import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Payment, PaymentChannel } from "@gebook/shared/domain/payment-shared";

/**
 * Les Server Actions ne peuvent pas s'exécuter dans jsdom : il n'y a pas de
 * serveur Next.js pour les recevoir. Elles sont donc remplacées par des
 * fonctions qui renvoient l'état initial. Ce que ce fichier vérifie n'en dépend
 * pas — c'est ce que l'écran annonce, et surtout ce qu'il refuse d'annoncer.
 */
vi.mock("@/src/lib/actions/payment-actions", () => ({
  startPaymentAction: vi.fn(() => Promise.resolve({})),
  simulatePaymentAction: vi.fn(() => Promise.resolve({})),
  verifyPaymentAction: vi.fn(() => Promise.resolve({})),
}));

vi.mock("@/src/lib/actions/order-actions", () => ({
  cancelOrderAction: vi.fn(() => Promise.resolve({})),
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const { PaymentFlow } = await import("@/src/components/checkout/payment-flow");

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "01951b3c-0000-7000-8000-000000000001",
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

/**
 * Opérateurs tels que l'API les remonte depuis le prestataire.
 *
 * Volontairement sur deux pays : le prestataire dessert plusieurs pays
 * d'Afrique, et un même compte marchand peut encaisser dans chacun.
 */
const CHANNELS: PaymentChannel[] = [
  {
    code: "mtn_cg",
    label: "MTN Mobile Money",
    country: "CG",
    countryName: "Congo",
    currency: "XAF",
    otpRequired: false,
    otpInstructions: "",
  },
  {
    code: "airtel_cg",
    label: "Airtel Money",
    country: "CG",
    countryName: "Congo",
    currency: "XAF",
    otpRequired: false,
    otpInstructions: "",
  },
  {
    code: "wave_sn",
    label: "Wave",
    country: "SN",
    countryName: "Sénégal",
    currency: "XOF",
    otpRequired: true,
    otpInstructions: "Composez #144# puis choisissez « Paiement ».",
  },
];

function renderFlow(props: Partial<Parameters<typeof PaymentFlow>[0]> = {}) {
  return render(
    <PaymentFlow
      orderNumber="GB-2612-0482"
      orderStatus="pending"
      totalAmount="12000"
      itemsLabel="Les Eaux du Kouilou, Numérique"
      payments={[]}
      channels={CHANNELS}
      {...props}
    />,
  );
}

describe("<PaymentFlow />", () => {
  /**
   * La règle que ce composant existe pour tenir : il n'annonce jamais un
   * paiement qui n'a pas eu lieu. Seuls les statuts de commande qui
   * établissent le règlement l'autorisent — pas une tentative « successful »
   * qui n'aurait pas encore fait basculer la commande.
   */
  it("n'annonce un paiement confirmé que lorsque la commande l'établit", () => {
    const view = renderFlow({ orderStatus: "paid" });
    expect(screen.getByText("Votre paiement est confirmé")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
    view.unmount();

    for (const status of ["pending", "awaiting_payment", "failed"]) {
      const attempt = renderFlow({
        orderStatus: status,
        payments: [payment({ status: "successful" })],
      });
      expect(screen.queryByText("Votre paiement est confirmé")).toBeNull();
      attempt.unmount();
    }
  });

  it("refuse le règlement d'une commande qui ne l'attend plus", () => {
    renderFlow({ orderStatus: "cancelled" });

    expect(screen.getByText("Cette commande n’attend plus de paiement")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
  });

  /**
   * Le montant figure sur le bouton lui-même. Un « Payer » seul laisse le doute
   * sur ce qui va être débité, au moment précis où ce doute coûte le plus cher.
   */
  it("annonce le montant sur le bouton de règlement", () => {
    renderFlow({ totalAmount: "12000" });

    const button = screen.getByRole("button", { name: /^Payer/ });
    expect(button.textContent).toMatch(/12\s?000/);
  });

  /**
   * Aucun code d'opérateur n'est écrit en dur dans le frontend : la liste vient
   * du prestataire, via l'API.
   */
  it("propose les opérateurs remontés par l'API, et aucun autre", () => {
    renderFlow();

    expect(screen.getByRole("radio", { name: /MTN Mobile Money/ })).toBeVisible();
    expect(screen.getByRole("radio", { name: /Airtel Money/ })).toBeVisible();
    expect(screen.getByRole("radio", { name: /Wave/ })).toBeVisible();
    expect(screen.getAllByRole("radio")).toHaveLength(CHANNELS.length);
  });

  /**
   * Un même compte marchand peut encaisser dans plusieurs pays : le pays figure
   * donc sur chaque opérateur, sans quoi deux « MTN » homonymes seraient
   * indiscernables.
   */
  it("nomme le pays de chaque opérateur", () => {
    renderFlow();

    expect(screen.getAllByText("Congo")).toHaveLength(2);
    expect(screen.getByText("Sénégal")).toBeVisible();
  });

  it("ne demande le numéro qu'une fois l'opérateur choisi", async () => {
    const user = userEvent.setup();
    renderFlow();

    expect(screen.queryByLabelText(/^Numéro/)).toBeNull();

    await user.click(screen.getByRole("radio", { name: /MTN Mobile Money/ }));

    expect(screen.getByLabelText(/Numéro MTN Mobile Money/)).toBeVisible();
  });

  /**
   * La description sous le nom d'un moyen de paiement ne dit que ce que l'API
   * dit : rien pour un canal ordinaire, la marche à suivre du prestataire pour
   * un canal qui exige un code. Écrire « validation par code sur votre
   * téléphone » sous « Carte bancaire » serait faux.
   */
  it("ne décrit un moyen de paiement que d'après ce que l'API en dit", () => {
    renderFlow();

    const mtn = screen.getByRole("radio", { name: /MTN Mobile Money/ });
    expect(mtn.closest("label")!.textContent).toBe("MTN Mobile MoneyCongo");
    expect(
      screen.getByText("Composez #144# puis choisissez « Paiement »."),
    ).toBeVisible();
  });

  /**
   * Certains réseaux exigent un code que le lecteur génère lui-même avant de
   * payer. Le demander à tout le monde ferait échouer les autres.
   */
  it("ne demande un code de confirmation que pour les réseaux qui l'exigent", async () => {
    const user = userEvent.setup();
    renderFlow();

    await user.click(screen.getByRole("radio", { name: /MTN Mobile Money/ }));
    expect(screen.queryByLabelText(/Code de confirmation/)).toBeNull();

    await user.click(screen.getByRole("radio", { name: /Wave/ }));
    expect(screen.getByLabelText(/Code de confirmation/)).toBeVisible();
    // La marche à suivre du prestataire paraît sur la carte du réseau et sous
    // le champ qui attend le code : c'est là qu'on la relit en la saisissant.
    expect(
      screen.getAllByText("Composez #144# puis choisissez « Paiement »."),
    ).toHaveLength(2);
  });

  /**
   * Le bouton ne doit pas être cliquable tant qu'aucun opérateur n'est choisi :
   * l'API refuserait la demande, et l'échec s'afficherait comme une anomalie
   * alors que rien n'est anormal.
   */
  it("n'active le paiement qu'après le choix d'un opérateur", async () => {
    const user = userEvent.setup();
    renderFlow();

    expect(screen.getByRole("button", { name: /^Payer/ })).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: /Airtel Money/ }));

    expect(screen.getByRole("button", { name: /^Payer/ })).toBeEnabled();
  });

  /**
   * Ce test affirmait l'inverse — que l'écran annonce une indisponibilité et
   * bloque le règlement. C'était une erreur de lecture du contrat : tous les
   * prestataires n'ont pas d'opérateurs. `listChannels()` est facultative sur
   * le contrat de pilote, `providerChannel` est optionnel sur `POST /payments`,
   * et `PaymentsService.listChannels()` écrit noir sur blanc qu'une liste vide
   * doit faire disparaître le sélecteur, pas la possibilité de payer. Bloquer
   * là rendait tout règlement impossible avec le prestataire de simulation —
   * constaté en jouant le parcours contre l'API réelle.
   */
  it("laisse régler quand le prestataire ne propose aucun opérateur", () => {
    renderFlow({ channels: [] });

    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByRole("button", { name: /^Payer/ })).toBeEnabled();
    expect(screen.getByRole("heading", { name: "Réglez votre commande" })).toBeVisible();
  });

  /**
   * Annoncer un message sur le téléphone alors qu'aucun opérateur n'a été
   * choisi, c'est faire attendre une notification qui ne viendra pas — et
   * pousser à payer une seconde fois quand elle tarde.
   */
  it("n’annonce un message sur le téléphone que si un opérateur a été choisi", () => {
    renderFlow({ channels: [], payments: [payment({ status: "pending" })] });

    expect(screen.queryByText(/sur votre téléphone/)).toBeNull();
    expect(screen.getByText("Votre paiement est en cours")).toBeVisible();
  });

  /**
   * Inviter à payer pendant qu'une demande est en cours, c'est inviter à payer
   * deux fois.
   */
  it("ne propose aucune seconde tentative tant qu'une tentative est en vol", () => {
    const view = renderFlow({ payments: [payment({ status: "pending" })] });

    expect(screen.getByText("Validez sur votre téléphone")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
    view.unmount();

    renderFlow({ payments: [payment({ status: "initialized" })] });
    expect(screen.getByText("Votre demande attend l’opérateur")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
  });

  it("n'offre les boutons de simulation que pour le prestataire de simulation", () => {
    const view = renderFlow({
      payments: [payment({ providerCode: "fake", status: "pending" })],
    });

    expect(
      screen.getByRole("button", { name: "Simuler un règlement réussi" }),
    ).toBeVisible();
    view.unmount();

    renderFlow({
      payments: [
        payment({
          providerCode: "saspay",
          status: "pending",
          checkoutUrl: "https://payment.example.test/abc",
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
    ).toHaveAttribute("href", "https://payment.example.test/abc");
  });

  /**
   * Un échec ne doit pas faire réapparaître le formulaire sous le message : la
   * raison de l'échec disparaîtrait de l'écran au moment où elle compte.
   */
  it("explique l'échec avant de reproposer un moyen de paiement", async () => {
    const user = userEvent.setup();
    renderFlow({ orderStatus: "failed", payments: [payment({ status: "failed" })] });

    expect(screen.getByText("Le paiement n’a pas abouti")).toBeVisible();
    expect(screen.getByText(/Aucun montant n’a été débité/)).toBeVisible();
    expect(screen.queryByRole("radio")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Choisir un moyen de paiement" }),
    );

    expect(screen.getByText("Comment souhaitez-vous payer ?")).toBeVisible();
  });

  it("distingue une annulation d'un échec", () => {
    renderFlow({
      orderStatus: "awaiting_payment",
      payments: [payment({ status: "cancelled" })],
    });

    expect(screen.getByText("Vous avez annulé le paiement")).toBeVisible();
    expect(screen.getByText(/Rien n’a été débité/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Reprendre le paiement" })).toBeVisible();
  });

  /**
   * Le rappel de commande du document validé, tel qu'il peut être tenu :
   * la ligne « Moyen de paiement » en est absente parce que l'opérateur choisi
   * n'est conservé nulle part côté API.
   */
  it("rappelle la commande sur les écrans d'état", () => {
    renderFlow({ orderStatus: "paid" });

    expect(screen.getByText("GB-2612-0482")).toBeVisible();
    expect(screen.getByText("Les Eaux du Kouilou, Numérique")).toBeVisible();
    expect(screen.queryByText("Moyen de paiement")).toBeNull();
  });
});
