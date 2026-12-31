import type { Metadata } from "next";

import { ContactForm } from "@/src/components/layout/contact-form";
import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { ToProvide } from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Contact",
  description: "Écrire à GeBook : formulaire de demande, e-mail et horaires.",
  alternates: { canonical: "/contact" },
};

/**
 * Contact.
 *
 * Disposition du document validé : « Écrivez-nous », les coordonnées et le
 * rappel sur la référence de commande à gauche, le formulaire à droite.
 *
 * Les coordonnées sont des marqueurs, pas des valeurs. La version précédente
 * affichait une adresse, un numéro et une ville qui n'existent pas — des
 * lecteurs auraient écrit dans le vide, et le document lui-même porte
 * « [adresse de contact à fournir] ». Un formulaire qui fonctionne vaut mieux
 * qu'une adresse inventée.
 */
export default function ContactPage() {
  return (
    <>
      <PageBanner
        overline="Contact"
        title="Écrivez-nous"
        description="Une question sur une commande, un livre ou une publication ? Nous répondons par e-mail."
      />

      <Container size="wide" className="mt-section-sm md:mt-section pb-24">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-20">
          <div>
            <h2 className="type-panel text-secondary">Nos coordonnées</h2>

            <dl className="border-border mt-5 divide-y divide-[var(--color-border)] border-t border-b">
              <Coordinate label="E-mail">
                <ToProvide>adresse de contact à fournir</ToProvide>
              </Coordinate>
              <Coordinate label="Téléphone">
                <ToProvide>numéro à fournir</ToProvide>
              </Coordinate>
              <Coordinate label="Horaires">
                <ToProvide>horaires à fournir</ToProvide>
              </Coordinate>
            </dl>

            <div className="card-surface mt-8 px-5 py-4">
              <h2 className="type-panel text-secondary">Un paiement en cours&nbsp;?</h2>
              <p className="text-muted-foreground mt-2 text-[0.9375rem] leading-relaxed text-pretty">
                Gardez votre référence de commande sous la main, elle commence par
                GB&nbsp;: elle nous permet de retrouver votre dossier sans échange
                supplémentaire.
              </p>
            </div>
          </div>

          <ContactForm />
        </div>
      </Container>
    </>
  );
}

function Coordinate({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
      <dt className="type-field text-secondary">{label}</dt>
      <dd className="text-muted-foreground text-[0.9375rem]">{children}</dd>
    </div>
  );
}
