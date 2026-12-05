// Eski API (isOpen/maxWidthClass) — ichida yagona Sheet komponenti.
import type React from "react";
import { Sheet } from "./Sheet";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  className?: string;
  showCloseButton?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  maxWidthClass = "sm:max-w-lg",
  className = "",
  showCloseButton = true,
}: ModalProps) {
  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={title}
      hideClose={!showCloseButton}
      widthClass={maxWidthClass}
      className={className}
      bodyClassName="px-5 pb-5 space-y-4 text-slate-200"
    >
      {children}
    </Sheet>
  );
}
