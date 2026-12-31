import type { Metadata } from "next";

import {
  LegalLink,
  LegalPage,
  ToProvide,
  type LegalSection,
} from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Mentions légales",
  description:
    "Informations légales relatives à l’éditeur et à l’hébergeur du site GeBook.",
  alternates: { canonical: "/legal-notice" },
};

/**
 * Brouillon : les marqueurs « à fournir » doivent être remplis avec l’identité
 * réelle de la société avant mise en ligne, et le texte relu par un juriste.
 * Aucune information de ce type n’existe dans le dépôt (raison sociale,
 * RCCM, siège social, adresse de contact) — et aucune n’est inventée ici :
 * une adresse ou un numéro vraisemblables seraient repris par de vraies
 * personnes.
 *
 * Absente du document validé, cette page reprend néanmoins son gabarit
 * juridique : elle est voisine des CGU et de la confidentialité dans le pied
 * de page, et détonnerait si elle restait seule sur l’ancienne mise en page.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "editeur-du-site",
    title: "Éditeur du site",
    content: (
      <>
        <p>
          Le site GeBook est édité par <ToProvide>raison sociale à fournir</ToProvide>,{" "}
          <ToProvide>forme juridique à fournir</ToProvide>, au capital de{" "}
          <ToProvide>montant à fournir</ToProvide> FCFA, immatriculée sous le numéro{" "}
          <ToProvide>RCCM à fournir</ToProvide>, dont le siège social est situé{" "}
          <ToProvide>adresse complète à fournir</ToProvide>.
        </p>
        <p>
          Numéro de TVA intracommunautaire, le cas échéant :{" "}
          <ToProvide>à fournir</ToProvide>
        </p>
        <p>
          Directeur de la publication : <ToProvide>nom et qualité à fournir</ToProvide>
        </p>
        <p>
          Contact : <ToProvide>adresse de contact à fournir</ToProvide> ·{" "}
          <ToProvide>numéro à fournir</ToProvide>
        </p>
      </>
    ),
  },
  {
    id: "hebergement",
    title: "Hébergement",
    content: (
      <p>
        Le site est hébergé par <ToProvide>raison sociale de l’hébergeur</ToProvide>,{" "}
        <ToProvide>adresse de l’hébergeur</ToProvide>.
      </p>
    ),
  },
  {
    id: "nature-de-la-plateforme",
    title: "Nature de la plateforme",
    content: (
      <p>
        GeBook est une place de marché numérique : elle met en relation des lecteurs avec
        des maisons d’édition, des collectifs et des auteurs indépendants («&nbsp;les
        espaces&nbsp;»), qui restent chacun responsables du contenu, de la description et
        de la vente de leurs propres œuvres. GeBook agit en qualité d’intermédiaire
        technique et commercial ; les conditions de vente propres à chaque achat sont
        précisées dans nos{" "}
        <LegalLink href="/terms-of-sale">conditions générales de vente</LegalLink>.
      </p>
    ),
  },
  {
    id: "propriete-intellectuelle",
    title: "Propriété intellectuelle",
    content: (
      <p>
        L’ensemble des éléments composant le site GeBook (structure, textes, logos, charte
        graphique) est protégé par le droit de la propriété intellectuelle. Les œuvres
        proposées à la vente restent la propriété de leurs auteurs et ayants droit
        respectifs, qui en conservent l’intégralité des droits.
      </p>
    ),
  },
  {
    id: "mediation-et-litiges",
    title: "Médiation et litiges",
    content: (
      <p>
        En cas de litige, l’utilisateur peut d’abord contacter GeBook via{" "}
        <LegalLink href="/contact">notre page de contact</LegalLink>. À défaut de
        résolution amiable,{" "}
        <ToProvide>juridiction compétente ou dispositif de médiation à fournir</ToProvide>
      </p>
    ),
  },
];

export default function MentionsLegalesPage() {
  return (
    <LegalPage
      title="Mentions légales"
      effectiveDate="[date à renseigner]"
      sections={SECTIONS}
    />
  );
}
