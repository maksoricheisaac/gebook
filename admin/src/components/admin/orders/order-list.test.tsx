import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminOrderSummary, Paginated } from "@gebook/shared/domain/api-types";

/**
 * Seul `adminFetch` est simulé ; `AdminApiError` reste la vraie classe, sinon
 * les `instanceof` du composant seraient faux et son traitement d'erreur ne
 * serait pas celui qui tourne en production.
 */
vi.mock("@/src/lib/api/admin-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/lib/api/admin-api")>();
  return { ...actual, adminFetch: vi.fn() };
});

const { adminFetch } = await import("@/src/lib/api/admin-api");
const { OrderList } = await import("@/src/components/admin/orders/order-list");
const { renderWithQuery } = await import("@/src/test/query-wrapper");

/** Les URL de liste demandées, dans l'ordre — ce que le test observe réellement. */
let requestedListUrls: string[] = [];

function order(index: number): AdminOrderSummary {
  return {
    id: `order-${index}`,
    orderNumber: `CMD-${String(index).padStart(4, "0")}`,
    status: "pending",
    totalAmount: "12000",
    createdAt: "2026-12-01T10:00:00.000Z",
    user: {
      email: `client${index}@example.test`,
      firstName: "Alice",
      lastName: "Mbemba",
    },
  };
}

beforeEach(() => {
  requestedListUrls = [];
  vi.mocked(adminFetch).mockImplementation((path: string) => {
    if (path.startsWith("/orders/stats")) {
      return Promise.resolve({
        total: 42,
        paid: 20,
        pending: 15,
        cancelled: 7,
      });
    }

    requestedListUrls.push(path);
    const page = Number(new URLSearchParams(path.split("?")[1]).get("page") ?? "1");

    const body: Paginated<AdminOrderSummary> = {
      data: [order(page * 10)],
      meta: { page, perPage: 20, total: 50, totalPages: 3 },
    };
    return Promise.resolve(body as never);
  });
});

describe("<OrderList />", () => {
  it("affiche les commandes renvoyées par l'API", async () => {
    renderWithQuery(<OrderList />);

    expect(await screen.findByText("CMD-0010")).toBeVisible();
    // Les compteurs viennent de `/orders/stats`, pas du total paginé : filtrer
    // le tableau ne doit pas faire tomber « Payées » à zéro.
    expect(await screen.findByText("20")).toBeVisible();
  });

  /**
   * C'est le test qui protège la correction de D-05. Dans la version
   * précédente, le retour à la page 1 passait par un `useEffect` : React
   * rendait d'abord le nouveau filtre avec l'ANCIENNE page, ce qui déclenchait
   * une requête `page=2&status=…` immédiatement jetée, puis la bonne. Le
   * symptôme visible était un aller-retour réseau inutile à chaque changement
   * de filtre ; le symptôme invisible, un tableau brièvement vide.
   *
   * L'assertion décisive n'est pas « la dernière requête porte page=1 » — elle
   * passait déjà avant. C'est « aucune requête ne porte à la fois l'ancienne
   * page et le nouveau filtre ».
   */
  it("revient à la page 1 quand le filtre change, sans requête intermédiaire sur l'ancienne page", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrderList />);

    await screen.findByText("CMD-0010");
    expect(requestedListUrls).toHaveLength(1);
    expect(requestedListUrls[0]).toContain("page=1");

    await user.click(screen.getByRole("button", { name: "Page suivante" }));
    await waitFor(() => expect(requestedListUrls).toHaveLength(2));
    expect(requestedListUrls[1]).toContain("page=2");

    await user.selectOptions(screen.getByLabelText("Filtrer par statut"), "paid");

    await waitFor(() => expect(requestedListUrls).toHaveLength(3));
    expect(requestedListUrls[2]).toContain("page=1");
    expect(requestedListUrls[2]).toContain("status=paid");

    // Le point entier du test : la page périmée et le nouveau filtre ne se
    // sont jamais rencontrés dans une même requête.
    expect(requestedListUrls.filter((url) => url.includes("status=paid"))).toHaveLength(
      1,
    );
    for (const url of requestedListUrls) {
      expect(url.includes("page=2") && url.includes("status=paid")).toBe(false);
    }
  });

  it("revient aussi à la page 1 quand la recherche change", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OrderList />);

    await screen.findByText("CMD-0010");
    await user.click(screen.getByRole("button", { name: "Page suivante" }));
    await waitFor(() => expect(requestedListUrls).toHaveLength(2));

    // Une seule frappe : chaque caractère est une clé de requête distincte, ce
    // qui est le comportement voulu ici (pas de délai d'anti-rebond) — en
    // saisir plusieurs ne mesurerait que cela.
    await user.type(screen.getByLabelText("Rechercher une commande"), "A");

    await waitFor(() => expect(requestedListUrls).toHaveLength(3));
    expect(requestedListUrls[2]).toContain("page=1");
    expect(requestedListUrls[2]).toContain("q=A");
  });

  it("propose de réessayer quand le chargement échoue, et ne prétend pas que la liste est vide", async () => {
    vi.mocked(adminFetch).mockImplementation((path: string) => {
      if (path.startsWith("/orders/stats")) {
        return Promise.resolve({
          total: 0,
          paid: 0,
          pending: 0,
          cancelled: 0,
        } as never);
      }
      return Promise.reject(new Error("réseau indisponible"));
    });

    renderWithQuery(<OrderList />);

    expect(
      await screen.findByText("Les commandes n’ont pas pu être chargées."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeVisible();
    // Un échec de chargement n'est pas une absence de commandes : confondre
    // les deux ferait croire à un back-office vide.
    expect(screen.queryByText("Aucune commande pour le moment.")).toBeNull();
  });
});
