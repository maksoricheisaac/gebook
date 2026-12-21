import { describe, expect, it } from "vitest";

import {
  ECONOMIC_FIELD_LABELS,
  buildEconomicSettingsPayload,
  simulateRevenueSplit,
  toEconomicSettingsFormValues,
  type EconomicSettings,
  type EconomicSettingsFormValues,
} from "./economic-settings.schema";

const EMPTY_FORM: EconomicSettingsFormValues = {
  payoutMinThreshold: "",
  payoutDelayDays: "",
  payoutFeePercent: "",
  payoutFrequency: "",
  payoutValidationMode: "",
  payoutCurrency: "",
  simulatorProviderFeePercent: "",
};

describe("economic-settings.schema", () => {
  describe("buildEconomicSettingsPayload", () => {
    /**
     * La règle du brief §4 : aucune valeur par défaut n'est inventée. Un champ
     * vide doit être absent du corps, pas envoyé comme chaîne vide — sinon
     * l'API le prendrait pour une décision, et l'avertissement « pas encore
     * défini » disparaîtrait de l'écran sans que personne n'ait tranché.
     */
    it("omet tout champ laissé vide, sans le remplacer par une valeur neutre", () => {
      expect(buildEconomicSettingsPayload(EMPTY_FORM)).toEqual({});
    });

    it("n'envoie que les champs renseignés", () => {
      expect(
        buildEconomicSettingsPayload({
          ...EMPTY_FORM,
          payoutMinThreshold: "10000",
          payoutFrequency: "weekly",
        }),
      ).toEqual({ payoutMinThreshold: "10000", payoutFrequency: "weekly" });
    });

    it("transmet le délai comme nombre et distingue zéro de vide", () => {
      // « 0 jour » est une décision — disponible dès la vente — et doit
      // parvenir au serveur. C'est le cas que `!== ""` protège et qu'un test
      // de vérité (`if (values.payoutDelayDays)`) aurait silencieusement perdu.
      expect(
        buildEconomicSettingsPayload({ ...EMPTY_FORM, payoutDelayDays: "0" }),
      ).toEqual({ payoutDelayDays: 0 });
      expect(
        buildEconomicSettingsPayload({ ...EMPTY_FORM, payoutDelayDays: "30" }),
      ).toEqual({ payoutDelayDays: 30 });
    });

    it("garde les montants et pourcentages en chaînes décimales", () => {
      // Aucun passage par `Number` : un taux de 2,5 % converti en flottant
      // puis réécrit pourrait arriver en base comme 2.4999999999999996.
      const payload = buildEconomicSettingsPayload({
        ...EMPTY_FORM,
        payoutFeePercent: "2.5",
        payoutMinThreshold: "10000.75",
      });
      expect(payload.payoutFeePercent).toBe("2.5");
      expect(payload.payoutMinThreshold).toBe("10000.75");
    });
  });

  describe("toEconomicSettingsFormValues", () => {
    it("rend tous les champs vides quand rien n'est chargé", () => {
      expect(toEconomicSettingsFormValues(undefined)).toEqual(EMPTY_FORM);
    });

    it("convertit un délai de zéro en « 0 » et non en chaîne vide", () => {
      const settings = {
        payoutDelayDays: 0,
        payoutMinThreshold: null,
        payoutFeePercent: null,
        payoutFrequency: null,
        payoutValidationMode: null,
        payoutCurrency: null,
        simulatorProviderFeePercent: null,
        undefinedKeys: [],
      } satisfies EconomicSettings;

      // Le piège exact : `settings.payoutDelayDays ?? ""` fonctionnerait, mais
      // `settings.payoutDelayDays || ""` transformerait un 0 décidé en champ
      // vide, et le réglage repasserait pour « pas encore défini ».
      expect(toEconomicSettingsFormValues(settings).payoutDelayDays).toBe("0");
    });
  });

  describe("simulateRevenueSplit", () => {
    /**
     * L'ordre des prélèvements est la règle, et il n'est pas commutatif. Sur
     * 10 000 FCFA avec 3 % de frais et 15 % de commission : les frais font
     * 300, la commission s'applique aux 9 700 restants et fait 1 455, l'auteur
     * reçoit 8 245. Appliquer les deux taux au prix brut donnerait 1 500 de
     * commission et 8 200 à l'auteur — 45 FCFA d'écart par vente, dans le
     * mauvais sens pour l'auteur.
     */
    it("applique la commission au net après frais de paiement, pas au prix brut", () => {
      const split = simulateRevenueSplit({
        price: "10000",
        feePercent: "3",
        commissionPercent: "15",
      });

      expect(split.fee).toBeCloseTo(300, 6);
      expect(split.commission).toBeCloseTo(1455, 6);
      expect(split.authorRevenue).toBeCloseTo(8245, 6);
      expect(split.commission).not.toBeCloseTo(1500, 6);
    });

    it("conserve l'identité prix = frais + commission + revenu auteur", () => {
      const split = simulateRevenueSplit({
        price: "7500",
        feePercent: "2.75",
        commissionPercent: "22",
      });

      expect(split.fee + split.commission + split.authorRevenue).toBeCloseTo(
        split.price,
        6,
      );
    });

    it("rend zéro plutôt que NaN sur une saisie vide ou non numérique", () => {
      // Le simulateur est recalculé à chaque frappe : il traverse forcément
      // des états comme « 2. » ou « » et ne doit jamais afficher « NaN FCFA ».
      for (const price of ["", "abc", "2."]) {
        const split = simulateRevenueSplit({
          price,
          feePercent: "",
          commissionPercent: "",
        });
        expect(Number.isNaN(split.authorRevenue)).toBe(false);
      }

      expect(
        simulateRevenueSplit({
          price: "",
          feePercent: "3",
          commissionPercent: "15",
        }),
      ).toEqual({ price: 0, fee: 0, commission: 0, authorRevenue: 0 });
    });

    it("ne descend jamais sous zéro, même avec des taux absurdes", () => {
      const split = simulateRevenueSplit({
        price: "1000",
        feePercent: "150",
        commissionPercent: "80",
      });

      expect(split.authorRevenue).toBe(0);
    });
  });

  it("donne un libellé français à chaque clé de réglage", () => {
    // Sans libellé, l'avertissement de tête afficherait la clé technique
    // « economic.payout_min_threshold » à un fondateur.
    for (const label of Object.values(ECONOMIC_FIELD_LABELS)) {
      expect(label).toBeTruthy();
      expect(label).not.toMatch(/^economic\./);
    }
  });
});
