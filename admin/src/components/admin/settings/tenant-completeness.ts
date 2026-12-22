import type { AdminTenantProfile as TenantProfile } from "@gebook/shared/domain/api-types";

export interface CompletenessItem {
  /** Ce qui manque, dit comme une action et non comme un état. */
  label: string;
  done: boolean;
  /** Pourquoi cela compte, en une phrase — affiché uniquement quand il manque. */
  why: string;
}

export interface Completeness {
  items: CompletenessItem[];
  done: number;
  total: number;
  /** Entier de 0 à 100. */
  percent: number;
}

/**
 * Ce qu'il reste à renseigner sur la fiche publique de l'espace.
 *
 * Remplace quatre cartes de synthèse qui affichaient « Logo : Oui »,
 * « Couverture : Non », « Site web : Renseigné ». Elles occupaient le haut de
 * la page sans jamais rien apprendre : la présence d'un logo se voit à l'œil nu
 * deux centimètres plus bas, où le logo est affiché. Surtout, « Non » ne disait
 * ni ce qu'il fallait faire, ni pourquoi.
 *
 * Ici chaque ligne est une action, assortie de la raison pour laquelle elle
 * compte — et cette raison n'apparaît que lorsqu'il reste quelque chose à
 * faire : une fois la ligne cochée, l'expliquer ne sert plus à rien.
 *
 * Volontairement sans pondération : chacune des cinq lignes vaut un cinquième.
 * Décider qu'un logo « vaut » plus qu'une description reviendrait à inventer
 * une importance que rien ne mesure.
 */
export function tenantCompleteness(profile: TenantProfile): Completeness {
  const hasSocial = Object.values(profile.socialLinks ?? {}).some((value) =>
    value?.trim(),
  );

  const items: CompletenessItem[] = [
    {
      label: "Ajouter un logo",
      done: Boolean(profile.logoPath),
      why: "Il identifie votre espace partout où vos livres apparaissent.",
    },
    {
      label: "Ajouter une image de couverture",
      done: Boolean(profile.coverPath),
      why: "C’est la première chose que voit un lecteur sur votre page.",
    },
    {
      label: "Écrire une description",
      done: Boolean(profile.description?.trim()),
      why: "Elle dit qui vous êtes à un lecteur qui vous découvre.",
    },
    {
      label: "Indiquer un site web",
      done: Boolean(profile.website?.trim()),
      why: "Un lien de plus vers vous, hors de GeBook.",
    },
    {
      label: "Relier au moins un réseau social",
      done: hasSocial,
      why: "Les lecteurs qui vous suivent y retrouvent vos annonces.",
    },
  ];

  const done = items.filter((item) => item.done).length;

  return {
    items,
    done,
    total: items.length,
    percent: Math.round((done / items.length) * 100),
  };
}
