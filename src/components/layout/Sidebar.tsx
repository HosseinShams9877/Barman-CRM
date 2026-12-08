"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useUrlHash } from "@core/utils/useUrlHash";
import { ROLE_LABELS } from "@core/permissions";
import { featureForRoute } from "@core/permissions/features";
import { Icon } from "@components/ui/Icon";
import { PANEL_NAVIGATION, panelHome, visibleEntries, type NavGroup } from "./panelNavigation";

export type SidebarProps = { open: boolean; onClose: () => void; inline?: boolean };

function readMenuState(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveMenuState(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // The menu is still usable when browser storage is unavailable.
  }
}

type GroupProps = {
  group: NavGroup;
  menuKey: string;
  current: (href: string) => boolean;
  onClose: () => void;
  management: boolean;
};

function containsCurrent(group: NavGroup, current: GroupProps["current"]): boolean {
  return group.entries.some((entry) =>
    "href" in entry ? current(entry.href) : containsCurrent(entry, current),
  );
}

function MenuGroup({ group, menuKey, current, onClose, management }: GroupProps) {
  const details = useRef<HTMLDetailsElement>(null);
  const disclosureKey = group.disclosure ? menuKey + ":" + group.disclosure.id : null;
  const active = containsCurrent(group, current);

  useLayoutEffect(() => {
    if (details.current && disclosureKey) {
      details.current.open = active || readMenuState(disclosureKey) === "open";
    }
  }, [active, disclosureKey]);

  const entries = group.entries.map((entry) =>
    "href" in entry ? (
      <Link
        key={entry.href}
        href={entry.href}
        className="side-link"
        aria-current={current(entry.href) ? "page" : undefined}
        onClick={onClose}
      >
        {entry.icon && <Icon name={entry.icon} />}
        <span>{entry.label}</span>
      </Link>
    ) : (
      <MenuGroup
        key={entry.disclosure?.id ?? entry.caption}
        group={entry}
        menuKey={menuKey}
        current={current}
        onClose={onClose}
        management={management}
      />
    ),
  );

  if (group.disclosure && disclosureKey) {
    return (
      <details
        ref={details}
        className={"side-disclosure" + (group.disclosure.id === "accounting" ? " accounting-nav" : group.disclosure.id === "checks" ? " check-nav" : "")}
        onToggle={(event) =>
          saveMenuState(disclosureKey, event.currentTarget.open ? "open" : "closed")
        }
      >
        <summary className="side-link">
          {group.disclosure.icon && <Icon name={group.disclosure.icon} />}
          <span>{group.disclosure.label}</span>
          {!management && <Icon name="down" size="icon-xs" />}
        </summary>
        <div className="side-group">{entries}</div>
      </details>
    );
  }

  return (
    <div className="side-group">
      {group.caption ? <p className="side-cap">{group.caption}</p> : null}
      {entries}
    </div>
  );
}

export function Sidebar({ open, onClose, inline = false }: SidebarProps) {
  const me = useMeQuery();
  const pathname = usePathname();
  const search = useSearchParams();
  const hash = useUrlHash();
  const nav = useRef<HTMLElement>(null);
  const restoredMenu = useRef<string | null>(null);
  const role = me.data?.roles[0];
  const menuKey = role && me.data ? `barman.panel-menu:${me.data.id}:${role}` : null;
  const permissions = new Set(me.data?.permissions ?? []);
  const panelFeatures = me.data?.panelFeatures;
  const isVisible = (href: string) => {
    const feature = featureForRoute(href.split(/[?#]/, 1)[0] ?? "", role);
    return !feature || !panelFeatures || panelFeatures.includes(feature);
  };
  const groups = role
    ? PANEL_NAVIGATION[role].map((group) => visibleEntries(group, permissions, isVisible))
    : [];
  const searchKey = search.toString();

  useLayoutEffect(() => {
    const element = nav.current;
    if (!menuKey || !element || !window.matchMedia?.("(min-width: 768px)").matches) return;
    if (restoredMenu.current !== menuKey) {
      element.scrollTop = Number(readMenuState(menuKey)) || 0;
      restoredMenu.current = menuKey;
    }
    const active = element.querySelector('[aria-current="page"]');
    if (!active) return;
    const bounds = element.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < bounds.top) element.scrollTop -= bounds.top - item.top;
    if (item.bottom > bounds.bottom) element.scrollTop += item.bottom - bounds.bottom;
  }, [menuKey, pathname, searchKey, hash]);

  function isCurrent(href: string): boolean {
    const url = new URL(href, "http://barman.local");
    const currentPath = pathname === "/admin" ? "/admin/products" : pathname;
    if (currentPath !== url.pathname) return false;
    if (url.hash) return hash === url.hash || (!hash && href === "/finance#rec");
    if (url.search) return [...url.searchParams].every(([key, value]) => search.get(key) === value);
    const viewHasTabs = ["/finance/expenses", "/admin/catalog", "/production/desk", "/stock/intake/depot"].includes(currentPath);
    return (viewHasTabs || !hash) && !["bucket", "task", "status", "new"].some((key) => search.has(key));
  }

  return (
    <aside
      id="app-sidebar"
      className="sidebar"
      data-open={open ? "true" : "false"}
      data-role={role}
      aria-label="منوی پنل"
    >
      <div className="sidebar-top">
        <Link className="side-brand" href={panelHome(role)} onClick={onClose}>
          <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <path
              fill="currentColor"
              d="M3 21c0-3 2-5 5-6l7-2 2-7a5 5 0 0 1 5-4h3a5 5 0 0 1 5 5v3c0 3-2 5-5 6l-7 2-2 7a6 6 0 0 1-6 5H8a5 5 0 0 1-5-5Zm19 0 6-2a1 1 0 0 1 1 1l-2 5a6 6 0 0 1-5 4h-3a1 1 0 0 1-1-1l1-4a4 4 0 0 1 3-3Z"
            />
          </svg>
          بارمان
        </Link>
        {!inline &&
        <button type="button" className="sidebar-close" aria-label="بستن منو" onClick={onClose}>
          <Icon name="x" size="icon-sm" />
        </button>}
      </div>

      <nav
        ref={nav}
        className="side-nav"
        aria-label="صفحات"
        onScroll={(event) => {
          if (menuKey && window.matchMedia?.("(min-width: 768px)").matches) {
            saveMenuState(menuKey, String(event.currentTarget.scrollTop));
          }
        }}
      >
        {menuKey
          ? groups
              .filter((group) => group.entries.length > 0)
              .map((group, index) => (
                <MenuGroup
                  key={group.disclosure?.id ?? group.caption ?? index}
                  group={group}
                  current={isCurrent}
                  onClose={onClose}
                  menuKey={menuKey}
                  management={role === "management" || role === "finance"}
                />
              ))
          : null}
        {(inline || role === "management" || role === "finance") && <Link className="side-link home-link" href="/" onClick={onClose}>
          <Icon name="back" /><span>بازگشت به منوی اصلی</span>
        </Link>}
      </nav>

      {role ? (
        <div className="side-foot">
          {me.data?.name} · {ROLE_LABELS[role]}
        </div>
      ) : null}
    </aside>
  );
}
