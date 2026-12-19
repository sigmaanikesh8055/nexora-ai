"use client";
import type { ReactNode } from "react";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  PanelLeft,
  ChevronRight,
  Search,
  ArrowUpRight,
} from "lucide-react";
import { Brand } from "./ui";
import { ThemeButton, useNavigationDrawer } from "./navigation-tools";
type FrameProps = {
  member?: boolean;
  title: string;
  detail?: string;
  switcher: ReactNode;
  navigation: ReactNode;
  bottom: ReactNode;
  identity: ReactNode;
  account: ReactNode;
  search: () => void;
  children: ReactNode;
  pageClass?: string;
};
export function NavigationFrame({
  member = false,
  title,
  detail,
  switcher,
  navigation,
  bottom,
  identity,
  account,
  search,
  children,
  pageClass = "",
}: FrameProps) {
  const railRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const {
    open: drawerOpen,
    close: closeDrawer,
    toggle: toggleDrawer,
    inert: drawerInert,
  } = useNavigationDrawer(railRef, triggerRef);
  const [compact, setCompact] = useState(false);
  const context = member ? "Workspace" : "Platform";
  const id = member ? "member-navigation" : "platform-navigation";
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeDrawer();
        search();
      }
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [search, closeDrawer]);
  return (
    <div
      className={
        "platform-shell " +
        (member ? "app-shell member-shell " : "") +
        (compact ? "rail-compact " : "") +
        (drawerOpen ? "drawer-shown" : "")
      }
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {drawerOpen && (
        <button
          type="button"
          className="rail-scrim"
          aria-label="Close navigation overlay"
          onClick={closeDrawer}
        />
      )}
      <aside
        ref={railRef}
        id={id}
        inert={drawerInert}
        className="platform-rail"
        role={drawerOpen ? "dialog" : undefined}
        aria-modal={drawerOpen || undefined}
        aria-label={context + " navigation"}
        onClickCapture={(e) => {
          if (drawerOpen && (e.target as Element).closest("a[href],button"))
            closeDrawer();
        }}
      >
        <div className="rail-brand">
          <Link
            href={member ? "/" : "/home"}
            aria-label={member ? "Nexora dashboard" : "Nexora home"}
          >
            <Brand />
          </Link>
          <button
            type="button"
            data-drawer-close
            className="icon-button rail-mobile-control"
            onClick={closeDrawer}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="rail-interior">
          {switcher}
          <nav
            aria-label={member ? "Main navigation" : "Website navigation"}
            className="rail-nav"
          >
            {navigation}
          </nav>
          <div className="rail-bottom">{bottom}</div>
        </div>
        {identity}
      </aside>
      <div className="platform-stage" inert={drawerOpen}>
        <header className="platform-toolbar">
          <div className="platform-crumbs">
            <button
              className="icon-button rail-desktop-control"
              aria-controls={id}
              aria-expanded={!compact}
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft size={16} />
            </button>
            <button
              type="button"
              ref={triggerRef}
              aria-controls={id}
              aria-expanded={drawerOpen}
              className="icon-button rail-mobile-control"
              aria-label={
                member ? "Open navigation" : "Toggle website navigation"
              }
              onClick={toggleDrawer}
            >
              <Menu size={19} />
            </button>
            <i />
            <span>{context}</span>
            <ChevronRight size={12} />
            <strong>{title}</strong>
            {detail && (
              <>
                <ChevronRight size={12} />
                <em>{detail}</em>
              </>
            )}
          </div>
          <div className="platform-toolbar-actions">
            <button
              className="platform-find"
              aria-label={"Search " + context.toLowerCase()}
              onClick={search}
            >
              <Search size={14} />
              <span>Search {context.toLowerCase()}...</span>
              <kbd>⌘ K</kbd>
            </button>
            <ThemeButton />
            <i />
            {account}
          </div>
        </header>
        <main id="main" tabIndex={-1} className={"platform-main " + pageClass}>
          {children}
        </main>
        <footer className="compact-footer">
          <span>
            <span className="mini-mark">N</span>Nexora AI
            <i />
            Connected workspace
          </span>
          <div>
            <Link href="/install">Install app</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/contact">
              Contact
              <ArrowUpRight size={10} />
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
