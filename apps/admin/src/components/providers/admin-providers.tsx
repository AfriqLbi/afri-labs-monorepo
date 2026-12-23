import { AdminAuthProvider } from "@labi/shared/components/providers/auth";
import { QueryClientProvider } from "@labi/shared/components/providers/query-client";
import { CurrencyProvider } from "@labi/shared/components/providers/currency";
import { TooltipProvider } from "@labi/shared/components/ui/tooltip";
import { Toaster } from "@labi/shared/components/ui/sonner";

export function AdminProviders({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <QueryClientProvider>
        <CurrencyProvider>
          <TooltipProvider>
            <Toaster />
            {children}
          </TooltipProvider>
        </CurrencyProvider>
      </QueryClientProvider>
    </AdminAuthProvider>
  );
}
