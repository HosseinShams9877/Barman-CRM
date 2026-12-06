"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { featureForRoute } from "@core/permissions/features";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

const adminPanelRoutes = new Set([
  "/admin/products", "/admin/materials", "/admin/bom", "/admin/suppliers",
  "/admin/users", "/admin/staff", "/admin/leadcols", "/admin/contact-roles",
  "/admin/sales-settings", "/admin/numbering", "/admin/product-settings",
]);

export type AppShellProps = {
  children: ReactNode;
};

/**
 * پوسته برنامه: نوار بالا + ستون کناری (کشویی زیر md) + محتوای اصلی.
 * وضعیت باز/بسته‌ی کشو در همین کامپوننت نگه‌داری می‌شود.
 * نشست در Navbar/Sidebar از طریق useMeQuery خوانده می‌شود (CD-09).
 */
export function AppShell({ children }: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const me = useMeQuery();
  const role = me.data?.roles[0];
  const catalogShell = (role === "admin" && adminPanelRoutes.has(pathname)) ||
    (role === "finance" && pathname === "/admin/staff");
  const feature = featureForRoute(pathname, role);
  const restricted = feature && me.data?.panelFeatures && !me.data.panelFeatures.includes(feature);
  const close = () => setDrawerOpen(false);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  if (pathname === "/login") return <>{children}</>;

  return (
    <div className="app-shell" data-catalog-shell={catalogShell || undefined}>
      {!catalogShell && <Navbar sidebarOpen={drawerOpen} onOpenSidebar={() => setDrawerOpen((open) => !open)} />}
      <div className="app-body">
        <Sidebar open={drawerOpen} onClose={close} onToggleInline={catalogShell ? () => setDrawerOpen((open) => !open) : undefined} />
        {drawerOpen && !catalogShell ? (
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="بستن منو"
            onClick={close}
          />
        ) : null}
        <main className={catalogShell ? "main-content workspace" : "main-content"} id="main-content">
          {restricted ? <p className="hint">شما به این بخش دسترسی ندارید.</p> : children}
        </main>
      </div>
    </div>
  );
}
