import type { Metadata } from "next";

import {
  LegalLink,
  LegalPage,
  ToProvide,
  type LegalSection,
} from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Conditions générales de vente",
  description:
    "Conditions applicables à l’achat d’ouvrages numériques et imprimés sur GeBook.",
  alternates: { canonical: "/terms-of-sale" },
};

/**
 * Brouillon : les marqueurs « à fournir » doivent être remplis avant mise en
 * ligne, et le texte relu par un juriste. Décrit le fonctionnement réel du
 * panier, du règlement et de la bibliothèque tel qu’implémenté (pas une
 * description générique) : ne pas modifier sans vérifier que le code
 * correspond encore.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "role-de-gebook",
    title: "Rôle de GeBook",
    content: (
      <p>
        GeBook est une place de marché : chaque œuvre vendue appartient à un espace
        éditorial (maison d’édition, collectif ou auteur indépendant) qui reste seul
        vendeur au sens juridique. Une même commande peut inclure des œuvres de plusieurs
        espaces différents ; chacun n’est responsable que de ses propres articles.
      </p>
    ),
  },
  {
    id: "formats-et-livraison",
    title: "Formats et livraison",
    content: (
      <p>
        Une œuvre peut être proposée en version numérique (téléchargement immédiat après
        paiement, accessible depuis la bibliothèque du compte) ou en version imprimée
        (livraison à domicile ou retrait sur place, selon ce que l’espace éditorial a
        configuré pour ce format). Les frais et délais de livraison physique, lorsqu’ils
        s’appliquent, sont indiqués avant la validation de la commande.
      </p>
    ),
  },
  {
    id: "prix-et-paiement",
    title: "Prix et paiement",
    content: (
      <p>
        Les prix affichés sont ceux en vigueur au moment de la commande, en FCFA. Le
        montant réellement facturé est toujours celui calculé par nos serveurs au moment
        du paiement, indépendamment de toute valeur affichée côté navigateur. Le paiement
        est géré par un prestataire tiers ; GeBook ne stocke aucune donnée de carte
        bancaire.
      </p>
    ),
  },
  {
    id: "annulation",
    title: "Annulation",
    content: (
      <p>
        Une commande peut être annulée par l’acheteur tant qu’elle n’a pas encore été
        payée, depuis la page «&nbsp;Mes commandes&nbsp;». Une fois le paiement confirmé,
        l’annulation n’est plus possible par ce moyen ; voir «&nbsp;Droit de rétractation
        et remboursement&nbsp;» ci-dessous.
      </p>
    ),
  },
  {
    id: "retractation-et-remboursement",
    title: "Droit de rétractation et remboursement",
    content: (
      <p>
        Conformément à la réglementation applicable aux contenus numériques fournis sur
        support immatériel, le droit de rétractation peut ne pas s’appliquer dès lors que
        le téléchargement a commencé avec l’accord exprès du client — voir{" "}
        <ToProvide>texte de loi applicable à fournir</ToProvide>. Un remboursement reste
        possible à la discrétion de GeBook ou de l’espace éditorial concerné, notamment en
        cas de fichier défectueux ; il révoque alors l’accès à l’ouvrage concerné. Toute
        demande passe par <LegalLink href="/contact">notre page de contact</LegalLink>.
      </p>
    ),
  },
  {
    id: "acces-bibliotheque",
    title: "Accès à la bibliothèque numérique",
    content: (
      <p>
        L’accès à un ouvrage numérique acheté est personnel et non transférable. Il peut
        être révoqué en cas de remboursement ou de fraude avérée sur le moyen de paiement
        utilisé.
      </p>
    ),
  },
  {
    id: "reclamations",
    title: "Réclamations",
    content: (
      <p>
        Toute réclamation relative à une commande peut être adressée via{" "}
        <LegalLink href="/contact">notre page de contact</LegalLink>.{" "}
        <ToProvide>
          droit applicable et juridiction compétente en cas de litige, à fournir
        </ToProvide>
      </p>
    ),
  },
];

export default function CgvPage() {
  return (
    <LegalPage
      title="Conditions générales de vente"
      effectiveDate="[date à renseigner]"
      sections={SECTIONS}
    />
  );
}
