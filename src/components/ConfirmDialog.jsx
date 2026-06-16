import React, { useEffect, useId, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  returnFocusRef,
}) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const confirmedRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  const restoreFocus = () => {
    const el = returnFocusRef?.current;
    if (el && typeof el.focus === 'function') {
      requestAnimationFrame(() => el.focus());
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      confirmedRef.current = false;
      dialog.showModal();
      requestAnimationFrame(() => cancelRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = [...dialog.querySelectorAll(FOCUSABLE)];
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleCancel = () => {
    onCancel();
    restoreFocus();
  };

  const handleConfirm = () => {
    confirmedRef.current = true;
    onConfirm();
    restoreFocus();
  };

  const handleDialogClose = () => {
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }
    handleCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 z-50 m-auto max-w-md w-[calc(100%-2rem)] rounded-2xl border border-border bg-card p-6 shadow-elevated backdrop:bg-black/40 open:flex open:flex-col"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={handleDialogClose}
    >
      <h2 id={titleId} className="text-lg font-semibold text-foreground mb-2">
        {title}
      </h2>
      <p id={descriptionId} className="text-sm text-secondary mb-6 leading-relaxed">
        {description}
      </p>
      <div className="flex justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          onClick={handleCancel}
          className="px-4 py-2 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-secondary transition-colors"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
