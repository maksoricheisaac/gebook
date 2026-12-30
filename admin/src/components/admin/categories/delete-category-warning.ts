/**
 * Avertissement de suppression d'une catégorie — écran du document validé.
 *
 * Le document promet un menu « Déplacer les œuvres vers » : l'API ne le porte
 * pas (tâche B14), et proposer une destination qui ne serait pas respectée
 * serait un faux. Ce qui est vrai aujourd'hui est dit : combien d'œuvres sont
 * concernées — le compte vient de `_count.works`, la même valeur que la
 * colonne « Livres » — et ce qu'il leur arrive.
 *
 * Depuis la suppression douce (`Category.deletedAt`), les œuvres gardent leur
 * rattachement au lieu de le perdre : la catégorie disparaît des filtres, le
 * classement du catalogue reste écrit en base. Le texte le dit tel quel —
 * annoncer une perte qui n'a pas lieu serait aussi faux que l'inverse.
 */
export function deleteCategoryWarning(name: string, workCount: number): string {
  const fate =
    workCount === 0
      ? "Aucune œuvre n’y est rattachée."
      : workCount === 1
        ? "1 œuvre y est rattachée : elle n’est pas supprimée et garde ce classement, qui cesse simplement d’être visible."
        : `${workCount} œuvres y sont rattachées : elles ne sont pas supprimées et gardent ce classement, qui cesse simplement d’être visible.`;

  return `« ${name} » disparaîtra des filtres du catalogue. ${fate} La catégorie n’est pas effacée de la base : son rétablissement reste possible côté serveur.`;
}
