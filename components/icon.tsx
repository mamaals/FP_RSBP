import type { ReactNode } from "react";

const glyphs = {
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  fit: <path d="M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4"/>,
  reset: <><path d="M5 8a8 8 0 1 1-1 7m1-12v5h5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></>,
  fullscreen: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5m0-11 5 5m11-5-5 5m5 11-5-5M4 20l5-5"/>,
  minimize: <path d="M9 4v5H4m16 0h-5V4m0 16v-5h5m-16 0h5v5"/>,
  filter: <><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--control-fill, white)"/><circle cx="15" cy="17" r="2" fill="var(--control-fill, white)"/></>,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>,
  info: <><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-8h.01"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  arrow: <path d="M5 12h13m-5-5 5 5-5 5"/>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  graph: <><path d="m6 7 6 4m2 1 4-5m-5 7 4 4"/><circle cx="5" cy="6" r="2.2"/><circle cx="13" cy="12" r="2.2"/><circle cx="19" cy="5" r="2.2"/><circle cx="19" cy="20" r="2.2"/></>,
  message: <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H10l-4.5 4v-4H7.5A2.5 2.5 0 0 1 5 13.5z"/>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v16h5.5a2.5 2.5 0 0 1 2.5 2z"/></>,
  layers: <><path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5"/>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof glyphs;

export function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {glyphs[name]}
  </svg>;
}
