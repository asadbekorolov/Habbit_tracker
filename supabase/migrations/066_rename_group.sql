-- ============================================================================
-- 066: Guruh nomini o'zgartirish (tekshiruv G4, docs/groups-audit-2026-12.md)
-- ============================================================================
-- 065 dan keyin groups jadvaliga to'g'ridan-to'g'ri UPDATE yopiq, shuning uchun
-- nom faqat shu RPC orqali o'zgaradi. Sardor va co-admin o'zgartira oladi.
-- Nom qirqiladi, 1–60 belgi (create_group bilan bir xil qoida).
--
-- 065 dan keyin ishga tushiriladi. Bitta tranzaksiya, idempotent.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rename_group(p_group_id uuid, p_name text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := btrim(COALESCE(p_name, ''));
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id) THEN
    RAISE EXCEPTION 'group_not_found';
  END IF;
  IF NOT is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_group_admin';
  END IF;
  IF length(v_name) < 1 OR length(v_name) > 60 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;

  UPDATE groups SET name = v_name WHERE id = p_group_id;
  RETURN v_name;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.rename_group(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.rename_group(uuid, text) TO authenticated;

COMMIT;
