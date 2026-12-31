import type { Metadata } from "next";

import {
  LegalLink,
  LegalPage,
  ToProvide,
  type LegalSection,
} from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Conditions générales d’utilisation",
  description:
    "Règles d’utilisation de la plateforme GeBook pour les lecteurs et les espaces éditoriaux.",
  alternates: { canonical: "/terms-of-use" },
};

/**
 * Brouillon : les marqueurs « à fournir » doivent être remplis avant mise en
 * ligne, et le texte relu par un juriste. Distinct des CGV : ce document régit
 * l’usage de la plateforme (comptes, contenus, comportement), pas l’achat.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "objet",
    title: "Objet",
    content: (
      <p>
        Les présentes conditions générales d’utilisation (CGU) régissent l’accès et
        l’usage de la plateforme GeBook, éditée par{" "}
        <ToProvide>raison sociale à fournir</ToProvide> (voir nos{" "}
        <LegalLink href="/legal-notice">mentions légales</LegalLink>), par toute personne
        y créant un compte, qu’il s’agisse d’un lecteur ou d’un espace éditorial (maison
        d’édition, collectif, auteur indépendant).
      </p>
    ),
  },
  {
    id: "comptes",
    title: "Comptes",
    content: (
      <>
        <p>
          La création d’un compte lecteur est gratuite et ouverte à toute personne
          physique. La création d’un espace éditorial est un acte volontaire et gratuit ;
          son créateur en devient automatiquement propriétaire («&nbsp;owner&nbsp;») et
          peut y inviter d’autres membres avec des rôles distincts.
        </p>
        <p>
          Chaque utilisateur est responsable de la confidentialité de ses identifiants et
          de toute activité effectuée depuis son compte.
        </p>
      </>
    ),
  },
  {
    id: "contenus-publies",
    title: "Contenus publiés par les espaces",
    content: (
      <p>
        Chaque espace est seul responsable des œuvres qu’il publie : exactitude des
        descriptions, droits de reproduction et de diffusion, conformité du contenu à la
        loi applicable. GeBook se réserve le droit de retirer tout contenu manifestement
        illicite ou contraire aux présentes CGU, sans préavis en cas d’urgence.
      </p>
    ),
  },
  {
    id: "usages-interdits",
    title: "Usages interdits",
    content: (
      <p>
        Il est interdit d’utiliser la plateforme pour diffuser un contenu illicite, porter
        atteinte aux droits d’un tiers, contourner les mesures de protection des fichiers
        achetés, ou perturber le fonctionnement du service.
      </p>
    ),
  },
  {
    id: "suspension",
    title: "Suspension et résiliation",
    content: (
      <p>
        GeBook peut suspendre ou clôturer un compte en cas de manquement grave aux
        présentes CGU, après information de l’utilisateur sauf urgence avérée. Chaque
        utilisateur peut demander la clôture de son compte via{" "}
        <LegalLink href="/contact">notre page de contact</LegalLink>.
      </p>
    ),
  },
  {
    id: "evolution",
    title: "Évolution des CGU",
    content: (
      <p>
        GeBook peut modifier les présentes CGU ; toute modification substantielle est
        annoncée aux utilisateurs concernés avant son entrée en vigueur.
      </p>
    ),
  },
  {
    id: "droit-applicable",
    title: "Droit applicable",
    content: (
      <p>
        <ToProvide>droit applicable et juridiction compétente à fournir</ToProvide>
      </p>
    ),
  },
];

export default function CguPage() {
  return (
    <LegalPage
      title="Conditions générales d’utilisation"
      effectiveDate="[date à renseigner]"
      sections={SECTIONS}
    />
  );
}
