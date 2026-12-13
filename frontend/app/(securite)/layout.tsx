import type { Metadata } from "next";

import { LogoLink } from "@/src/components/layout/logo";
import { QueryProvider } from "@/src/components/providers/query-provider";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Coquille de la configuration de sécurité du compte (`/admin/securite`).
 *
 * Groupe de routes distinct de `(admin)`, et c'est tout l'intérêt : le layout
 * `(admin)` appelle `requireAdminAccess()`, qui redirige vers cette page un
 * administrateur dont la double authentification n'est pas encore active. Si
 * la page vivait dans ce groupe, la redirection pointerait sur une route
 * protégée par la condition qui l'a déclenchée — une boucle infinie.
 *
 * Elle n'affiche donc ni barre latérale ni navigation d'administration, ce qui
 * est cohérent avec ce que la page signifie : tant que le second facteur n'est
 * pas configuré, il n'y a pas d'administration à naviguer, seulement une chose
 * à faire.
 */
export default function SecurityGroupLayout({ children }: LayoutProps<"/">) {
  return (
    <QueryProvider>
      <div className="bg-background flex min-h-dvh flex-col">
        <header className="border-border border-b px-5 py-4 sm:px-8">
          <LogoLink />
        </header>

        <main id="contenu" className="flex-1 px-5 py-10 sm:px-8">
          <div className="mx-auto w-full max-w-3xl">{children}</div>
        </main>
      </div>
    </QueryProvider>
  );
}
