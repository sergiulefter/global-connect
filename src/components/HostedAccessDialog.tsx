"use client";

import { Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Translate } from "@/app/providers";
import type { MessageKey } from "@/i18n/messages";
import { Button } from "./Button";

export function HostedAccessDialog({ t, pending, error, onSubmit, onCancel }: {
  t: Translate;
  pending: boolean;
  error: MessageKey | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;
  const visibilityLabel = t(visible ? "nav.hidePassword" : "nav.showPassword");

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    input.current?.focus();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (error) input.current?.focus();
  }, [error]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      aria-describedby={`${id}-description ${id}-duration`}
      className="glass-strong m-auto w-[calc(100%-2rem)] max-w-md rounded-panel p-5 text-text backdrop:bg-scrim md:p-6"
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onCancel();
      }}
    >
      <div className="flex items-center gap-3">
        <LockKeyhole aria-hidden className="size-5 shrink-0 text-text-muted" />
        <h2 id={id} className="flex-1 text-lg font-semibold">{t("nav.hostedTitle")}</h2>
        <button type="button" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-control text-text-muted hover:bg-raised hover:text-text"
          aria-label={t("card.close")} disabled={pending} onClick={onCancel}>
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <p id={`${id}-description`} className="mt-2 text-base text-text-muted">{t("nav.hostedDescription")}</p>
      <form className="mt-6" onSubmit={(event) => {
        event.preventDefault();
        if (pending || !input.current) return;
        onSubmit(input.current.value);
        input.current.value = "";
        setVisible(false);
      }}>
        <label htmlFor={`${id}-password`} className="block text-base font-medium">
          {t("nav.hostedPassword")}
        </label>
        <div className="relative mt-2">
          <input id={`${id}-password`} ref={input} type={visible ? "text" : "password"}
            autoComplete="current-password" autoCapitalize="none" spellCheck={false} autoCorrect="off"
            required maxLength={512} readOnly={pending}
            className="h-11 w-full rounded-control border border-line-strong bg-raised pr-12 pl-3 text-md"
            aria-invalid={error === "errors.hosted_denied"} aria-describedby={error ? `${id}-error` : undefined} />
          <button type="button" className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-control text-text-muted hover:text-text"
            aria-label={visibilityLabel} title={visibilityLabel} disabled={pending}
            onMouseDown={(event) => event.preventDefault()} onClick={() => setVisible((shown) => !shown)}>
            <VisibilityIcon aria-hidden className="size-5" />
          </button>
        </div>
        {error && <p role="alert" id={`${id}-error`} className="mt-2 text-base">{t(error)}</p>}
        <p id={`${id}-duration`} className="mt-3 text-xs text-text-subtle">{t("nav.hostedDuration")}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" disabled={pending} onClick={onCancel}>{t("nav.hostedCancel")}</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {t(pending ? "nav.hostedChecking" : "nav.hostedConfirm")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
