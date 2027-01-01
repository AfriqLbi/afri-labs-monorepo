import { useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { LogOut, Menu } from "lucide-react";
import AdminSidebar from "./_components/AdminSidebar.tsx";
import { ApiErrorBoundary } from "@/components/ApiErrorBoundary.tsx";
import { useAdminAuth } from "@labi/shared/hooks/use-auth.ts";
import { Button } from "@labi/shared/components/ui/button.tsx";
import { Sheet, SheetContent } from "@labi/shared/components/ui/sheet.tsx";

export default function AdminLayout() {
  const navigate = useNavigate();
  const { logout } = useAdminAuth();
  const [open, setOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      /* local session is cleared either way */
    }
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background">
      {/* ── Desktop sidebar — always visible ≥ lg ── */}
      <div className="hidden lg:flex shrink-0">
        <AdminSidebar onNavigate={() => {}} />
      </div>

      {/* ── Mobile / tablet navigation drawer ── */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="p-0 w-auto border-r-0">
          <AdminSidebar onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile / tablet top bar */}
        <div className="lg:hidden flex items-center gap-4 px-4 py-3 border-b border-border bg-sidebar shrink-0">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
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
