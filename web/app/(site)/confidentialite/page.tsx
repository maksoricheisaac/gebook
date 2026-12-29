import type { Metadata } from "next";

import {
  LegalLink,
  LegalPage,
  ToProvide,
  type LegalSection,
} from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description:
    "Données collectées par GeBook, usages, durées de conservation et droits des personnes.",
  alternates: { canonical: "/confidentialite" },
};

/**
 * Brouillon : les marqueurs « à fournir » doivent être remplis avant mise en
 * ligne, et le texte relu par un juriste. Décrit les données réellement
 * collectées par l’API — ne pas modifier sans vérifier le schéma Prisma.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "responsable-du-traitement",
    title: "Responsable du traitement",
    content: (
      <p>
        <ToProvide>raison sociale à fournir</ToProvide> (voir nos{" "}
        <LegalLink href="/mentions-legales">mentions légales</LegalLink>) est responsable
        du traitement des données personnelles collectées sur GeBook. Pour toute question,
        écrivez-nous depuis <LegalLink href="/contact">notre page de contact</LegalLink>.
      </p>
    ),
  },
  {
    id: "donnees-collectees",
    title: "Données collectées",
    content: (
      <>
        <p>Selon votre usage de la plateforme, nous collectons :</p>
        <ul>
          <li>Identité et contact : nom, prénom, adresse e-mail, téléphone.</li>
          <li>
            Données de commande : historique d’achat, adresse de livraison le cas échéant.
          </li>
          <li>
            Données techniques de sécurité : adresse IP, horodatage des connexions et
            tentatives de connexion (utilisées pour la protection contre les abus).
          </li>
          <li>
            Si vous créez un espace éditorial : les informations de cet espace (nom,
            description, membres invités).
          </li>
        </ul>
        <p>
          Nous ne collectons jamais vos données de carte bancaire : le paiement est traité
          directement par notre prestataire de paiement.
        </p>
      </>
    ),
  },
  {
    id: "finalites",
    title: "Finalités",
    content: (
      <p>
        Ces données servent à créer et gérer votre compte, traiter vos commandes, vous
        donner accès à votre bibliothèque numérique, assurer la sécurité de la plateforme
        (lutte contre la fraude et les accès non autorisés) et vous contacter au sujet de
        votre compte ou de vos commandes.
      </p>
    ),
  },
  {
    id: "partage-des-donnees",
    title: "Partage des données",
    content: (
      <p>
        Les données strictement nécessaires à l’exécution d’une commande (nom, contenu de
        la commande) sont partagées avec l’espace éditorial vendeur. Nos prestataires
        techniques (hébergement, envoi d’e-mails, paiement) accèdent aux données
        nécessaires à leur mission, dans le cadre d’un contrat qui les engage à la
        confidentialité. Nous ne vendons aucune donnée personnelle.
      </p>
    ),
  },
  {
    id: "duree-de-conservation",
    title: "Durée de conservation",
    content: (
      <p>
        Les données de compte sont conservées tant que le compte est actif. Les données de
        commande sont conservées <ToProvide>durée à fournir</ToProvide>, notamment à des
        fins comptables. <ToProvide>précisions complémentaires à fournir</ToProvide>
      </p>
    ),
  },
  {
    id: "vos-droits",
    title: "Vos droits",
    content: (
      <p>
        Conformément à la réglementation applicable, vous disposez d’un droit d’accès, de
        rectification, d’effacement et de portabilité de vos données, ainsi que d’un droit
        d’opposition. Pour l’exercer, écrivez-nous depuis{" "}
        <LegalLink href="/contact">notre page de contact</LegalLink>.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    content: (
      <p>
        Voir notre <LegalLink href="/cookies">politique de cookies</LegalLink> pour le
        détail des traceurs utilisés.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      effectiveDate="[date à renseigner]"
      sections={SECTIONS}
    />
  );
}
