// Ilovaning yagona toast (qisqa xabar) ko'rinishi.
// Pastda, menyu ustida chiqadi — yuqoridagi XP/tanga qatorini yopmaydi —
// va tabrik xabarlari (CelebrationToast) bilan bir xil uslubda: squircle,
// chapda rangli belgi, o'ngda amal tugmasi ("Qaytarish" va h.k.).
import { Toaster } from "sonner";
import { CheckCircle2, AlertTriangle, Info, Loader2 } from "lucide-react";

const ICON = "w-[18px] h-[18px] stroke-[2.25]";

export function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      theme="dark"
      gap={10}
      visibleToasts={3}
      offset={{ bottom: 32 }}
      mobileOffset={{ bottom: "calc(6rem + env(safe-area-inset-bottom))", left: 16, right: 16 }}
      icons={{
        success: <CheckCircle2 className={ICON} />,
        error: <AlertTriangle className={ICON} />,
        warning: <AlertTriangle className={ICON} />,
        info: <Info className={ICON} />,
        loading: <Loader2 className={`${ICON} animate-spin`} />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group w-full flex items-center gap-3 rounded-[22px] border border-white/10 bg-slate-900/95 backdrop-blur-xl pl-2.5 pr-2 py-2 min-h-[56px] text-white shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)] [&>*]:transition-opacity [&[data-front=false][data-expanded=false]>*]:opacity-0",
          icon:
            "!m-0 shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center bg-white/5 text-slate-300",
          content: "flex-1 min-w-0 py-1 pl-1",
          title: "text-[14px] font-semibold leading-snug",
          description: "mt-0.5 text-xs text-slate-400 leading-snug",
          actionButton:
            "shrink-0 h-10 px-4 rounded-2xl bg-emerald-500/15 text-emerald-300 text-sm font-semibold active:scale-95 transition-transform",
          cancelButton:
            "shrink-0 h-10 px-3 rounded-2xl bg-white/5 text-slate-300 text-sm font-medium",
          success: "border-emerald-400/25 [&_[data-icon]]:bg-emerald-500/15 [&_[data-icon]]:text-emerald-400",
          error: "border-rose-400/25 [&_[data-icon]]:bg-rose-500/15 [&_[data-icon]]:text-rose-400",
          warning: "border-amber-400/25 [&_[data-icon]]:bg-amber-500/15 [&_[data-icon]]:text-amber-400",
          info: "border-sky-400/20 [&_[data-icon]]:bg-sky-500/15 [&_[data-icon]]:text-sky-400",
        },
      }}
    />
  );
}
