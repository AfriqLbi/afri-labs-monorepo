import { AdminAuthProvider } from "@labi/shared/components/providers/auth";
import { QueryClientProvider } from "@labi/shared/components/providers/query-client";
import { StoreScopeProvider } from "@labi/shared/components/providers/scope";
import { CurrencyProvider } from "@labi/shared/components/providers/currency";
import { TooltipProvider } from "@labi/shared/components/ui/tooltip";
import { Toaster } from "@labi/shared/components/ui/sonner";

export function AdminProviders({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <QueryClientProvider>
        <StoreScopeProvider>
          <CurrencyProvider>
            <TooltipProvider>
              <Toaster />
              {children}
            </TooltipProvider>
          </CurrencyProvider>
        </StoreScopeProvider>
      </QueryClientProvider>
    </AdminAuthProvider>
  );
}
