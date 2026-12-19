"use client";
import {
  useCallback,
  useEffect,
  type RefObject,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { useApp } from "./provider";
const media = "(max-width: 760px)";
const subscribeViewport = (fn: () => void) => {
  const m = window.matchMedia(media);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
/** Both shells share the same keyboard, scroll-lock, and focus-return contract. */
export function useNavigationDrawer(
  ref: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLButtonElement | null>,
) {
  const path = usePathname();
  const mobile = useSyncExternalStore(
    subscribeViewport,
    () => window.matchMedia(media).matches,
    () => false,
  );
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const open = mobile && openedAt === path;
  const close = useCallback(() => setOpenedAt(null), []);
  useEffect(() => {
    if (!open) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = ref.current?.querySelector<HTMLElement>(
      "[data-drawer-close]",
    );
    const focusFrame = requestAnimationFrame(() =>
      first?.focus({ preventScroll: true }),
    );
    const el = trigger.current;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const nodes = Array.from(
        ref.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),[tabindex="0"]',
        ),
      ).filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      if (e.shiftKey && document.activeElement === nodes[0]) {
        e.preventDefault();
        nodes.at(-1)?.focus();
      } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
        e.preventDefault();
        nodes[0].focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
      if (el?.isConnected) el.focus({ preventScroll: true });
    };
  }, [open, close, ref, trigger]);
  return {
    mobile,
    open,
    close,
    toggle: () => setOpenedAt((v) => (v === path ? null : path)),
    inert: mobile && !open,
  };
}
export function ThemeButton() {
  const { theme, setTheme, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="icon-button appearance-button"
      disabled={busy}
      title={`Use ${next} theme`}
      aria-label={`Use ${next} theme`}
      onClick={async () => {
        setBusy(true);
        try {
          await setTheme(next);
        } catch (err) {
          notify((err as Error).message, true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
