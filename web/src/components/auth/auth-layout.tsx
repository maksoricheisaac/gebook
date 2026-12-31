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
 * Le panneau de droite disparaît sous 1024 px : sur un téléphone, l'écran doit
 * être entièrement consacré à la saisie.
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
       */}
      {banner && <div className="px-5 sm:px-8 lg:px-16">{banner}</div>}

      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        <div className="flex flex-col justify-center px-5 py-14 sm:px-8 lg:px-16">
          <div className="mx-auto w-full max-w-md">
            <h1 className="type-page text-secondary">{title}</h1>
            <p className="type-lead mt-3">{description}</p>

            <div className="mt-9">{children}</div>

            <div className="border-border mt-8 border-t pt-6">{footer}</div>
          </div>
        </div>

        <aside className="bg-muted border-border relative hidden flex-col justify-between overflow-hidden border-l p-12 lg:flex">
          <div aria-hidden className="bg-accent absolute inset-x-0 top-0 h-0.5" />

          <LogoLink variant="light" />

          {asideContent ?? (
            <div>
              <p className="type-overline text-muted-foreground">
                {aside === "publisher" ? "Votre espace GeBook" : "Votre compte GeBook"}
              </p>
              <h2 className="type-section text-secondary mt-3 max-w-sm">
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

          <p className="text-muted-foreground text-xs">
            En créant un compte, vous acceptez les{" "}
            <Link
              href="/a-propos"
              className="hover:text-secondary underline underline-offset-4"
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
    <li className="text-foreground/85 flex items-start gap-3 text-sm leading-relaxed">
      <Icon aria-hidden className="text-accent-strong mt-0.5 size-4 shrink-0" />
      {children}
    </li>
  );
}
