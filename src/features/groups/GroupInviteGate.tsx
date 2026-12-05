// Guruh taklif havolasi (/g/KOD): kod saqlanadi, tizimga kirilgan bo'lsa
// guruhlar sahifasiga o'tiladi — u yerda qo'shilish oynasi kod bilan ochiladi
// (a'zo bo'lsa — guruhning o'zi). Kirmagan bo'lsa — kirgandan keyin.
import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { hasPendingGroupInvite, PENDING_GROUP_INVITE_EVENT, setPendingGroupInvite } from "../../utils/groupInvite";

/** /g/:code marshruti — veb-havola (ilova o'rnatilmagan yoki brauzerda) */
export function GroupInviteRoute() {
  const { code } = useParams();
  useState(() => { if (code) setPendingGroupInvite(code); return true; });
  return <Navigate to="/groups" replace />;
}

/** Tizimga kirgan foydalanuvchi uchun: saqlangan taklif bo'lsa — guruhlar sahifasiga */
export function GroupInviteGate() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const check = () => {
      if (hasPendingGroupInvite() && !pathname.startsWith("/groups")) navigate("/groups");
    };
    check();
    window.addEventListener(PENDING_GROUP_INVITE_EVENT, check);
    return () => window.removeEventListener(PENDING_GROUP_INVITE_EVENT, check);
  }, [navigate, pathname]);

  return null;
}
