import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone, type LucideIcon } from "lucide-react";

import { fetchSiteSettings, type SiteSettings } from "@/src/lib/server/site-settings";
import { LogoLink } from "./logo";

/*
 * Pied de page.
 *
 * Dégradé de marque, halos et trame — la même surface que le hero, pour que la
 * page s'ouvre et se referme sur la même matière.
 *
 * **Les coordonnées viennent des réglages**, jamais du code : un administrateur
 * de la plateforme les saisit dans `/settings`, onglet « Site public », et
 * elles sont lues ici. Chaque champ vide reste absent — publier un numéro
 * inventé est pire que n'en afficher aucun, et `/contact` reste le point
 * d'entrée tant que rien n'est renseigné.
 *
 * Les réseaux sont des liens en toutes lettres et non des logos : Lucide ne
 * fournit plus d'icônes de marque, et dessiner un logo de mémoire donnerait une
 * marque fausse. Le nom écrit est exact.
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
      { href: "/books", label: "Tous les livres" },
      { href: "/genres", label: "Genres" },
      { href: "/authors", label: "Auteurs" },
      { href: "/publishers", label: "Éditeurs" },
    ],
  },
  {
    title: "Publier",
    links: [
      { href: "/publish", label: "Comment ça marche" },
      { href: "/author/dashboard", label: "Espace auteur" },
      { href: "/create-workspace", label: "Espace éditeur" },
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
      { href: "/faq?category=achat-et-paiement", label: "Moyens de paiement" },
      { href: "/my-orders", label: "Suivre ma commande" },
    ],
  },
  {
    title: "GeBook",
    links: [
      { href: "/about", label: "À propos" },
      { href: "/terms-of-sale", label: "Conditions générales" },
      { href: "/privacy", label: "Confidentialité" },
      { href: "/legal-notice", label: "Mentions légales" },
    ],
  },
];

export async function SiteFooter() {
  const settings = await fetchSiteSettings();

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

          <ContactBlock settings={settings} />
        </div>

        {SECTIONS.map((section) => (
          <div key={section.title} className="space-y-4">
            <h2 className="type-overline">{section.title}</h2>
            {/* Pas d'écart entre les liens au téléphone : ils y mesurent 44 px
                de haut et se suivent, comme les lignes d'une liste. L'écart de
                10 px revient dès « sm », où ils retrouvent leur hauteur de
                ligne — sans quoi le pied de page y gagnait 250 px. */}
            <ul className="flex flex-col gap-0 sm:gap-2.5">
              {section.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-ink-200 min-h-control sm:min-h-0 inline-flex w-fit items-center text-sm transition-colors duration-[var(--duration-fast)] hover:text-white"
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

          <SocialLinks settings={settings} />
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

/*
 * Coordonnées de contact.
 *
 * Chaque ligne n'existe que si elle est renseignée, et le bloc entier disparaît
 * si tout est vide. Les trois premières sont cliquables — un numéro qu'on peut
 * composer d'un doigt vaut mieux qu'un numéro à recopier.
 */
function ContactBlock({ settings }: { settings: SiteSettings }) {
  const lines: { icon: LucideIcon; label: string; href: string | null }[] = [];

  if (settings.phone) {
    lines.push({ icon: Phone, label: settings.phone, href: telHref(settings.phone) });
  }
  if (settings.whatsapp) {
    lines.push({
      icon: MessageCircle,
      label: settings.whatsapp,
      /* `wa.me` n'accepte que des chiffres : un numéro saisi avec des espaces
         ou un indicatif entre parenthèses reste affiché tel quel, mais le lien
         est construit sur ses seuls chiffres. */
      href: `https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`,
    });
  }
  if (settings.email) {
    lines.push({ icon: Mail, label: settings.email, href: `mailto:${settings.email}` });
  }
  if (settings.address) {
    lines.push({ icon: MapPin, label: settings.address, href: null });
  }

  if (lines.length === 0) return null;

  return (
    <ul className="flex flex-col gap-2.5">
      {lines.map((line) => {
        const Icon = line.icon;
        const content = (
          <>
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-500" />
            <span>{line.label}</span>
          </>
        );

        return (
          <li key={line.label} className="text-ink-200 flex items-start gap-2.5 text-sm">
            {line.href ? (
              <a
                href={line.href}
                /* `min-h-control` au téléphone : un numéro et une adresse
                   e-mail sont ce qu'on touche le plus souvent dans un pied de
                   page, et la ligne de texte seule ne fait que 20 px de haut.
                   À la souris, la hauteur de la ligne suffit. */
                className="min-h-control sm:min-h-0 flex items-center gap-2.5 transition-colors duration-[var(--duration-fast)] hover:text-white sm:items-start"
              >
                {content}
              </a>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ul>
  );
}

/*
 * Réseaux sociaux.
 *
 * Pas d'icône : Lucide 1.x ne fournit plus de marques, et le brief interdit une
 * bibliothèque de plus pour six pictogrammes. Le nom du réseau, écrit en toutes
 * lettres, est de toute façon ce qu'un lecteur d'écran aurait annoncé.
 *
 * `rel="noreferrer"` : ces liens sortent du site, et l'adresse de la page
 * d'origine n'a pas à être transmise au réseau.
 */
const NETWORKS = [
  { field: "facebook", label: "Facebook" },
  { field: "instagram", label: "Instagram" },
  { field: "x", label: "X" },
  { field: "linkedin", label: "LinkedIn" },
  { field: "youtube", label: "YouTube" },
  { field: "tiktok", label: "TikTok" },
] as const;

function SocialLinks({ settings }: { settings: SiteSettings }) {
  const present = NETWORKS.filter((network) => settings[network.field]);
  if (present.length === 0) return null;

  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {present.map((network) => (
        <li key={network.field}>
          <a
            href={settings[network.field]}
            target="_blank"
            rel="noreferrer"
            // « min-w » autant que « min-h » : l'étiquette la plus courte du
            // nuancier de réseaux tient en une lettre, et 7 px de large ne se
            // touchent pas, même sur 44 px de haut.
            className="text-ink-200 min-h-control min-w-control sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center transition-colors duration-[var(--duration-fast)] hover:text-white"
          >
            {network.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Un lien `tel:` ne tolère ni espace ni parenthèse ; le `+` initial, lui,
 * doit être conservé, sans quoi l'indicatif pays est perdu. */
function telHref(value: string): string {
  const digits = value.replace(/[^\d+]/g, "");
  return `tel:${digits}`;
}
