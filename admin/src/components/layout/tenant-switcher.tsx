"use client";

import { useId } from "react";
import { Building2 } from "lucide-react";
import { useTenant } from "@/src/components/providers/tenant-provider";
import { Select } from "@gebook/shared/ui/input";

/**
 * Sélecteur de tenant actif.
 *
 * N'apparaît que lorsque l'utilisateur appartient à plusieurs tenants (brief
 * §4) — sinon, un espace unique n'a rien à faire basculer. La liste déroulante
 * est native (comme `Select`, `ui/input.tsx`) : au clavier comme au tactile,
 * c'est le composant le plus prévisible pour un choix parmi quelques options.
 */
export function TenantSwitcher() {
  const { memberships, activeTenantId, isSwitching, switchError, switchTenant } =
    useTenant();
  const labelId = useId();

  if (memberships.length <= 1) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        {/*
         * Teintes de la barre latérale : le sélecteur n'est monté que là, sur
         * l'aplat marine, où le gris de `type-secondary` tombe à un contraste
         * inutilisable.
         */}
        <Building2 aria-hidden className="text-ink-300 size-4 shrink-0" />
        <label
          id={labelId}
          htmlFor={`${labelId}-select`}
          className="text-ink-200 text-xs font-medium"
        >
          Espace actif
        </label>
      </div>

      <Select
        id={`${labelId}-select`}
        value={activeTenantId ?? ""}
        disabled={isSwitching}
        onChange={(event) => {
          void switchTenant(event.target.value);
        }}
        className="max-w-xs"
      >
        {memberships.map((membership) => (
          <option key={membership.tenantId} value={membership.tenantId}>
            {membership.tenantName}
          </option>
        ))}
      </Select>

      {switchError && <p className="text-clay-100 text-xs">{switchError}</p>}
    </div>
  );
}
