import type { ReactNode } from "react";

const icons = {
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.3"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.3"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.3"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.3"/></>,
  wallet: <><path d="M20 8V6.5A2.5 2.5 0 0 0 17.5 4H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7"/><path d="M21 13h-4a2 2 0 0 0 0 4h4"/></>,
  analysis: <><path d="M4 19V5m0 14h16M8 14l4-4 3 2 5-6"/><path d="M16 6h4v4"/></>,
  trades: <><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/></>,
  flows: <><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="9" r="2"/><path d="M6 7v10m0-4h8a4 4 0 0 0 4-2"/></>,
  settings: <><path d="M10 3h4l.6 2.4 2 .8 2.1-1.2 2.8 2.8-1.2 2.1.8 2 .4.1v3.9l-2.4.6-.8 2 1.2 2.1"/><path d="m18.7 19-2.1-1.2-2 .8L14 21h-4l-.6-2.4-2-.8-2.1 1.2-2.8-2.8 1.2-2.1-.8-2-2.4-.6V9.6l2.4-.6.8-2-1.2-2.1L5.3 2l2.1 1.2 2-.8" transform="translate(1 1) scale(.93)"/><circle cx="12" cy="12" r="3"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  moon: <path d="M20.9 14.2A9 9 0 0 1 9.8 3.1a9 9 0 1 0 11.1 11.1Z"/>,
  system: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  chevron: <path d="m9 6 6 6-6 6"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  activity: <path d="M3 12h4l3-7 4 14 3-7h4"/>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  alert: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5m0 4h.01"/></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
}

export function OrbitMark() {
  return (
    <span className="orbit-mark" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
        <circle cx="14" cy="14" r="6.25" stroke="currentColor" strokeWidth="1.55" />
        <ellipse cx="14" cy="14" rx="11" ry="4.3" transform="rotate(-36 14 14)" stroke="currentColor" strokeWidth="1.55" />
        <circle cx="22" cy="7.5" r="2.15" fill="#e1d7ff" />
      </svg>
    </span>
  );
}

export function ExchangeMark({ id }: { id: string }) {
  return (
    <span className="exchange-mark" data-exchange={id} aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        {id === "kraken" ? (
          <path d="M3 14.4a9 9 0 0 1 18 0v3.1a1.2 1.2 0 0 1-2.4 0v-2a1.1 1.1 0 0 0-2.2 0v2a1.2 1.2 0 0 1-2.4 0v-2a1.1 1.1 0 0 0-2.2 0v2a1.2 1.2 0 0 1-2.4 0v-2a1.1 1.1 0 0 0-2.2 0v2a1.2 1.2 0 0 1-2.4 0v-2.3a.9.9 0 0 0-1.8-.2z" fill="currentColor" />
        ) : id === "bitvavo" ? (
          <path d="M4.5 6.5h5.1l3 5.2 3.1-5.2h4l-7.1 12z" fill="currentColor" />
        ) : id === "okx" ? (
          <path d="M4 4h5v5H4zm11 0h5v5h-5zM9.5 9.5h5v5h-5zM4 15h5v5H4zm11 0h5v5h-5z" fill="currentColor" />
        ) : (
          <path d="M4 9h15m-4-4 4 4-4 4m5 2H5m4-4-4 4 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </span>
  );
}
