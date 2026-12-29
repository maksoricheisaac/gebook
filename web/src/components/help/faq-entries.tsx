import Link from "next/link";

/**
 * Contenu des questions fréquentes.
 *
 * Il est écrit ici, et non chargé depuis l'API : aucune route n'expose de FAQ,
 * et ce texte est éditorial au même titre que « À propos » ou les conditions
 * générales. Ce n'est donc pas une donnée simulée — c'est le texte du site.
 *
 * Chaque réponse décrit ce que le code fait réellement :
 *   - l'entrée en bibliothèque est écrite par le webhook de paiement, pour les
 *     seuls articles numériques (`payment-webhook.service.ts`) ;
 *   - une commande `pending`, `awaiting_payment` ou `failed` reste réglable
 *     (`PAYABLE_STATUSES`, paquet partagé) ;
 *   - la limite de téléchargement est un réglage de plateforme, `0` ou absent
 *     valant « illimité » (`library.service.ts`).
 *
 * Toute évolution de ces règles doit être répercutée ici : une réponse fausse
 * sur une page d'aide coûte plus cher qu'une absence de réponse.
 */

export interface FaqCategory {
  slug: string;
  label: string;
}

export interface FaqEntry {
  id: string;
  category: string;
  question: string;
  answer: React.ReactNode;
  /** Texte de la réponse, pour la recherche : le JSX n'est pas interrogeable. */
  searchText: string;
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  { slug: "achat-et-paiement", label: "Achat et paiement" },
  { slug: "bibliotheque-et-lecture", label: "Bibliothèque et lecture" },
  { slug: "compte", label: "Compte" },
  { slug: "publier-un-livre", label: "Publier un livre" },
];

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: "livre-dans-bibliotheque",
    category: "achat-et-paiement",
    question: "Quand mon livre arrive-t-il dans ma bibliothèque ?",
    answer: (
      <p>
        Dès que le prestataire confirme votre paiement. Tant que la confirmation
        n&rsquo;est pas reçue, la commande reste «&nbsp;En attente&nbsp;» et le livre
        n&rsquo;est pas encore accessible. Revenir d&rsquo;une page de paiement ne suffit
        pas&nbsp;: c&rsquo;est la confirmation reçue par nos serveurs qui ouvre
        l&rsquo;accès.
      </p>
    ),
    searchText:
      "Dès que le prestataire confirme votre paiement. Tant que la confirmation n'est pas reçue, la commande reste En attente et le livre n'est pas encore accessible.",
  },
  {
    id: "paiement-echoue",
    category: "achat-et-paiement",
    question: "Que faire si mon paiement a échoué ?",
    answer: (
      <>
        <p>
          Votre commande n&rsquo;est pas perdue. Elle reste dans{" "}
          <Link
            href="/mes-commandes"
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            Mes commandes
          </Link>
          , avec son état, et vous pouvez relancer le règlement depuis sa fiche. Rien
          n&rsquo;entre dans votre bibliothèque tant que le paiement n&rsquo;est pas
          confirmé.
        </p>
        <p>
          Si un montant a été débité alors que la commande reste en échec, écrivez-nous
          avec sa référence depuis la page{" "}
          <Link
            href="/contact"
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            Contact
          </Link>
          .
        </p>
      </>
    ),
    searchText:
      "Votre commande reste dans Mes commandes avec son état et vous pouvez relancer le règlement. Rien n'entre dans votre bibliothèque tant que le paiement n'est pas confirmé. Montant débité, échec, référence, contact.",
  },
  {
    id: "moyens-de-paiement",
    category: "achat-et-paiement",
    question: "Quels moyens de paiement sont acceptés ?",
    answer: (
      <p>
        Le paiement passe par la page sécurisée du prestataire activé par GeBook, qui
        accepte le Mobile Money et la carte bancaire. Les moyens exactement disponibles
        vous sont présentés à cette étape, selon votre pays. GeBook n&rsquo;enregistre
        aucune donnée de carte.
      </p>
    ),
    searchText:
      "Le paiement passe par la page sécurisée du prestataire activé par GeBook, qui accepte le Mobile Money et la carte bancaire. GeBook n'enregistre aucune donnée de carte.",
  },
  {
    id: "reference-de-commande",
    category: "achat-et-paiement",
    question: "Où trouver ma référence de commande ?",
    answer: (
      <p>
        En tête de chaque commande dans{" "}
        <Link
          href="/mes-commandes"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Mes commandes
        </Link>
        , et sur la page de la commande elle-même. C&rsquo;est cette référence qu&rsquo;il
        faut nous donner pour toute question sur un achat.
      </p>
    ),
    searchText:
      "En tête de chaque commande dans Mes commandes, et sur la page de la commande elle-même. Référence, numéro de commande.",
  },
  {
    id: "appareils-de-lecture",
    category: "bibliotheque-et-lecture",
    question: "Sur quels appareils puis-je lire un livre numérique ?",
    answer: (
      <p>
        Les livres numériques vendus sur GeBook sont des PDF&nbsp;: ils s&rsquo;ouvrent
        sur un téléphone, une tablette ou un ordinateur, avec n&rsquo;importe quelle
        application de lecture PDF. Le fichier se télécharge depuis{" "}
        <Link
          href="/bibliotheque"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          votre bibliothèque
        </Link>{" "}
        et reste lisible hors ligne.
      </p>
    ),
    searchText:
      "Les livres numériques vendus sur GeBook sont des PDF. Ils s'ouvrent sur un téléphone, une tablette ou un ordinateur. Le fichier se télécharge depuis votre bibliothèque et reste lisible hors ligne.",
  },
  {
    id: "telecharger-plusieurs-fois",
    category: "bibliotheque-et-lecture",
    question: "Puis-je télécharger un livre plusieurs fois ?",
    answer: (
      <p>
        Oui. GeBook peut fixer un nombre maximal de téléchargements par ouvrage&nbsp;;
        lorsque c&rsquo;est le cas, votre bibliothèque affiche le compte déjà utilisé à
        côté du livre. Sans limite réglée, le nombre de téléchargements est libre.
      </p>
    ),
    searchText:
      "Oui. GeBook peut fixer un nombre maximal de téléchargements par ouvrage. Votre bibliothèque affiche le compte déjà utilisé. Sans limite réglée, le nombre de téléchargements est libre.",
  },
  {
    id: "livre-broche",
    category: "bibliotheque-et-lecture",
    question: "Et si j’ai commandé un livre broché ?",
    answer: (
      <p>
        Un exemplaire imprimé n&rsquo;entre pas dans la bibliothèque&nbsp;: il est préparé
        puis expédié par le vendeur une fois le paiement confirmé. Son avancement se suit
        depuis{" "}
        <Link
          href="/mes-commandes"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Mes commandes
        </Link>
        .
      </p>
    ),
    searchText:
      "Un exemplaire imprimé n'entre pas dans la bibliothèque. Il est préparé puis expédié par le vendeur une fois le paiement confirmé. Broché, papier, livraison, expédition, suivi.",
  },
  {
    id: "modifier-email",
    category: "compte",
    question: "Comment modifier mon adresse e-mail ?",
    answer: (
      <p>
        Le changement d&rsquo;adresse n&rsquo;est pas encore possible depuis votre espace.
        Écrivez-nous depuis la page{" "}
        <Link
          href="/contact"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Contact
        </Link>{" "}
        avec votre adresse actuelle&nbsp;: votre bibliothèque et vos commandes suivent le
        compte, pas l&rsquo;adresse.
      </p>
    ),
    searchText:
      "Le changement d'adresse e-mail n'est pas encore possible depuis votre espace. Écrivez-nous depuis la page Contact. Adresse e-mail, courriel, modifier.",
  },
  {
    id: "mot-de-passe-oublie",
    category: "compte",
    question: "J’ai oublié mon mot de passe.",
    answer: (
      <p>
        Demandez un lien de réinitialisation depuis{" "}
        <Link
          href="/mot-de-passe-oublie"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Mot de passe oublié
        </Link>
        . Il vous est envoyé à l&rsquo;adresse du compte et reste valable un temps
        limité&nbsp;; passé ce délai, il suffit d&rsquo;en redemander un.
      </p>
    ),
    searchText:
      "Demandez un lien de réinitialisation depuis Mot de passe oublié. Il vous est envoyé à l'adresse du compte et reste valable un temps limité.",
  },
  {
    id: "securiser-mon-compte",
    category: "compte",
    question: "Comment mieux protéger mon compte ?",
    answer: (
      <p>
        Activez la double authentification depuis{" "}
        <Link
          href="/mon-espace/parametres"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Sécurité
        </Link>
        . Une application d&rsquo;authentification génère alors un code à six chiffres
        demandé à chaque connexion, et des codes de secours vous sont remis pour le cas où
        vous perdriez votre téléphone.
      </p>
    ),
    searchText:
      "Activez la double authentification depuis Sécurité. Une application d'authentification génère un code à six chiffres. Codes de secours. 2FA, sécurité, protéger.",
  },
  {
    id: "comment-publier",
    category: "publier-un-livre",
    question: "Comment publier un livre sur GeBook ?",
    answer: (
      <p>
        Créez votre espace éditorial, déposez votre ouvrage et ses formats, puis
        soumettez-le à la validation de GeBook. La marche à suivre complète est décrite
        sur{" "}
        <Link
          href="/publier"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Publier sur GeBook
        </Link>
        .
      </p>
    ),
    searchText:
      "Créez votre espace éditorial, déposez votre ouvrage et ses formats, puis soumettez-le à la validation de GeBook. Publier, éditeur, auteur, maison d'édition.",
  },
  {
    id: "qui-fixe-le-prix",
    category: "publier-un-livre",
    question: "Qui fixe le prix de mon livre ?",
    answer: (
      <p>
        Vous. Le prix se règle format par format depuis votre espace éditorial, et
        c&rsquo;est toujours celui calculé par nos serveurs au moment du paiement qui est
        facturé.
      </p>
    ),
    searchText:
      "Vous fixez le prix format par format depuis votre espace éditorial. C'est le prix calculé par nos serveurs au moment du paiement qui est facturé.",
  },
  {
    id: "quand-suis-je-paye",
    category: "publier-un-livre",
    question: "Quand et comment suis-je payé ?",
    answer: (
      <p>
        Chaque vente confirmée alimente votre solde, commission GeBook déduite. Le taux de
        commission et le montant minimum de retrait sont fixés par la plateforme et
        rappelés dans votre espace, où vous demandez le versement lorsque le solde atteint
        ce minimum.
      </p>
    ),
    searchText:
      "Chaque vente confirmée alimente votre solde, commission GeBook déduite. Le taux de commission et le montant minimum de retrait sont fixés par la plateforme. Versement, retrait, revenus, paiement auteur.",
  },
];

/** Normalise pour la recherche : sans accents, sans casse. */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr-FR");
}

/**
 * Filtre les questions par catégorie puis par texte libre.
 *
 * La recherche porte sur la question *et* sur sa réponse : quelqu'un qui tape
 * « Mobile Money » ne connaît pas l'intitulé de la question qui en parle.
 */
export function filterFaq(category: string, query: string): FaqEntry[] {
  const needle = fold(query.trim());

  return FAQ_ENTRIES.filter((entry) => {
    if (category && entry.category !== category) return false;
    if (!needle) return true;
    return fold(`${entry.question} ${entry.searchText}`).includes(needle);
  });
}
