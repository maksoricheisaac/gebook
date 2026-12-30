-- Conséquences RLS de la suppression douce des appartenances d'équipe.
--
-- 1. `app_is_tenant_member()` décide de presque tous les accès d'un espace.
--    Sans `deleted_at IS NULL`, une personne retirée de l'équipe garderait
--    l'intégralité de ses droits en base : c'est la ligne la plus importante de
--    tout ce changement.
-- 2. Retirer quelqu'un était un DELETE, c'est devenu un UPDATE. Quitter soi-même
--    un espace passait par `tenant_members_delete` (`user_id = app_current_user_id()`),
--    que plus personne n'emprunte : la policy UPDATE doit reprendre ce cas, sans
--    pour autant ouvrir la modification de sa propre ligne en général.
-- 3. Un déclencheur borne précisément ce qu'une personne sans droit de gestion
--    d'équipe peut changer sur sa propre ligne : accepter une invitation, ou
--    quitter l'espace. Jamais son rôle, jamais lever sa propre suspension.

CREATE OR REPLACE FUNCTION app_is_tenant_member(p_tenant_id uuid, p_roles tenant_member_role[] DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM tenant_members
    WHERE tenant_id = p_tenant_id
      AND user_id = app_current_user_id()
      AND status = 'active'
      AND deleted_at IS NULL
      AND (p_roles IS NULL OR role = ANY(p_roles))
  )
$$;

DROP POLICY tenant_members_update ON tenant_members;

CREATE POLICY tenant_members_update ON tenant_members FOR UPDATE USING (
  app_is_tenant_member(tenant_id, ARRAY['owner', 'admin']::tenant_member_role[])
  OR app_is_platform_admin()
  OR (
    tenant_members.user_id = app_current_user_id()
    AND tenant_members.deleted_at IS NULL
  )
) WITH CHECK (
  app_is_tenant_member(tenant_id, ARRAY['owner', 'admin']::tenant_member_role[])
  OR app_is_platform_admin()
  OR (
    tenant_members.user_id = app_current_user_id()
    AND tenant_members.status = 'active'
  )
  OR (
    tenant_members.user_id = app_current_user_id()
    AND tenant_members.deleted_at IS NOT NULL
  )
);

CREATE OR REPLACE FUNCTION app_guard_tenant_member_self_update()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Droit de gestion d'équipe : rien à borner ici, les policies ont déjà
  -- tranché.
  IF app_is_platform_admin()
     OR app_is_tenant_member(OLD.tenant_id, ARRAY['owner', 'admin']::tenant_member_role[])
  THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Modifier un rôle demande un droit de gestion d''équipe.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'invited' AND NEW.status = 'active')
     AND NOT (NEW.deleted_at IS NOT NULL AND NEW.status = 'suspended')
  THEN
    RAISE EXCEPTION 'Seules l''acceptation d''une invitation et le départ d''un espace sont permis sur sa propre appartenance.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_member_self_update ON tenant_members;

CREATE TRIGGER trg_tenant_member_self_update
  BEFORE UPDATE ON tenant_members
  FOR EACH ROW
  EXECUTE FUNCTION app_guard_tenant_member_self_update();
