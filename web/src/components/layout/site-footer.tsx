import Link from "next/link";

import { LogoLink } from "./logo";

/*
 * Pied de page.
 *
 * Dégradé de marque, halos et trame — la même surface que le hero, pour que la
 * page s'ouvre et se referme sur la même matière.
 *
 * **Ce qu'il n'affiche pas, et pourquoi.** Ni téléphone, ni adresse, ni réseau
 * social : ces informations ne sont pas dans le code et ne doivent pas y être.
 * Elles seront saisies depuis les réglages du compte d'administration et lues
 * ici — tant qu'elles sont vides, rien ne s'affiche. Publier un numéro inventé
 * est pire que n'en afficher aucun ; `/contact` reste le point d'entrée.
 *
 * Aucun lien ne pointe vers une page qui n'existe pas. Un lien mort dans un
 * pied de page est une promesse rompue à l'endroit où l'on vient chercher de
 * l'aide.
 *
 * Aucune marge haute, volontairement : c'est à chaque page de fixer son espace
 * de fin. Une marge posée ici laissait une bande vide sous les écrans pleine
 * hauteur.
 */

interface FooterSection {
  title: string;
  links: { href: string; label: string }[];
}

const SECTIONS: FooterSection[] = [
  {
    title: "Découvrir",
    links: [
      { href: "/livres", label: "Tous les livres" },
      { href: "/genres", label: "Genres" },
      { href: "/auteurs", label: "Auteurs" },
      { href: "/editeurs", label: "Éditeurs" },
    ],
  },
  {
    title: "Publier",
    links: [
      { href: "/publier", label: "Comment ça marche" },
      { href: "/auteur/tableau-de-bord", label: "Espace auteur" },
      { href: "/creer-un-espace", label: "Espace éditeur" },
    ],
  },
  {
    title: "Aide",
    links: [
      { href: "/faq", label: "Questions fréquentes" },
      { href: "/contact", label: "Nous contacter" },
      /*
       * Le lien « Moyens de paiement » mène à la rubrique de la FAQ qui répond
       * réellement à la question. Une page dédiée décrirait des moyens que le
       * prestataire configuré décide seul, et qu'aucune route publique
       * n'expose.
       */
      { href: "/faq?categorie=achat-et-paiement", label: "Moyens de paiement" },
      { href: "/mes-commandes", label: "Suivre ma commande" },
    ],
  },
  {
    title: "GeBook",
    links: [
      { href: "/a-propos", label: "À propos" },
      { href: "/cgv", label: "Conditions générales" },
      { href: "/confidentialite", label: "Confidentialité" },
      { href: "/mentions-legales", label: "Mentions légales" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="surface-brand mt-auto">
      <div className="container-site grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.3fr_repeat(4,minmax(0,1fr))] lg:py-16">
        <div className="space-y-5">
          {/*
           * Le logo est un bloc-marque en quatre couleurs qui ne s'inverse pas :
           * lui appliquer un filtre le réduirait à un rectangle blanc. Il est
           * donc posé sur une plaque claire, comme on le ferait sur un imprimé.
           * Une version lisible sur fond sombre reste à fournir ; d'ici là, la
           * plaque est un contournement assumé et non un choix graphique.
           */}
          <LogoLink variant="plaque" />
          <p className="type-secondary max-w-xs text-pretty">
            La plateforme indépendante qui réunit lecteurs, auteurs et éditeurs.
          </p>
        </div>

        {SECTIONS.map((section) => (
          <div key={section.title} className="space-y-4">
            <h2 className="type-overline">{section.title}</h2>
            <ul className="flex flex-col gap-2.5">
              {section.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-ink-200 w-fit text-sm transition-colors duration-[var(--duration-fast)] hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-white/12 border-t">
        <div className="container-site text-ink-300 flex flex-col gap-3 py-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 GeBook. Tous droits réservés.</p>
          {/*
           * Langue et devise sont affichées, pas sélectionnables : le produit
           * n'a qu'une langue d'interface et qu'une devise, et un sélecteur qui
           * ne sélectionne rien est un leurre.
           */}
          <p>Français · FCFA</p>
        </div>
      </div>
    </footer>
  );
}
