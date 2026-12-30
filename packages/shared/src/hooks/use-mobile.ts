import * as React from "react";

/**
 * Seuil au-dessous duquel la barre latérale s'escamote en panneau coulissant.
 *
 * 1024 px, et non 768 : ce crochet ne sert qu'à `ui/sidebar.tsx`, et une
 * barre fixe de 16 rem ne laisse que 512 px de contenu sur une tablette de
 * 768 px. Mesuré à ce format, le back-office poussait le document à 930 px et
 * la page entière défilait latéralement, en-tête comprise. Le bouton
 * d'ouverture existe déjà dans l'en-tête : sous 1024 px, la navigation se
 * replie derrière lui et le contenu reprend toute la largeur.
 */
const MOBILE_BREAKPOINT = 1024;

/**
 * Réécrite avec `useSyncExternalStore` plutôt que `useEffect` + `setState`
 * (version d'origine du bloc shadcn/ui) : cette dernière écrit l'état
 * *après* le premier rendu, ce que la règle `react-hooks/set-state-in-effect`
 * de ce dépôt refuse — même raisonnement que `useSyncExternalStore` déjà
 * utilisé ailleurs dans l'admin pour lire un état externe sans décalage
 * d'hydratation.
 */
function subscribe(onChange: () => void): () => void {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  return window.innerWidth < MOBILE_BREAKPOINT;
}

function getServerSnapshot(): boolean {
  return false;
}

export function useIsMobile(): boolean {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
