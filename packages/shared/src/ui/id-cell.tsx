/**
 * Identifiant abrégé, colonne « # » des datatables d'administration.
 *
 * L'identifiant complet (UUID, 36 caractères) n'a jamais sa place dans une
 * colonne de tableau — il écraserait toutes les autres.
 *
 * Ce sont les **derniers** caractères qui sont montrés, et non les premiers.
 * La base est en UUID v7 : les douze premiers caractères hexadécimaux sont
 * l'horodatage de création. Deux lignes créées la même minute commencent donc
 * pareil, et le jeu de données de développement, qui se préfixe
 * `de700000-0000-…`, donne littéralement la même tête à toutes ses lignes. Une
 * colonne où chaque ligne affiche « de700… » n'identifie rien. La queue, elle,
 * est aléatoire.
 *
 * L'identifiant complet reste accessible par l'info-bulle native du navigateur
 * (`title`), sans JavaScript ni bouton dédié.
 */
export function IdCell({ id, length = 6 }: { id: string; length?: number }) {
  const abbreviated = id.length > length ? `…${id.slice(-length)}` : id;

  return (
    <span
      title={id}
      className="text-muted-foreground tnum cursor-help font-mono text-xs whitespace-nowrap"
    >
      {abbreviated}
    </span>
  );
}
