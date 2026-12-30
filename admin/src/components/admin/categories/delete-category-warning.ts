/**
 * Avertissement de suppression d'une catégorie — écran du document validé.
 *
 * Le document promet un menu « Déplacer les œuvres vers » : l'API ne le porte
 * pas (`onDelete: SetNull`, tâche B14), et proposer une destination qui ne
 * serait pas respectée serait un faux. Ce qui est vrai aujourd'hui est dit :
 * combien d'œuvres sont concernées — le compte vient de `_count.works`, la
 * même valeur que la colonne « Livres » — et ce qu'il leur arrive.
 */
export function deleteCategoryWarning(name: string, workCount: number): string {
  const fate =
    workCount === 0
      ? "Aucune œuvre n’y est rattachée."
      : workCount === 1
        ? "1 œuvre y est rattachée : elle ne sera pas supprimée, mais se retrouvera sans catégorie."
        : `${workCount} œuvres y sont rattachées : elles ne seront pas supprimées, mais se retrouveront sans catégorie.`;

  return `« ${name} » disparaîtra des filtres du catalogue. ${fate} Cette action est définitive.`;
}
