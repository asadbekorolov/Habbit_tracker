import { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { deleteOwnAccount } from "../services/db";
import type { Profile } from "../services/supabase";
import { friendlyError } from "../utils/friendlyError";
import { useLang } from "../store/LangContext";
import { Sheet, sheetBtn } from "./Sheet";

interface DeleteAccountModalProps {
  profile: Profile;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteAccountModal({ profile, onClose, onDeleted }: DeleteAccountModalProps) {
  const { t } = useLang();
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const canConfirm = confirmText.trim() === profile.username;

  async function handleDelete() {
    if (!canConfirm || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteOwnAccount();
      onDeleted();
    } catch (e: any) {
      setError(friendlyError(e, t('delete_account_error')));
      setDeleting(false);
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('delete_account_modal_title')}
      icon={<AlertTriangle className="w-5 h-5" />}
      tone="danger"
      dismissible={!deleting}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className={`${sheetBtn.secondary} flex-1`}
          >
            {t('delete_account_modal_cancel')}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={!canConfirm || deleting}
            className={`${sheetBtn.danger} flex-1 disabled:cursor-not-allowed`}
          >
            {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            {t('delete_account_modal_confirm_btn')}
          </button>
        </div>
      }
    >
      <p className="text-xs mb-4" style={{ color: "var(--muted-foreground)", lineHeight: 1.6 }}>
        {t('delete_account_modal_warning')}
      </p>

      <label className="text-xs font-medium mb-1.5 block" style={{ color: "var(--muted-foreground)" }}>
        {t('delete_account_modal_confirm_hint')}{" "}
        <span style={{ color: "var(--foreground)", fontWeight: 700 }}>{profile.username}</span>
      </label>
      <input
        value={confirmText}
        onChange={(e) => setConfirmText(e.target.value)}
        placeholder={profile.username}
        autoFocus
        disabled={deleting}
        className="w-full rounded-xl p-3 text-sm outline-none"
        style={{
          background: "rgba(255,255,255,0.04)",
          border: `1px solid rgba(255,255,255,0.07)`,
          color: "var(--foreground)",
        }}
      />

      {error && (
        <p className="text-xs mt-3 px-3 py-2 rounded-lg" style={{ background: "rgba(248,113,113,0.1)", color: "var(--coral-red)" }}>
          <AlertTriangle size={12} className="inline-block shrink-0 align-[-2px] mr-1" />{error}
        </p>
      )}
    </Sheet>
  );
}
