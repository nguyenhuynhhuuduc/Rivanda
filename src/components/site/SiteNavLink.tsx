"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function isActiveRoute(pathname: string, href: string): boolean {
  if (!pathname) return false;
  if (pathname === href) return true;
  if (href === "/") return false;
  return pathname.startsWith(`${href}/`);
}

export function SiteNavLink({
  href,
  label,
  mobile = false,
}: {
  href: string;
  label: string;
  mobile?: boolean;
}) {
  const pathname = usePathname() ?? "";
  const active = isActiveRoute(pathname, href);

  if (mobile) {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`block rounded-md px-3 py-2.5 text-sm transition hover:bg-card ${
          active ? "bg-card font-medium text-fg" : "text-fg/90"
        }`}
      >
        {label}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap text-sm transition hover:text-fg ${
        active ? "font-medium text-fg" : "text-muted"
      }`}
    >
      {label}
    </Link>
  );
}
