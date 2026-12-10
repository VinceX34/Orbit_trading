import type { ReactNode } from "react";
import Link from "next/link";
import { Icon, type IconName } from "@/components/orbit-icons";

export function PageTitle({ title, lede, eyebrow, aside }: { title: string; lede?: string; eyebrow?: string; aside?: ReactNode }) {
  return (
    <div className="page-title">
      <div>
        {eyebrow ? <p className="page-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {lede ? <p className="page-lede">{lede}</p> : null}
      </div>
      {aside}
    </div>
  );
}

export function Panel({ title, href, linkLabel, icon, children }: { title: string; href?: string; linkLabel?: string; icon?: IconName; children: ReactNode }) {
  return (
    <section className="surface">
      <header className="panel-header">
        <div className="flex items-center gap-2.5">
          {icon ? <span className="panel-heading-icon"><Icon name={icon} size={17} /></span> : null}
          <h2 className="panel-title">{title}</h2>
        </div>
        {href ? (
          <Link href={href} className="inline-link">
            {linkLabel || `View ${title.toLowerCase()}`} <Icon name="arrow" size={15} />
          </Link>
        ) : null}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function DataTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="data-table">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

export function Pill({ children, tone = "neutral", dot = false }: { children: ReactNode; tone?: "positive" | "negative" | "accent" | "neutral"; dot?: boolean }) {
  return <span className={`pill pill-${tone}${dot ? " pill-dot" : ""}`}>{children}</span>;
}

export function sideClass(side: string | null): string {
  if (side === "long" || side === "buy") return "text-up";
  if (side === "short" || side === "sell") return "text-down";
  return "text-muted";
}

export function Switch({ on, disabled, label, onClick }: { on: boolean; disabled?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flow-switch"
    >
      <span aria-hidden="true" />
    </button>
  );
}
