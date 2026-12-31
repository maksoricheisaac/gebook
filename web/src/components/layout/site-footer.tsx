import Link from "next/link";

import { LogoLink } from "./logo";

/*
 * Pied de page.
 *
 * Quatre colonnes — Découvrir, Publier, Aide, GeBook — reprises des maquettes
 * validées, où il est identique sur les quinze écrans publics.
 *
 * Deux écarts assumés par rapport au document, et leur raison :
 *
 *   - « Nouveautés » et « Genres » (colonne Découvrir) sont absents : le
 *     catalogue n'accepte aujourd'hui que `q`, `category`, `format` et `page`.
 *     Il n'a pas de tri par date, et il n'existe pas d'index des genres. Les
 *     deux entrées reviendront avec les routes qui les portent ;
 *   - « Questions fréquentes » et « Moyens de paiement » (colonne Aide) sont
 *     absents pour la même raison : les pages n'existent pas encore.
 *
 * Le brief interdit les liens morts, et un lien vers une page inexistante en
 * est un. Mieux vaut un pied de page court et honnête qu'une façade — c'était
 * déjà le défaut de la colonne « Aide & Support » de la version PHP, dont tous
 * les liens pointaient vers `#`.
 *
 * Le bloc de contact (téléphone, adresse, courriel) a été retiré : le document
 * marque ces trois informations « [à fournir] », et celles qui étaient en place
 * étaient des exemples. Publier un numéro inventé est pire que n'en afficher
 * aucun ; la page `/contact` reste le point d'entrée.
 *
 * Aucune marge haute, volontairement : c'est à chaque page de fixer son espace
 * de fin. Le `mt-28` qui vivait ici laissait une bande vide sous les écrans
 * pleine hauteur.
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
       * Le document range « Moyens de paiement » ici. Aucune page ne leur est
       * consacrée, et en inventer une reviendrait à décrire des moyens que le
       * prestataire configuré décide seul. Le lien mène donc à la rubrique de
       * la FAQ qui répond réellement à la question.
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
    <footer className="bg-muted border-border text-foreground/80 border-t">
      {/* Filet doré : la signature éditoriale, reprise du sur-titre des sections. */}
      <div aria-hidden className="bg-accent h-0.5 w-full" />

      <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
        <div className="space-y-5">
          <LogoLink variant="light" />
          <p className="type-secondary max-w-xs text-pretty">
            La plateforme indépendante qui réunit lecteurs, auteurs et éditeurs.
          </p>
        </div>

        {SECTIONS.map((section) => (
          <div key={section.title} className="space-y-4">
            <h2 className="type-overline text-secondary font-sans">{section.title}</h2>
            <ul className="flex flex-col gap-2.5">
              {section.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="hover:text-secondary w-fit text-sm transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-border border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-7xl flex-col gap-3 px-5 py-6 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© 2026 GeBook. Tous droits réservés.</p>
          {/*
           * Langue et devise sont affichées, pas sélectionnables : le produit
           * n'a qu'une langue et qu'une devise, et un sélecteur à une seule
           * option est un faux contrôle. Il deviendra un menu le jour où une
           * seconde valeur existera.
           */}
          <p className="flex items-center gap-2">Français — FCFA</p>
        </div>
      </div>
    </footer>
  );
}
