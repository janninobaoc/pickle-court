"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";

type CourtEditorDialogProps = {
  open: boolean;
  dismissalLocked: boolean;
  dirty: boolean;
  title: string;
  description: string;
  isSubmitting: boolean;
  isSubmitLocked: boolean;
  submitLabel: string;
  submitPendingLabel: string;
  submitLockedLabel: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onRequestClose: () => void;
  children: ReactNode;
};

export default function CourtEditorDialog({
  open,
  dismissalLocked,
  dirty,
  title,
  description,
  isSubmitting,
  isSubmitLocked,
  submitLabel,
  submitPendingLabel,
  submitLockedLabel,
  returnFocusRef,
  onRequestClose,
  children,
}: CourtEditorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const keepEditingButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const returnFocusAfterConfirmationRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("#court-name")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      const trigger = returnFocusRef?.current;
      if (trigger?.isConnected) trigger.focus();
      else dialog.ownerDocument.querySelector<HTMLButtonElement>("[data-court-add-trigger]")?.focus();
      if (returnFocusRef) returnFocusRef.current = null;
      setConfirmDiscardOpen(false);
    }

  }, [open, returnFocusRef]);

  useEffect(() => {
    if (confirmDiscardOpen) {
      keepEditingButtonRef.current?.focus();
    } else if (returnFocusAfterConfirmationRef.current) {
      returnFocusAfterConfirmationRef.current = false;
      const element = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (element?.isConnected) element.focus();
      else dialogRef.current?.querySelector<HTMLElement>("#court-name")?.focus();
    }
  }, [confirmDiscardOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  function requestClose() {
    if (dismissalLocked || confirmDiscardOpen) return;
    if (dirty) {
      restoreFocusRef.current = dialogRef.current?.ownerDocument.activeElement as HTMLElement | null;
      setConfirmDiscardOpen(true);
      return;
    }
    onRequestClose();
  }

  function keepEditing() {
    returnFocusAfterConfirmationRef.current = true;
    setConfirmDiscardOpen(false);
  }

  function discardChanges() {
    if (dismissalLocked) return;
    returnFocusAfterConfirmationRef.current = false;
    restoreFocusRef.current = null;
    setConfirmDiscardOpen(false);
    onRequestClose();
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    if (confirmDiscardOpen) {
      keepEditing();
      return;
    }
    requestClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !confirmDiscardOpen) requestClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="court-editor-title"
      aria-describedby={confirmDiscardOpen ? "court-discard-description" : "court-editor-description"}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      data-dirty={dirty || undefined}
      className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-none overflow-hidden rounded-none border-0 bg-white p-0 text-foreground shadow-2xl backdrop:bg-[#1F2937]/50 sm:h-[90dvh] sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-border"
    >
      <div className="flex h-full min-h-0 flex-col sm:max-h-[90dvh]">
        <header className="shrink-0 border-b border-border px-5 py-4 sm:px-7 sm:py-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Admin action</p>
          <h2 id="court-editor-title" className="mt-1 text-xl font-bold text-foreground">{title}</h2>
          <p id="court-editor-description" className="mt-1 text-sm text-muted">{description}</p>
        </header>
        <div className={confirmDiscardOpen ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {children}
          </div>
          <footer className="flex shrink-0 flex-col-reverse gap-3 border-t border-border bg-white px-4 py-4 sm:flex-row sm:justify-end sm:px-7">
            <button type="button" onClick={requestClose} disabled={dismissalLocked} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-[#f8faf7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60">
              Cancel
            </button>
            <button type="submit" form="court-editor-form" disabled={isSubmitting || isSubmitLocked} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#103B34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? submitPendingLabel : isSubmitLocked ? submitLockedLabel : submitLabel}
            </button>
          </footer>
        </div>
        {confirmDiscardOpen ? (
          <section role="alertdialog" aria-modal="true" aria-labelledby="court-discard-title" aria-describedby="court-discard-description" className="flex min-h-0 flex-1 flex-col justify-center px-5 py-8 sm:px-12">
            <div className="mx-auto w-full max-w-lg text-center">
              <h3 id="court-discard-title" className="text-xl font-bold text-foreground">Discard unsaved changes?</h3>
              <p id="court-discard-description" className="mt-2 text-sm leading-6 text-muted">Your court changes have not been saved. Discard them and close this form?</p>
              <div className="mt-7 flex flex-col-reverse justify-center gap-3 sm:flex-row">
                <button ref={keepEditingButtonRef} type="button" onClick={keepEditing} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-[#f8faf7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Keep editing</button>
                <button type="button" onClick={discardChanges} disabled={dismissalLocked} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-[#103B34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60">Discard changes</button>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </dialog>
  );
}
