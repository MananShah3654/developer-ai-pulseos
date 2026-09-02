'use client';

import { Building2, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly exact?: boolean;
}

/**
 * Role-aware navigation (§46).
 *
 * The items are computed server-side from the caller's permissions, not from
 * their role name, so a role gaining a permission gains the nav entry without
 * anyone editing this list. Hiding a link is presentation only - every route
 * behind it authorizes independently.
 */
export function OrgNav({
  organizationName,
  items,
  roleLabel,
}: {
  organizationName: string;
  items: readonly NavItem[];
  roleLabel: string;
}) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/50 bg-slate-950/80 text-slate-50 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-6 py-4 text-sm">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-3 py-2"
        >
          <span className="rounded-full bg-sky-500/20 p-2 text-sky-200">
            <Building2 className="size-4" />
          </span>
          <span className="flex flex-col">
            <span className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
              PulseOS
            </span>
            <span className="font-medium">{organizationName}</span>
          </span>
        </Link>

        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-full px-3 py-2 transition ${
              isActive(pathname, item)
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {item.label}
          </Link>
        ))}

        <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-300">
          <ChevronRight className="size-3" />
          {roleLabel}
        </span>
      </nav>
    </header>
  );
}

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
