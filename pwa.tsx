"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  Download,
  ExternalLink,
  Globe2,
  HardDriveDownload,
  LockKeyhole,
  Monitor,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useApp } from "./provider";
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
type Installation = {
  native: boolean;
  installed: boolean;
  state: "checking" | "ready" | "unavailable";
  embedded: boolean;
  online: boolean;
};
const initial: Installation = {
  native: false,
  installed: false,
  state: "checking",
  embedded: false,
  online: true,
};
let snapshot = initial;
let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const update = (value: Partial<Installation>) => {
  snapshot = { ...snapshot, ...value };
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const useInstall = () =>
  useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => initial,
  );
export function PwaRuntime() {
  const status = useInstall();
  useEffect(() => {
    let active = true;
    const standalone = window.matchMedia("(display-mode: standalone)");
    const sync = () =>
      update({
        online: navigator.onLine,
        embedded: window.self !== window.top,
        installed:
          standalone.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone ===
            true,
      });
    const prompt = (e: Event) => {
      e.preventDefault();
      offer = e as InstallEvent;
      update({ native: true });
    };
    const installed = () => {
      offer = null;
      update({ native: false, installed: true });
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && navigator.onLine) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    sync();
    standalone.addEventListener("change", sync);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("beforeinstallprompt", prompt);
    window.addEventListener("appinstalled", installed);
    if (
      "serviceWorker" in navigator &&
      window.self === window.top &&
      window.isSecureContext &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (active) update({ state: "ready" });
        })
        .catch(() => {
          if (active) update({ state: "unavailable" });
        });
    } else {
      update({ state: "unavailable" });
      // Upgrade a worker from an earlier preview so legacy framed navigation also passes through.
      if (
        window.self !== window.top &&
        "serviceWorker" in navigator &&
        window.isSecureContext
      ) {
        navigator.serviceWorker
          .getRegistration("/")
          .then((r) =>
            r?.active?.scriptURL === window.location.origin + "/sw.js"
              ? r.update()
              : undefined,
          )
          .catch(() => {});
      }
    }
    return () => {
      active = false;
      window.removeEventListener("pageshow", restore);
      standalone.removeEventListener("change", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("beforeinstallprompt", prompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return !status.online ? (
    <div className="offline-ribbon" role="status">
      <WifiOff size={14} />
      <span>You’re offline. Workspace changes require a connection.</span>
      <a href="/offline.html">
        Offline tools
        <ArrowUpRight size={12} />
      </a>
    </div>
  ) : null;
}
export function InstallPage() {
  const p = useInstall();
  const { notify } = useApp();
  const [platform, setPlatform] = useState<"desktop" | "ios" | "android">(
    "desktop",
  );
  const [busy, setBusy] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const showInstructions = () => {
    setInstructions(true);
    requestAnimationFrame(() =>
      document
        .getElementById("device-instructions")
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };
  const install = useCallback(async () => {
    const event = offer;
    if (!event) return;
    setBusy(true);
    offer = null;
    update({ native: false });
    try {
      await event.prompt();
      const decision = await event.userChoice;
      notify(
        decision.outcome === "accepted"
          ? "Installation requested. Your browser will finish setup."
          : "Installation dismissed. You can still use Nexora in your browser.",
      );
    } catch {
      setInstructions(true);
      notify(
        "The browser prompt is no longer available. Use the device instructions below.",
      );
    } finally {
      setBusy(false);
    }
  }, [notify]);
  const steps = {
    desktop: [
      [
        "Open Nexora in its own browser tab",
        "Use Chrome or Edge over HTTPS. On supported Macs, Safari also offers File → Add to Dock.",
      ],
      [
        "Choose the install command",
        "Use the install icon in the address bar or the browser menu’s Install page as app option. Menu wording varies by browser.",
      ],
      [
        "Launch your workspace",
        "Open Nexora from your applications. Sign in if your installed browser context does not share the existing session.",
      ],
    ],
    ios: [
      [
        "Open this site in Safari",
        "If you are inside another app or an embedded preview, open the site directly in Safari first.",
      ],
      [
        "Use the Share menu",
        "Choose Share, then Add to Home Screen. If your version offers Open as Web App, enable it.",
      ],
      [
        "Confirm the name",
        "Tap Add. Use the new Nexora icon from your Home Screen.",
      ],
    ],
    android: [
      [
        "Open Nexora in Chrome",
        "Use a normal browser tab on an HTTPS connection.",
      ],
      [
        "Open the browser menu",
        "Choose Install app or Add to Home screen when your browser offers it.",
      ],
      [
        "Confirm installation",
        "Follow the device prompt. A shortcut and a standalone installation can behave differently depending on the browser.",
      ],
    ],
  };
  return (
    <div className="launch-page">
      <div className="launch-kicker">
        <i />
        NEXORA / APPLICATION
      </div>
      <div className="launch-title">
        <div>
          <h1>Install Nexora</h1>
          <p>Your workspace, one app icon away.</p>
        </div>
        <span className="launch-pill">
          <Globe2 size={12} />
          Progressive web app
        </span>
      </div>
      <section className="install-hero">
        <div className="app-tile">
          <Image
            unoptimized
            width={82}
            height={82}
            src="/icons/nexora-192.png"
            alt="Nexora app icon"
          />
        </div>
        <div className="install-hero-copy">
          <div className="eyebrow">YOUR CONNECTED WORKSPACE</div>
          <h2>Nexora on your device.</h2>
          <p>
            Open your business, learning, and personal tools from a dedicated
            app window on supported devices.
          </p>
          <div className="install-actions">
            {p.installed ? (
              <span className="button secondary">
                <CheckCheck size={15} />
                Running as an app
              </span>
            ) : p.embedded ? (
              <a
                className="button primary"
                href="/install"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open in browser
                <ExternalLink size={14} />
              </a>
            ) : p.native ? (
              <button
                className="button primary"
                disabled={busy}
                onClick={install}
              >
                <Download size={14} />
                {busy ? "Opening installer…" : "Install Nexora"}
              </button>
            ) : (
              <button className="button primary" onClick={showInstructions}>
                <Download size={14} />
                Installation guide
              </button>
            )}
            <Link href="/start" className="text-link">
              Getting started
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </section>
      <div className="install-status-grid">
        <div>
          <Wifi size={18} />
          <span>
            <small>CONNECTION</small>
            <strong>{p.online ? "Browser online" : "Offline"}</strong>
          </span>
        </div>
        <div>
          <HardDriveDownload size={18} />
          <span>
            <small>OFFLINE TOOLS</small>
            <strong>
              {p.state === "ready"
                ? "Available on this browser"
                : p.state === "checking"
                  ? "Preparing…"
                  : "Not ready on this browser"}
            </strong>
          </span>
        </div>
        <div>
          <ShieldCheck size={18} />
          <span>
            <small>PRIVATE DATA</small>
            <strong>Never saved for offline use</strong>
          </span>
        </div>
      </div>
      <div className="launch-columns">
        <section
          id="device-instructions"
          className={
            "panel install-guide " + (instructions ? "guide-highlight" : "")
          }
        >
          <div className="panel-heading">
            <h2>Install on your device</h2>
          </div>
          <div className="device-tabs" aria-label="Device instructions">
            {(
              [
                ["desktop", "Desktop", Monitor],
                ["ios", "iPhone / iPad", Smartphone],
                ["android", "Android", Smartphone],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={platform === id}
                className={platform === id ? "selected" : ""}
                onClick={() => setPlatform(id)}
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>
          {steps[platform].map(([a, b], i) => (
            <div className="launch-step" key={a}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3>{a}</h3>
                <p>{b}</p>
              </div>
            </div>
          ))}
        </section>
        <section className="panel offline-info">
          <span className="launch-square">
            <WifiOff size={20} />
          </span>
          <div className="eyebrow">WHEN YOU’RE OFFLINE</div>
          <h2>Useful, without a connection.</h2>
          <p>
            After your first successful online setup, the offline guide and a
            local gross-margin calculator are available without signing in.
          </p>
          <a className="button secondary small" href="/offline.html">
            Open offline tools
            <ArrowUpRight size={13} />
          </a>
          <div className="offline-boundary">
            <LockKeyhole size={15} />
            <span>
              Sign-in, AI, and all workspace records require internet access.
              Financial writes are never queued.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
