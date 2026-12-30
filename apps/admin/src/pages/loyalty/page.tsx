/**
 * Admin â€” Loyalty
 * Manage earn rules, look up customer loyalty accounts, and manually credit/debit store credit.
 * Visible to: super_admin, country_manager, store_manager
 */
import { useState } from "react";
import { Search, Plus, ChevronDown, AlertTriangle, Star } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminEarnRules,
  useLoyaltyAccountLookup,
  useStoreCreditActions,
} from "@labi/shared/hooks/use-api-v2.ts";
import { loyalty as loyaltyApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@labi/shared/components/ui/tabs.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type EarnRuleDoc = {
  _id?: string;
  event?: string;
  pointsPerUnit?: number;
  isActive?: boolean;
};

type LoyaltyAccountDoc = {
  _id?: string;
  customerId?: string;
  points?: number;
  lifetimePoints?: number;
};

// â”€â”€ Earn Rules Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function EarnRulesTab() {
  const { isRegionalManager } = useRbac();
  const qc = useQueryClient();
  const { data: rules, isLoading } = useAdminEarnRules();
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ event: "order_placed", pointsPerUnit: "10" });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await loyaltyApi.createEarnRule({
        triggerEvent: form.event as "order_placed" | "referral_completed",
        pointsPerMinorUnit: parseInt(form.pointsPerUnit, 10),
        isActive: true,
      });
      toast.success("Earn rule created");
      setPanelOpen(false);
      void qc.invalidateQueries({ queryKey: ["v2-admin-earn-rules"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    } finally {
      setSaving(false);
    }
  };

  const list = (rules ?? []) as EarnRuleDoc[];

  return (
    <div className="space-y-4">
      {isRegionalManager && (
        <div className="flex justify-end">
          <button
            onClick={() => setPanelOpen(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
            style={FONT_SANS}
          >
            <Plus size={13} /> New Rule
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-3 py-8 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading…
          </span>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <Star size={28} />
          <p className="text-sm" style={FONT_SANS}>
            No earn rules configured yet.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead style={FONT_SANS}>Event</TableHead>
                <TableHead style={FONT_SANS}>Points per Unit</TableHead>
                <TableHead style={FONT_SANS}>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((r) => (
                <TableRow key={r._id ?? ""}>
                  <TableCell className="text-sm" style={FONT_SANS}>
                    {r.event?.replace(/_/g, " ")}
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-primary" style={FONT_SANS}>
                    {r.pointsPerUnit} pts
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 font-semibold ${r.isActive ? "text-emerald-400 bg-emerald-400/10" : "text-muted-foreground bg-muted/60"}`}
                      style={FONT_SANS}
                    >
                      {r.isActive ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AnimatePresence>
        {panelOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={() => setPanelOpen(false)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-background border-l border-border z-50 overflow-y-auto"
            >
              <div className="p-8 space-y-6">
                <div>
                  <p
                    className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1"
                    style={FONT_SANS}
                  >
                    New Earn Rule
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    Create Earn Rule
                  </h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Trigger Event
                    </label>
                    <div className="relative">
                      <select
                        value={form.event}
                        onChange={(e) => setForm((p) => ({ ...p, event: e.target.value }))}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="order_placed">Order Placed</option>
                        <option value="order_delivered">Order Delivered</option>
                        <option value="referral_signup">Referral Signup</option>
                        <option value="product_review">Product Review</option>
                      </select>
                      <ChevronDown
                        size={12}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Points Per Unit (e.g. per â‚¦100 spent)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={form.pointsPerUnit}
                      onChange={(e) => setForm((p) => ({ ...p, pointsPerUnit: e.target.value }))}
                      placeholder="10"
                      className="checkout-input w-full text-sm"
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {saving ? <Spinner className="size-4" /> : null} Create Rule
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelOpen(false)}
                      className="px-6 py-3 border border-border text-xs tracking-[0.15em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      style={FONT_SANS}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// â”€â”€ Customer Lookup Tab â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CustomerLookupTab() {
  const [customerId, setCustomerId] = useState("");
  const [searchId, setSearchId] = useState("");
  const { data: account, isLoading } = useLoyaltyAccountLookup(searchId || null);
  const storeCreditMutation = useStoreCreditActions();

  const handleCredit = () => {
    const amount = window.prompt("Credit amount (minor units):");
    if (!amount) return;
    storeCreditMutation.mutate(
      {
        action: "credit",
        customerId: searchId,
        dto: {
          amountMinorUnits: parseInt(amount, 10),
          currency: "NGN",
          reason: "Manual admin credit",
        },
      },
      {
        onSuccess: () => toast.success("Store credit applied"),
        onError: (e: unknown) => toast.error((e as Error).message ?? "Failed"),
      },
    );
  };

  const acc = account as LoyaltyAccountDoc | null | undefined;

  return (
    <div className="space-y-6">
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <input
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setSearchId(customerId.trim())}
            placeholder="Customer IDâ€¦"
            className="checkout-input pl-9 w-full text-xs"
            style={FONT_SANS}
          />
        </div>
        <button
          onClick={() => setSearchId(customerId.trim())}
          className="bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
          style={FONT_SANS}
        >
          Look Up
        </button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-3 py-8 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loadingâ€¦
          </span>
        </div>
      )}

      {acc && (
        <div className="bg-card border border-border p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p
                className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground mb-1"
                style={FONT_SANS}
              >
                Points Balance
              </p>
              <p className="text-2xl font-semibold text-primary" style={FONT_SANS}>
                {(acc.points ?? 0).toLocaleString()}
              </p>
            </div>
            <div>
              <p
                className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground mb-1"
                style={FONT_SANS}
              >
                Lifetime Points
              </p>
              <p className="text-2xl font-semibold text-foreground" style={FONT_SANS}>
                {(acc.lifetimePoints ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
          <button
            onClick={handleCredit}
            className="flex items-center gap-2 bg-primary/10 text-primary border border-primary/30 px-4 py-2 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/20 transition-colors cursor-pointer"
            style={FONT_SANS}
          >
            <Plus size={12} /> Manual Store Credit
          </button>
        </div>
      )}

      {searchId && !isLoading && !acc && (
        <p className="text-muted-foreground text-sm" style={FONT_SANS}>
          No loyalty account found for this customer ID.
        </p>
      )}
    </div>
  );
}

// â”€â”€ Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export default function AdminLoyaltyPage() {
  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader title="Loyalty" description="Earn rules and customer points" />
      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules" style={FONT_SANS}>
            Earn Rules
          </TabsTrigger>
          <TabsTrigger value="lookup" style={FONT_SANS}>
            Customer Lookup
          </TabsTrigger>
        </TabsList>
        <TabsContent value="rules" className="mt-6">
          <EarnRulesTab />
        </TabsContent>
        <TabsContent value="lookup" className="mt-6">
          <CustomerLookupTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
