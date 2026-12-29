import Link from "next/link";

import { Button } from "@gebook/shared/ui/button";

/*
 * Écrans d'erreur du site public.
 *
 * Le texte est celui du document validé. Les deux écrans partagent la même
 * carrure — titre court sur deux lignes, une phrase, deux portes de sortie —
 * parce que le document les dessine ainsi : ce ne sont pas des culs-de-sac,
 * mais des pages d'où l'on repart.
 *
 * Ils sont ici, et non dans `not-found.tsx`/`error.tsx`, pour servir aussi bien
 * la racine (URL inconnue) que le groupe `(site)` (un `notFound()` sur un livre
 * retiré), sans dupliquer le texte entre quatre fichiers.
 */

function ErrorFrame({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description: string;
  actions: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-24 sm:py-32">
      <h1 className="type-h1 text-secondary">{title}</h1>
      <p className="type-subtitle mt-5 max-w-md">{description}</p>
      <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
    </div>
  );
}

/** Écran 404 — contenu seul, le chrome vient de la page qui l'affiche. */
export function NotFoundScreen() {
  return (
    <ErrorFrame
      title={
        <>
          Cette page s&rsquo;est
          <br /> perdue
        </>
      }
      description="Le lien est peut-être ancien, ou le livre n’est plus en vente."
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/livres">Parcourir les livres</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">Revenir à l&rsquo;accueil</Link>
          </Button>
        </>
      }
    />
  );
}

/**
 * Écran 500.
 *
 * `onRetry` est fourni par la limite d'erreur React, d'où un composant qui
 * reçoit l'action plutôt que de la construire : seul `error.tsx` sait comment
 * relancer le segment fautif.
 *
 * La phrase du document — « Si vous veniez de payer, vérifiez l'état de votre
 * commande avant de recommencer » — dit vrai : un paiement confirmé par le
 * webhook l'est côté serveur, qu'une page ait planté ensuite ou non. D'où le
 * second bouton, qui mène à l'état réel des commandes.
 */
export function ServerErrorScreen({ onRetry }: { onRetry: React.ReactNode }) {
  return (
    <ErrorFrame
      title={
        <>
          Un incident de notre
          <br /> côté
        </>
      }
      description="Rien n’a été perdu. Si vous veniez de payer, vérifiez l’état de votre commande avant de recommencer."
      actions={
        <>
          {onRetry}
          <Button asChild size="lg" variant="outline">
            <Link href="/mes-commandes">Voir mes commandes</Link>
          </Button>
        </>
      }
    />
  );
}
