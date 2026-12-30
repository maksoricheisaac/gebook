-- `authors_delete` n'autorisait la suppression qu'aux propriétaires et admins de
-- l'espace, là où `authors_update` accepte aussi un éditeur et l'auteur lui-même.
-- Passer la suppression d'un auteur en UPDATE (suppression douce) aurait donc
-- élargi, côté base, le cercle de ceux qui peuvent la déclencher — même si
-- `assertCanDeleteAuthor()` la refuse déjà côté application. Ce déclencheur rend
-- à la base son mot à dire : la défense en profondeur ne doit pas disparaître
-- par effet de bord d'un changement de mécanique.

CREATE OR REPLACE FUNCTION app_guard_author_soft_delete()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL
     AND OLD.deleted_at IS NULL
     AND NOT (
       app_is_platform_admin()
       OR app_is_tenant_member(OLD.tenant_id, ARRAY['owner', 'admin']::tenant_member_role[])
     )
  THEN
    RAISE EXCEPTION 'Supprimer un auteur demande un droit de gestion de l''espace.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_author_soft_delete ON authors;

CREATE TRIGGER trg_author_soft_delete
  BEFORE UPDATE ON authors
  FOR EACH ROW
  EXECUTE FUNCTION app_guard_author_soft_delete();
