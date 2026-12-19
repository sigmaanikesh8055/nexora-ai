"use client";
import { useState } from "react";
import { Copy, Download, KeyRound, ShieldCheck } from "lucide-react";
import { api, useApp } from "./provider";
import { Busy } from "./ui";
export function RecoveryCode({ value }: { value: string }) {
  const { notify } = useApp();
  return (
    <div className="recovery-kit">
      <div className="recovery-code">
        <code aria-label="Your recovery code">{value}</code>
        <button
          type="button"
          className="icon-button"
          aria-label="Copy recovery code"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              notify("Recovery code copied. Store it securely.");
            } catch {
              notify(
                "Clipboard is unavailable. Use Download or copy the text manually.",
                true,
              );
            }
          }}
        >
          <Copy size={15} />
        </button>
      </div>
      <button
        type="button"
        className="text-link"
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob(
              [
                `Nexora account recovery\n\n${value}\n\nKeep this private. This one-time code and your sign-in email can reset your password.\nReplacing or using this code invalidates it.\n`,
              ],
              { type: "text/plain;charset=utf-8" },
            ),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = "nexora-recovery-code.txt";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        }}
      >
        <Download size={13} />
        Download recovery code
      </button>
    </div>
  );
}
export function RecoverySettings() {
  const { close } = useApp();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return code ? (
    <>
      <div className="auth-feedback success">
        <ShieldCheck size={16} />
        <p>
          Your previous code is no longer valid. Store this replacement in a
          password manager.
        </p>
      </div>
      <RecoveryCode value={code} />
      <div className="form-actions">
        <button className="button primary" onClick={close}>
          Done
        </button>
      </div>
    </>
  ) : (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setErr("");
        try {
          const r = await api<{ recoveryCode: string }>("/api/account", {
            action: "rotate-recovery",
            password: f.get("password"),
          });
          setCode(r.recoveryCode);
        } catch (error) {
          setErr((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="dialog-copy">
        Replace a missing recovery code without changing your password. This
        invalidates the previous code immediately.
      </p>
      <label>
        Current password
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      {err && (
        <p className="form-error" role="alert">
          {err}
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={close}>
          Cancel
        </button>
        <button className="button primary" disabled={busy}>
          {busy ? (
            <Busy />
          ) : (
            <>
              <KeyRound size={14} />
              Replace recovery code
            </>
          )}
        </button>
      </div>
    </form>
  );
}
