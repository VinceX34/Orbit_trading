"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { lock } from "@/app/login/actions";
import { useDesk } from "@/components/desk-provider";
import { Icon, OrbitMark, type IconName } from "@/components/orbit-icons";
import { ThemeControl } from "@/components/theme-control";

const links: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/positions", label: "Positions", icon: "wallet" },
  { href: "/trades", label: "Trade Log", icon: "trades" },
  { href: "/analysis", label: "Analysis", icon: "analysis" },
  { href: "/flows", label: "Flows", icon: "flows" },
  { href: "/agents", label: "Agents", icon: "layers" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

function active(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, refresh, refreshing, busyFlow, connectionError } = useDesk();
  const current = links.find((link) => active(pathname, link.href));

  return (
    <div className="desk-shell">
      <a href="#desk-content" className="skip-link">Skip to content</a>
      <aside className="desk-sidebar">
        <Link href="/" className="orbit-brand">
          <OrbitMark />
          <span>
            <span className="orbit-wordmark">orbit<span>.</span></span>
            <span className="orbit-brand-caption">Trading desk</span>
          </span>
        </Link>
        <nav className="desk-nav" aria-label="Workspace">
          <p className="desk-nav-caption">Workspace</p>
          {links.map((link) => {
            const on = active(pathname, link.href);
            return (
              <Link key={link.href} href={link.href} className="desk-nav-link" aria-current={on ? (pathname === link.href ? "page" : "location") : undefined}>
                <Icon name={link.icon} size={19} />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <form action={lock} className="desk-lock">
          <button type="submit" className="desk-nav-link" aria-label="Lock desk" title="Lock desk">
            <Icon name="lock" size={18} />
            <span>Lock desk</span>
          </button>
        </form>
      </aside>
      <div className="desk-workspace">
        <header className="desk-topbar">
          <div className="desk-topbar-inner">
            <div className="desk-breadcrumb">
              <span>Workspace</span>
              <Icon name="chevron" size={14} />
              <span>{current?.label}</span>
            </div>
            <div className="flex items-center gap-2">
              {pathname === "/agents" ? null : (
                <button type="button" className="desk-button" onClick={() => void refresh()} disabled={refreshing || Boolean(busyFlow)}>
                  {refreshing ? "Refreshing" : "Refresh"}
                </button>
              )}
              <ThemeControl compact />
            </div>
          </div>
        </header>
        <main id="desk-content" tabIndex={-1} className="desk-content">
          {pathname !== "/agents" && state?.error ? <p role="alert" className="desk-message desk-message-error"><Icon name="alert" size={18} />{state.error}</p> : null}
          {pathname !== "/agents" && state?.notice ? <p role="status" className="desk-message"><Icon name="alert" size={18} />{state.notice}</p> : null}
          {pathname !== "/agents" && state && !state.configured ? (
            <p className="desk-message"><Icon name="alert" size={18} />Missing in .env.local: {state.missing.join(", ")}.</p>
          ) : null}
          {pathname !== "/agents" && connectionError ? (
            <p role="status" className="desk-message"><Icon name="alert" size={18} />{connectionError}</p>
          ) : children}
        </main>
      </div>
    </div>
  );
}
