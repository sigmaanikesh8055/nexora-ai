"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Sparkles,
  FolderClosed,
  ListTodo,
  BriefcaseBusiness,
  GraduationCap,
  Orbit,
  Settings2,
  CircleHelp,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Bell,
  Search,
  ArrowUpRight,
  Gem,
  Layers3,
  Check,
  BookOpen,
  CalendarDays,
  Package,
  LogOut,
  UserRound,
  Shield,
  Workflow,
  MessageSquare,
  CircleCheck,
  CornerDownLeft,
} from "lucide-react";
import { api, publicPages, useApp, useWork } from "./provider";
import { useEditor } from "./editor";
import { NavigationFrame } from "./navigation-frame";
import { day } from "@/lib/types";
const mainNav = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Nexora Intelligence", href: "/assistant", icon: Sparkles },
  { label: "My Projects", href: "/projects", icon: FolderClosed },
  { label: "Tasks & Notes", href: "/tasks", icon: ListTodo },
];
export const productNav = [
  {
    label: "Business OS",
    href: "/business",
    icon: BriefcaseBusiness,
    color: "green",
  },
  {
    label: "Learning Academy",
    href: "/learn",
    icon: GraduationCap,
    color: "purple",
  },
  { label: "Personal AI", href: "/personal", icon: Orbit, color: "blue" },
];
const links = [
  ...mainNav,
  ...productNav,
  { label: "Workspace reports", href: "/reports", icon: BookOpen },
  { label: "Automations", href: "/automations", icon: Workflow },
  { label: "Settings", href: "/settings", icon: Settings2 },
  { label: "Subscription & billing", href: "/billing", icon: Gem },
  { label: "Profile", href: "/profile", icon: UserRound },
];
export function Avatar({ size = 32 }: { size?: number }) {
  const { data } = useWork();
  return (
    <span className="avatar initials" style={{ width: size, height: size }}>
      {data.profile.name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function CommandPalette() {
  const { data, close } = useWork();
  const edit = useEditor();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const items = [
    ...links.map((l) => ({
      label: l.label,
      sub: "Navigate to workspace",
      icon: l.icon,
      run: () => {
        close();
        router.push(l.href);
      },
    })),
    ...data.entries
      .filter((e) => ["task", "project", "note"].includes(e.kind))
      .map((e) => ({
        label: e.title,
        sub: e.kind,
        icon:
          e.kind === "task"
            ? ListTodo
            : e.kind === "note"
              ? BookOpen
              : FolderClosed,
        run: () => edit(e.kind, e),
      })),
    ...data.courses.map((c) => ({
      label: c.title,
      sub: "Academy course",
      icon: GraduationCap,
      run: () => {
        close();
        router.push("/learn/" + c.id);
      },
    })),
  ]
    .filter((e) =>
      (e.label + " " + e.sub).toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, q ? 12 : 6);
  return (
    <div className="command-palette">
      <div className="search-field">
        <Search size={17} />
        <input
          placeholder="Search pages, projects, courses…"
          aria-label="Search everything"
          value={q}
          autoFocus
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, items.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            }
            if (e.key === "Enter") items[active]?.run();
          }}
        />
      </div>
      <p className="eyebrow">{q ? "Search results" : "Jump to"}</p>
      <div className="palette-list">
        {items.map((i, n) => (
          <button
            key={i.label + i.sub}
            className={n === active ? "selected" : ""}
            onMouseEnter={() => setActive(n)}
            onClick={i.run}
          >
            <i.icon size={17} />
            <span>
              {i.label}
              <small>{i.sub}</small>
            </span>
            <CornerDownLeft size={13} />
          </button>
        ))}
        {!items.length && (
          <p className="muted">No matches. Try a workspace or project name.</p>
        )}
      </div>
      <div className="palette-footer">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> Navigate
        </span>
        <span>
          <kbd>↵</kbd> Open
        </span>
        <span>
          <kbd>Esc</kbd> Close
        </span>
      </div>
    </div>
  );
}
function WorkspacePicker() {
  const { data, close } = useWork();
  return (
    <>
      <div className="picker-current">
        <span className="workspace-symbol">
          <Layers3 size={22} />
        </span>
        <div>
          <strong>{data.profile.organization}</strong>
          <p>Your private Nexora workspace</p>
        </div>
        <Check size={17} />
      </div>
      <p className="eyebrow separated">Open a product</p>
      {productNav.map((p) => (
        <Link
          key={p.href}
          className="picker-link"
          href={p.href}
          onClick={close}
        >
          <span className={"icon-tile small " + p.color}>
            <p.icon size={17} />
          </span>
          {p.label}
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </>
  );
}
function Notifications() {
  const { data, mutate, close, notify } = useWork();
  const [busy, setBusy] = useState(false);
  const low = (data.profile.prefs.business ? data.entries : []).filter(
    (e) => e.kind === "product" && e.quantity <= Number(e.meta.threshold ?? 5),
  );
  const due = (data.profile.prefs.showTasks ? data.entries : []).filter(
    (e) => e.kind === "task" && e.status !== "Done" && e.date <= day(),
  );
  const read = data.profile.prefs.notificationsRead.slice(0, 10) === day();
  return (
    <>
      {read ? (
        <div className="empty-state">
          <CircleCheck size={27} />
          <h3>You’re all caught up</h3>
          <p>Today’s workspace notifications have been reviewed.</p>
        </div>
      ) : (
        <>
          <p className="dialog-copy">Updates from your enabled workspaces.</p>
          {data.profile.prefs.business &&
            low.map((e) => (
              <Link
                onClick={close}
                href="/business/inventory"
                className="notification-row"
                key={e.id}
              >
                <span className="icon-tile amber">
                  <Package size={18} />
                </span>
                <div>
                  <strong>Low stock: {e.title}</strong>
                  <p>{e.quantity} units remaining. Review inventory.</p>
                </div>
                <ChevronRight size={15} />
              </Link>
            ))}
          {data.profile.prefs.showTasks &&
            due.map((e) => (
              <Link
                onClick={close}
                href="/tasks"
                className="notification-row"
                key={e.id}
              >
                <span className="icon-tile purple">
                  <CalendarDays size={18} />
                </span>
                <div>
                  <strong>{e.title}</strong>
                  <p>Open task · Due {e.date}</p>
                </div>
                <ChevronRight size={15} />
              </Link>
            ))}
          {!low.length && !due.length && (
            <p className="muted">No new notifications.</p>
          )}
          <div className="form-actions">
            <button
              disabled={busy}
              className="button secondary"
              onClick={async () => {
                setBusy(true);
                try {
                  await mutate(
                    {
                      action: "preferences",
                      prefs: { notificationsRead: new Date().toISOString() },
                    },
                    "Notifications marked as read.",
                  );
                } catch (e) {
                  notify((e as Error).message, true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Check size={15} />
              Mark all as read
            </button>
          </div>
        </>
      )}
    </>
  );
}
function AccountMenu() {
  const { data, close, notify } = useWork();
  return (
    <>
      <div className="account-summary">
        <Avatar size={48} />
        <div>
          <h3>{data.profile.name}</h3>
          <p>{data.profile.email}</p>
        </div>
      </div>
      {[
        [UserRound, "My profile", "/profile"],
        [Settings2, "Workspace settings", "/settings"],
        [Gem, "Subscription & billing", "/billing"],
      ].map(([Icon, label, href]) => {
        const I = Icon as typeof UserRound;
        return (
          <Link
            key={String(href)}
            className="picker-link"
            href={String(href)}
            onClick={close}
          >
            <I size={17} />
            {String(label)}
            <ChevronRight size={14} />
          </Link>
        );
      })}
      <button
        className="picker-link"
        onClick={async () => {
          try {
            await api("/api/account", { action: "logout" });
            window.location.replace("/login");
          } catch (e) {
            notify((e as Error).message, true);
          }
        }}
      >
        <LogOut size={16} />
        Sign out
      </button>
    </>
  );
}
export function Help() {
  return (
    <div className="help-content">
      <p className="dialog-copy">
        Find your way around your connected workspace.
      </p>
      {[
        [
          "Where do my workspace records come from?",
          "You begin with an empty workspace. Your dashboard uses the records you save and the lesson checks you complete. No activity is added for you.",
        ],
        [
          "Is the assistant using live AI?",
          "AI chat requires a configured provider. Without one, you can still run explicitly labeled workspace reports. These calculate results from saved records and do not generate chat responses.",
        ],
        [
          "How do I customize my dashboard?",
          "Choose Customize next to Your workspaces. Hiding a workspace does not delete any of its records.",
        ],
        [
          "Can I export my information?",
          "Open Settings → Data & privacy to download your workspace, conversations, and learning submissions as JSON.",
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
      <Link className="button secondary" href="/contact">
        <MessageSquare size={15} />
        Contact support
      </Link>
    </div>
  );
}
export function AppChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data } = useApp();
  if (!data || publicPages.includes(path.split("/")[1])) return <>{children}</>;
  return <PrivateShell>{children}</PrivateShell>;
}
function PrivateShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { data, open } = useWork();
  const segment = path.split("/")[1];
  const active = (href: string) =>
    href === "/"
      ? path === "/" || path === "/dashboard"
      : path === href ||
        path.startsWith(href + "/") ||
        (href === "/tasks" && path === "/notes");
  const title =
    (
      {
        dashboard: "Dashboard",
        notes: "Tasks & Notes",
        admin: "Administration",
        reports: "Workspace reports",
        assistant: "Intelligence",
      } as Record<string, string>
    )[segment] ||
    links.find((l) => l.href === "/" + segment)?.label ||
    "Dashboard";
  const unread =
    data.profile.prefs.notificationsRead.slice(0, 10) !== day() &&
    data.entries.some(
      (e) =>
        (data.profile.prefs.showTasks &&
          e.kind === "task" &&
          e.status !== "Done" &&
          e.date <= day()) ||
        (data.profile.prefs.business &&
          e.kind === "product" &&
          e.quantity <= Number(e.meta.threshold ?? 5)),
    );
  const railLink = (
    label: string,
    href: string,
    Icon: typeof LayoutDashboard,
    color = "",
  ) => (
    <Link
      key={href}
      title={label}
      href={
        href === "/assistant" && segment !== "assistant"
          ? "/assistant?scope=" +
            (["business"].includes(segment)
              ? "business"
              : segment === "learn"
                ? "learning"
                : "personal")
          : href
      }
      className={"rail-link " + (active(href) ? "active" : "")}
      aria-current={active(href) ? "page" : undefined}
    >
      <Icon
        size={17}
        strokeWidth={1.65}
        className={color ? "text-" + color : ""}
      />
      <span>{label}</span>
      {active(href) && <i />}
    </Link>
  );
  return (
    <NavigationFrame
      member
      title={title}
      search={() => open("Search workspace", <CommandPalette />)}
      switcher={
        <button
          className="platform-switcher"
          aria-label="Switch workspace"
          onClick={() => open("Switch workspace", <WorkspacePicker />)}
        >
          <span className="switcher-mark">
            <Layers3 size={18} />
          </span>
          <span className="switcher-copy">
            <strong>{data.profile.organization}</strong>
            <small>Private workspace</small>
          </span>
          <ChevronsUpDown size={13} />
        </button>
      }
      navigation={
        <>
          <div className="rail-section">
            <p>WORKSPACE</p>
            {mainNav.map((n) => railLink(n.label, n.href, n.icon))}
          </div>
          <div className="rail-section">
            <p>ECOSYSTEM</p>
            {productNav.map((n) => railLink(n.label, n.href, n.icon, n.color))}
            {railLink("Automations", "/automations", Workflow)}
          </div>
          <div className="rail-section">
            <p>MANAGE</p>
            {railLink("Settings", "/settings", Settings2)}
            {railLink("Plan & usage", "/billing", Gem)}
            {data.profile.role === "admin" &&
              railLink("Administration", "/admin", Shield)}
          </div>
        </>
      }
      bottom={
        <>
          <Link className="rail-link" title="Platform overview" href="/home">
            <Layers3 size={16} />
            <span>Platform overview</span>
            <ArrowUpRight size={11} className="rail-external" />
          </Link>
          <button
            className="rail-link"
            title="Help & support"
            onClick={() => open("Help & support", <Help />)}
          >
            <CircleHelp size={16} />
            <span>Help & support</span>
          </button>
        </>
      }
      identity={
        <button
          className="rail-scope member-identity"
          title="Your account"
          onClick={() => open("Your account", <AccountMenu />)}
        >
          <Avatar size={32} />
          <div>
            <strong>{data.profile.name}</strong>
            <small>
              {data.profile.plan === "free"
                ? "Free plan"
                : data.profile.plan + " plan"}
            </small>
          </div>
          <ChevronsUpDown size={13} />
        </button>
      }
      account={
        <>
          <button
            className="icon-button notification-button"
            aria-label="View notifications"
            onClick={() => open("Notifications", <Notifications />)}
          >
            <Bell size={17} />
            {unread && <i />}
          </button>
          <button
            className="header-avatar"
            aria-label="Open account menu"
            onClick={() => open("Your account", <AccountMenu />)}
          >
            <Avatar size={29} />
            <ChevronDown size={12} />
          </button>
        </>
      }
    >
      {children}
    </NavigationFrame>
  );
}
