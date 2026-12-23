import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Menu } from "lucide-react";
import AdminSidebar from "./_components/AdminSidebar.tsx";
import { ApiErrorBoundary } from "@/components/ApiErrorBoundary.tsx";
import { Sheet, SheetContent, SheetTrigger } from "@labi/shared/components/ui/sheet.tsx";
import { Button } from "@labi/shared/components/ui/button.tsx";

export default function AdminLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background">
      {/* ── Desktop sidebar — always visible ≥ lg ── */}
      <div className="hidden lg:block shrink-0">
        <AdminSidebar onNavigate={() => {}} />
      </div>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <div className="lg:hidden flex items-center gap-4 px-4 py-3 border-b border-border bg-sidebar shrink-0">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open menu"
                className="text-muted-foreground hover:text-primary"
              >
                <Menu size={20} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-auto">
              <AdminSidebar onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>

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
