"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { usePathname } from "next/navigation";
import type { Workspace } from "@/lib/types";
import { DialogFrame } from "./ui";
export const publicPages = [
  "home",
  "features",
  "business-os",
  "learning-academy",
  "personal-assistant",
  "about",
  "contact",
  "pricing",
  "privacy",
  "terms",
  "login",
  "signup",
  "reset",
  "courses",
  "start",
  "install",
];
export async function api<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
): Promise<T> {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 25000);
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
      ...(body === undefined
        ? {}
        : {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
    });
  } catch {
    throw new Error(
      path === "/api/account"
        ? "The account response could not be confirmed. Check your connection. If you just registered, try signing in with that email before registering again."
        : "The server response could not be confirmed. Check your connection and refresh records before retrying a change.",
    );
  } finally {
    clearTimeout(deadline);
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error("The server could not be reached. Please try again.");
  }
  if (!res.ok)
    throw new Error(data.error || "The request could not be completed.");
  return data as T;
}
type ThemeName = "dark" | "light";
const appearanceKey = "nexora.appearance";
const listenTheme = (fn: () => void) => {
  window.addEventListener("storage", fn);
  window.addEventListener("nexora-theme", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("nexora-theme", fn);
  };
};
const readPublicTheme = (): ThemeName => {
  try {
    return localStorage.getItem(appearanceKey) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};
type ContextValue = {
  theme: ThemeName;
  setTheme: (value: ThemeName) => Promise<void>;
  data: Workspace | null;
  ready: boolean;
  refresh: () => Promise<void>;
  mutate: (input: unknown, message?: string) => Promise<void>;
  notify: (text: string, error?: boolean) => void;
  open: (title: string, body: ReactNode, wide?: boolean) => void;
  close: () => void;
};
const Context = createContext<ContextValue | null>(null);
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error("Application provider is unavailable.");
  return context;
}
export function useWork() {
  const ctx = useApp();
  if (!ctx.data) throw new Error("Sign in to access your workspace.");
  return { ...ctx, data: ctx.data };
}
export function WorkspaceProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial: Workspace | null;
}) {
  const [snapshot, setSnapshot] = useState<{
    base: Workspace | null;
    value: Workspace;
  } | null>(null);
  const data = snapshot?.base === initial ? snapshot.value : initial;
  const publicTheme = useSyncExternalStore(
    listenTheme,
    readPublicTheme,
    (): ThemeName => "dark",
  );
  const theme = data?.profile.prefs.theme || publicTheme;
  const [dialog, setDialog] = useState<{
    title: string;
    body: ReactNode;
    wide: boolean;
  } | null>(null);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const path = usePathname();
  const notify = useCallback((text: string, error = false) => {
    setToast({ text, error });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  const refresh = useCallback(async () => {
    setSnapshot({
      base: initial,
      value: await api<Workspace>("/api/workspace"),
    });
  }, [initial]);
  const mutate = useCallback(
    async (input: unknown, message?: string) => {
      if (!data) throw new Error("Please sign in first.");
      await api("/api/actions", input);
      // A committed write is successful even if re-reading the page fails. Never invite a duplicate save.
      try {
        await refresh();
        if (message) notify(message);
      } catch {
        notify(
          "Saved successfully. Refresh the workspace to see the latest records. Do not resubmit.",
        );
      }
    },
    [data, refresh, notify],
  );
  const setTheme = useCallback(
    async (value: ThemeName) => {
      if (data) {
        await mutate({ action: "preferences", prefs: { theme: value } });
        return;
      }
      try {
        localStorage.setItem(appearanceKey, value);
        window.dispatchEvent(new Event("nexora-theme"));
      } catch {
        throw new Error(
          "This browser could not save your appearance preference.",
        );
      }
    },
    [data, mutate],
  );
  const open = useCallback(
    (title: string, body: ReactNode, wide = false) =>
      setDialog({ title, body, wide }),
    [],
  );
  const close = useCallback(() => setDialog(null), []);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    if (dialog) setDialog(null);
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <Context.Provider
      value={{
        data,
        ready: data !== null,
        theme,
        setTheme,
        refresh,
        mutate,
        notify,
        open,
        close,
      }}
    >
      {children}
      {dialog && (
        <DialogFrame
          key={dialog.title}
          title={dialog.title}
          close={close}
          wide={dialog.wide}
        >
          {dialog.body}
        </DialogFrame>
      )}
      {toast && (
        <div className={"toast " + (toast.error ? "error" : "")} role="status">
          {toast.error ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
          <span>{toast.text}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
