import Link from "next/link";
import { BookOpen, Check, Library, Percent, Receipt, Rocket, Users } from "lucide-react";

import { LogoLink } from "@/src/components/layout/logo";

/*
 * Gabarit des pages d'authentification.
 *
 * Deux panneaux : le formulaire sur papier à gauche, un panneau d'encre à droite
 * qui rappelle à quoi sert le compte. La version précédente posait un rectangle
 * blanc de 28 rem au milieu d'une page vide — le formulaire flottait sans
 * contexte, et rien ne donnait envie de le remplir.
 *
 * Le panneau d'encre porte maintenant la surface de marque — aplat bleu nuit,
 * dégradé, halos et trame — au lieu du gris neutre qu'il avait jusqu'ici. Ce
 * gris ne disait rien : ni GeBook, ni « panneau », juste une zone plus sombre.
 * C'est l'un des rares écrans où le visiteur n'a aucune couverture ni aucune
 * image sous les yeux, et la seule chose qui puisse y porter l'identité est
 * l'aplat lui-même.
 *
 * Le panneau disparaît sous 1024 px : sur un téléphone, l'écran doit être
 * entièrement consacré à la saisie.
 */
export function AuthLayout({
  title,
  description,
  footer,
  aside = "reader",
  banner,
  asideContent,
  children,
}: {
  title: string;
  description: string;
  /** Lien de bascule vers l'autre page d'authentification. */
  footer: React.ReactNode;
  aside?: "reader" | "welcome" | "publisher";
  /**
   * Bandeau au-dessus du titre. Sert au tunnel d'achat, qui pose son indicateur
   * d'étapes ici : l'identification y est une étape, pas une page à part.
   */
  banner?: React.ReactNode;
  /**
   * Remplace les arguments du panneau de droite. Pendant un achat, ce panneau
   * rappelle la commande en cours — vanter le compte à quelqu'un qui est en
   * train de payer n'a plus d'objet.
   */
  asideContent?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      {/*
       * Le bandeau occupe toute la largeur, au-dessus des deux panneaux :
       * l'indicateur d'étapes du tunnel d'achat ne tient pas dans la colonne du
       * formulaire, large de 28 rem — ses quatre étapes et la mention
       * « Paiement protégé » y passaient à la ligne.
       *
       * Il est posé sans gouttière : l'indicateur porte maintenant sa propre
       * bande et son propre conteneur, pour que l'étape « Identification »
       * s'aligne exactement sur les trois autres.
       */}
      {banner}

      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        <div className="flex flex-col justify-center px-5 py-14 sm:px-8 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <h1 className="type-page text-secondary">{title}</h1>
            <p className="type-lead mt-3">{description}</p>

            <div className="mt-9">{children}</div>

            <div className="border-border mt-8 border-t pt-6">{footer}</div>
          </div>
        </div>

        <aside className="surface-brand relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
          {/* Le filet d'or ne sert plus à signer un panneau gris : sur l'aplat
              de marque, le halo chaud s'en charge. */}
          <LogoLink variant="plaque" />

          {asideContent ?? (
            <div>
              <p className="type-overline">
                {aside === "publisher" ? "Votre espace GeBook" : "Votre compte GeBook"}
              </p>
              <h2 className="type-section mt-3 max-w-sm text-balance">
                {aside === "publisher"
                  ? "Publiez, vendez, rayonnez — à votre nom."
                  : aside === "welcome"
                    ? "Un compte gratuit, et le catalogue devient le vôtre."
                    : "Retrouvez vos commandes et vos formats."}
              </h2>

              <ul className="mt-8 space-y-4">
                {aside === "publisher" ? (
                  <>
                    <Benefit icon={Rocket}>
                      Publiez vos œuvres et gérez leurs formats, prix et couvertures.
                    </Benefit>
                    <Benefit icon={Percent}>
                      Vos ventes et vos commissions, calculées et suivies pour vous.
                    </Benefit>
                    <Benefit icon={Users}>
                      Invitez une équipe et partagez la gestion de votre espace.
                    </Benefit>
                  </>
                ) : (
                  <>
                    <Benefit icon={Receipt}>
                      Le suivi de chaque commande, avec son numéro et son statut.
                    </Benefit>
                    <Benefit icon={BookOpen}>
                      Le choix du format au moment de l’achat : numérique ou papier.
                    </Benefit>
                    <Benefit icon={Library}>
                      Votre bibliothèque numérique, dès l’ouverture des téléchargements.
                    </Benefit>
                  </>
                )}
              </ul>
            </div>
          )}

          {/*
           * Le lien pointait sur « À propos », qui ne contient aucune condition.
           * Une mention « vous acceptez les conditions » qui mène ailleurs que
           * sur les conditions n'engage rien et trompe le lecteur.
           */}
          <p className="type-meta">
            En créant un compte, vous acceptez les{" "}
            <Link
              href="/terms-of-use"
              className="underline underline-offset-4 hover:text-white"
            >
              conditions d’utilisation
            </Link>{" "}
            de GeBook.
          </p>
        </aside>
      </div>
    </div>
  );
}

function Benefit({
  icon: Icon,
  children,
}: {
  icon: typeof Check;
  children: React.ReactNode;
}) {
  return (
    /* `text-ink-200` plutôt que blanc pur : sur un aplat sombre, le blanc pur
       vibre et il ne resterait plus rien pour distinguer le titre du panneau.
       L'icône, elle, prend le jaune de marque — il ne porte jamais de texte,
       mais il signale très bien. */
    <li className="text-ink-200 flex items-start gap-3 text-sm leading-relaxed">
      <Icon aria-hidden className="text-accent mt-0.5 size-4 shrink-0" />
      {children}
    </li>
  );
}
