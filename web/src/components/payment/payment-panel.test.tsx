import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Payment, PaymentChannel } from "@gebook/shared/domain/payment-shared";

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

function renderPanel(props: Partial<Parameters<typeof PaymentPanel>[0]> = {}) {
  return render(
    <PaymentPanel
      orderNumber="CMD-0001"
      orderStatus="pending"
      totalAmount="12000"
      paidAt={null}
      payments={[]}
      channels={CHANNELS}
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
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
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
    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
  });

  /**
   * Le montant figure sur le bouton lui-même. Un « Payer » seul laisse le
   * doute sur ce qui va être débité, au moment précis où ce doute coûte le
   * plus cher — c'est une décision d'interface, donc vérifiable.
   */
  it("annonce le montant sur le bouton de règlement", () => {
    renderPanel({ orderStatus: "pending", totalAmount: "12000" });

    const button = screen.getByRole("button", { name: /^Payer/ });
    expect(button).toBeVisible();
    expect(button.textContent).toMatch(/12\s?000/);
  });

  /**
   * Aucun code d'opérateur n'est écrit en dur dans le frontend : la liste
   * vient de l'API, qui la tient du prestataire. Ce test vérifie que l'écran
   * affiche ce qu'on lui donne, et rien de plus.
   */
  it("propose les opérateurs remontés par l'API, et aucun autre", () => {
    renderPanel({ orderStatus: "pending" });

    const select = screen.getByLabelText(/Opérateur Mobile Money/);
    const options = Array.from(select.querySelectorAll("option"))
      .map((option) => option.getAttribute("value"))
      .filter((value) => value !== "");

    expect(options).toEqual(["mtn_cg", "airtel_cg", "wave_sn"]);
  });

  /**
   * Le prestataire dessert plusieurs pays d'Afrique. Deux opérateurs peuvent
   * donc porter le même nom commercial dans deux pays : sans le pays, le
   * lecteur ne sait pas lequel choisir.
   */
  it("regroupe les opérateurs par pays", () => {
    renderPanel({ orderStatus: "pending" });

    const select = screen.getByLabelText(/Opérateur Mobile Money/);
    const groups = Array.from(select.querySelectorAll("optgroup")).map((group) =>
      group.getAttribute("label"),
    );

    expect(groups).toEqual(["Congo", "Sénégal"]);
  });

  /**
   * Certains réseaux exigent un code généré par le lecteur avant le paiement,
   * d'autres non. Le demander à tout le monde ferait échouer les seconds.
   */
  it("ne demande un code de confirmation que pour les réseaux qui l'exigent", async () => {
    const user = userEvent.setup();
    renderPanel({ orderStatus: "pending" });

    expect(screen.queryByLabelText(/Code de confirmation/)).toBeNull();

    await user.selectOptions(screen.getByLabelText(/Opérateur Mobile Money/), "wave_sn");

    expect(screen.getByLabelText(/Code de confirmation/)).toBeVisible();
    expect(screen.getByText(/#144#/)).toBeVisible();

    await user.selectOptions(screen.getByLabelText(/Opérateur Mobile Money/), "mtn_cg");

    expect(screen.queryByLabelText(/Code de confirmation/)).toBeNull();
  });

  /**
   * Un prestataire sans choix d'opérateur (la simulation) ne doit pas afficher
   * une liste déroulante vide.
   */
  it("n'affiche pas de sélecteur quand le prestataire n'offre aucun choix", () => {
    renderPanel({ orderStatus: "pending", channels: [] });

    expect(screen.queryByLabelText(/Opérateur Mobile Money/)).toBeNull();
    expect(screen.getByRole("button", { name: /^Payer/ })).toBeVisible();
  });

  /**
   * Le numéro débité est demandé explicitement : c'est lui qui recevra la
   * demande de confirmation, et le lecteur doit pouvoir le vérifier avant de
   * valider.
   */
  it("demande le numéro à débiter", () => {
    renderPanel({ orderStatus: "pending" });

    const phone = screen.getByLabelText(/Numéro à débiter/);
    expect(phone).toBeVisible();
    expect(phone).toHaveAttribute("name", "customerPhone");
  });

  /**
   * Le texte ne doit jamais laisser croire que cliquer suffit à régler : la
   * validation se fait sur le téléphone.
   */
  it("dit que la confirmation se fait sur le téléphone", () => {
    renderPanel({ orderStatus: "pending" });

    expect(screen.getByText(/demande de confirmation sur votre téléphone/)).toBeVisible();
  });

  /**
   * Les messages de zod doivent atterrir à côté du champ fautif, pas en bloc
   * au-dessus du formulaire : c'est tout l'intérêt de valider par champ.
   */
  it("affiche l'erreur de validation à côté du champ concerné", async () => {
    const { startPaymentAction } = await import("@/src/lib/actions/payment-actions");
    vi.mocked(startPaymentAction).mockResolvedValueOnce({
      fieldErrors: { customerPhone: "Numéro invalide pour le test." },
    });

    renderPanel({ orderStatus: "pending" });

    const form = screen.getByRole("button", { name: /^Payer/ }).closest("form");
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    const message = await screen.findByText("Numéro invalide pour le test.");
    expect(message).toBeVisible();

    // Relié au champ, et pas seulement présent quelque part dans le DOM.
    const phone = screen.getByLabelText(/Numéro à débiter/);
    expect(phone).toHaveAttribute("aria-invalid", "true");
    expect(phone.getAttribute("aria-describedby")).toContain(message.id);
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
          providerCode: "saspay",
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

    expect(screen.queryByRole("button", { name: /^Payer/ })).toBeNull();
    expect(screen.getByText(/Dernière tentative : Initialisée\./)).toBeVisible();
    expect(screen.getByText("Demande de paiement en cours")).toBeVisible();
  });
});
