import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import AdminSidebar from "./_components/AdminSidebar.tsx";
import { ApiErrorBoundary } from "@/components/ApiErrorBoundary.tsx";
import { useAdminAuth } from "@labi/shared/hooks/use-auth.ts";
import { Button } from "@labi/shared/components/ui/button.tsx";

export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout } = useAdminAuth();

  // The drawer records the route it was opened on. As soon as the route
  // changes (a nav item was tapped), `open` derives to false — no effect
  // and no setState-on-navigation needed to close it.
  const [navPath, setNavPath] = useState<string | null>(null);
  const open = navPath !== null && navPath === pathname;

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const closeNav = useCallback(() => setNavPath(null), []);
  const openNav = useCallback(() => setNavPath(pathname), [pathname]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      /* local session is cleared either way */
    }
    navigate("/login", { replace: true });
  };

  // While the drawer is open: close it on Escape, trap focus inside it, and
  // lock background scrolling. If the viewport crosses into the desktop lg
  // breakpoint while the drawer is open, close it so the scroll lock is
  // always released instead of stranding a hidden drawer state.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const drawer = drawerRef.current;
    drawer?.focus();
    // Capture the trigger now: the ref may be reassigned before cleanup runs.
    const trigger = triggerRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeNav();
        return;
      }
      if (e.key === "Tab" && drawer) {
        const focusables = drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onDesktopBreakpoint = (e: MediaQueryListEvent) => {
      if (e.matches) closeNav();
    };
    const desktop = window.matchMedia("(min-width: 1024px)");

    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onDesktopBreakpoint);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onDesktopBreakpoint);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [open, closeNav]);

  return (
    <div className="flex min-h-screen bg-background">
      {/* ── Desktop sidebar — always visible ≥ lg ── */}
      <div className="hidden lg:block shrink-0">
        <AdminSidebar onNavigate={() => {}} />
      </div>

      {/* ── Mobile navigation drawer (hamburger) ── */}
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/70 lg:hidden"
            aria-hidden="true"
            onClick={closeNav}
          />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            id="admin-mobile-nav"
            tabIndex={-1}
            className="fixed inset-y-0 left-0 z-50 lg:hidden flex bg-sidebar shadow-lg outline-none"
          >
            <AdminSidebar onNavigate={closeNav} />
            <button
              type="button"
              aria-label="Close menu"
              onClick={closeNav}
              className="w-10 shrink-0 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
              style={{ fontFamily: "'Montserrat', sans-serif" }}
            >
              <X size={16} />
            </button>
          </div>
        </>
      )}

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <div className="lg:hidden flex items-center gap-4 px-4 py-3 border-b border-border bg-sidebar shrink-0">
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="admin-mobile-nav"
            onClick={openNav}
            className="text-muted-foreground hover:text-primary active:bg-muted/60"
          >
            <Menu size={20} />
          </Button>

          <p
            className="text-lg font-bold tracking-[0.25em] text-primary"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            LABI
          </p>
          <span
            className="text-[9px] tracking-[0.25em] uppercase text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Admin
          </span>

          <Button
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            onClick={handleLogout}
            className="ml-auto text-muted-foreground hover:text-destructive active:bg-muted/60"
          >
            <LogOut size={18} />
          </Button>
        </div>

        <main className="flex-1 overflow-y-auto">
          <ApiErrorBoundary label="Admin Page">
            <Outlet />
          </ApiErrorBoundary>
        </main>
      </div>
    </div>
  );
}
