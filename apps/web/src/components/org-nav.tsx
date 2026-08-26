import Link from 'next/link';

export interface NavItem {
  readonly href: string;
  readonly label: string;
}

/**
 * Role-aware navigation (§46).
 *
 * The items are computed server-side from the caller's permissions, not from
 * their role name, so a role gaining a permission gains the nav entry without
 * anyone editing this list. Hiding a link is presentation only — every route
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
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 text-sm">
        <span className="font-medium">{organizationName}</span>

        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="text-muted-foreground hover:text-foreground"
          >
            {item.label}
          </Link>
        ))}

        <span className="text-muted-foreground ml-auto text-xs uppercase tracking-wide">
          {roleLabel}
        </span>
      </nav>
    </header>
  );
}
