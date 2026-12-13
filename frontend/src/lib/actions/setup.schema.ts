import { z } from "zod";

import { accountFields, withMatchingPasswords } from "@/src/lib/actions/auth.schema";

/**
 * Création du premier superadministrateur, depuis l'assistant d'installation.
 *
 * Mêmes champs que l'inscription publique (`registerSchema`), plus le jeton
 * d'installation. Ce jeton n'est pas inspecté : seule l'API sait le comparer à
 * celui de sa configuration, et un `403` est la seule réponse acceptable pour
 * qui ne l'a pas. Le vérifier ici ne ferait que dire à l'attaquant que sa
 * forme est la bonne.
 */
export const createSuperadminSchema = withMatchingPasswords(
  z.object({
    token: z
      .string("Le jeton de configuration est obligatoire.")
      .trim()
      .min(1, "Le jeton de configuration est obligatoire."),
    ...accountFields,
  }),
);
