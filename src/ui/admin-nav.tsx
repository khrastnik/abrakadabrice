"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  pregled: <path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z" />,
  ustvari: <path d="M12 5v14M5 12h14" />,
  pravljice: <path d="M5 4h10l4 4v12H5z M15 4v4h4M8 12h8M8 16h6" />,
  studio: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </>
  ),
  druzine: (
    <path d="M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14.5c1.6.7 2.6 2.3 3 4.5" />
  ),
  dostava: <path d="M4 12l16-8-6 16-2-6z" />,
  svetovi: (
    <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM4 12h16M12 4c2.5 2.4 3.6 5 3.6 8s-1.1 5.6-3.6 8c-2.5-2.4-3.6-5-3.6-8S9.5 6.4 12 4z" />
  ),
  nastavitve: (
    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.4-1.4.2-2-3-1-1 2h-2l-1-2-3 1 .2 2L5.6 7.2l-2-.2-1 3 2 1v2l-2 1 1 3 2-.2 1.4 1.4-.2 2 3 1 1-2h2l1 2 3-1-.2-2 1.4-1.4 2 .2 1-3-2-1z" />
  ),
};

const ITEMS = [
  { href: "/admin", label: "Pregled", icon: "pregled", exact: true },
  { href: "/admin/ustvari", label: "Ustvari pravljico", icon: "ustvari" },
  { href: "/admin/pravljice", label: "Pravljice", icon: "pravljice", badge: "review" },
  { href: "/admin/studio", label: "Studio", icon: "studio" },
  { href: "/admin/druzine", label: "Družine", icon: "druzine", soon: true },
  { href: "/admin/dostava", label: "Dostava", icon: "dostava", soon: true },
  { href: "/admin/svetovi", label: "Svetovi", icon: "svetovi" },
  { href: "/admin/nastavitve", label: "Nastavitve", icon: "nastavitve" },
] as const;

export function AdminNav({ reviewCount }: { reviewCount: number }) {
  const path = usePathname();
  return (
    <nav
      aria-label="Glavna navigacija"
      className="adm-nav"
      style={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      {ITEMS.map((it) => {
        const active = "exact" in it && it.exact ? path === it.href : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              {ICONS[it.icon]}
            </svg>
            {it.label}
            {"badge" in it && reviewCount > 0 ? <span className="count">{reviewCount}</span> : null}
            {"soon" in it ? <span className="soon">kmalu</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
