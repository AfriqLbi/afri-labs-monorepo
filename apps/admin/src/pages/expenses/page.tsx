/**
 * Admin — Expenses
 */
import { useState } from "react";
import { Plus, ChevronDown, Check, X, AlertTriangle, Receipt } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAdminExpenses } from "@labi/shared/hooks/use-api-v2.ts";
import { useAdminCountries, useAdminStores } from "@labi/shared/hooks/use-api.ts";
import { accounting as accountingApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { AdminTableSkeleton } from "@labi/shared/components/ui/skeleton.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type ExpenseDoc = {
  _id?: string;
  description?: string;
  amountMinorUnits?: number;
  currency?: string;
  status?: string;
  createdAt?: string;
};

const STATUS_COLORS: Record<string, string> = {
  draft: "text-muted-foreground bg-muted/60",
  submitted: "text-yellow-400 bg-yellow-400/10",
  approved: "text-emerald-400 bg-emerald-400/10",
  rejected: "text-destructive bg-destructive/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminExpensesPage() {
  const { canManageFinance } = useRbac();
  const qc = useQueryClient();
  const { data: expenses, isLoading, isError } = useAdminExpenses();
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expenseCountryId, setExpenseCountryId] = useState("");
  const { data: countries } = useAdminCountries();
  const { data: stores } = useAdminStores(expenseCountryId || undefined);
  const [form, setForm] = useState({
    description: "",
    amountMinorUnits: "",
    currency: "NGN",
    storeId: "",
  });

  const handleAction = async (id: string, action: "submit" | "approve" | "reject") => {
    try {
      if (action === "submit") await accountingApi.submitExpense(id);
      else if (action === "approve") await accountingApi.approveExpense(id);
      else await accountingApi.rejectExpense(id, "Rejected by admin");
      toast.success(`Expense ${action}d`);
      void qc.invalidateQueries({ queryKey: ["v2-admin-expenses"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await accountingApi.createExpense({
        description: form.description,
        currency: form.currency,
        storeId: form.storeId || "",
        countryId: "",
        category: "general",
        amount: parseInt(form.amountMinorUnits, 10),
      });
      toast.success("Expense created");
      setPanelOpen(false);
      setForm({ description: "", amountMinorUnits: "", currency: "NGN", storeId: "" });
      void qc.invalidateQueries({ queryKey: ["v2-admin-expenses"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Could not create expense");
    } finally {
      setSaving(false);
    }
  };

  const list = (expenses ?? []) as ExpenseDoc[];

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Expenses"
        description="Staff expense claims and approvals"
        action={
          <button
            onClick={() => setPanelOpen(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer"
            style={FONT_SANS}
          >
            <Plus size={13} /> New Expense
          </button>
        }
      />

      {isLoading ? (
        <AdminTableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <AlertTriangle size={28} className="text-destructive" />
          <p className="text-sm" style={FONT_SANS}>
            Could not load expenses.
          </p>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <Receipt size={28} />
          <p className="text-sm" style={FONT_SANS}>
            No expenses logged yet.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead style={FONT_SANS}>Description</TableHead>
                <TableHead style={FONT_SANS}>Amount</TableHead>
                <TableHead style={FONT_SANS}>Status</TableHead>
                <TableHead style={FONT_SANS}>Date</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((ex) => {
                const id = ex._id ?? "";
                return (
                  <TableRow key={id}>
                    <TableCell
                      style={FONT_SERIF}
                      className="text-sm whitespace-normal max-w-[240px] break-words"
                    >
                      {ex.description}
                    </TableCell>
                    <TableCell className="text-sm font-semibold text-primary" style={FONT_SANS}>
                      {formatPrice(ex.amountMinorUnits ?? 0)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[ex.status ?? "draft"] ?? ""}`}
                        style={FONT_SANS}
                      >
                        {ex.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {ex.createdAt ? fmtDate(ex.createdAt) : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        {ex.status === "draft" && (
                          <button
                            onClick={() => handleAction(id, "submit")}
                            className="text-[10px] uppercase text-blue-400 hover:underline cursor-pointer"
                            style={FONT_SANS}
                          >
                            Submit
                          </button>
                        )}
                        {canManageFinance && ex.status === "submitted" && (
                          <>
                            <button
                              onClick={() => handleAction(id, "approve")}
                              className="flex items-center gap-1 text-[10px] uppercase text-emerald-400 hover:underline cursor-pointer"
                              style={FONT_SANS}
                            >
                              <Check size={10} /> Approve
                            </button>
                            <button
                              onClick={() => handleAction(id, "reject")}
                              className="flex items-center gap-1 text-[10px] uppercase text-destructive hover:underline cursor-pointer"
                              style={FONT_SANS}
                            >
                              <X size={10} /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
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
                    New Expense
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    Log Expense
                  </h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Description
                    </label>
                    <input
                      required
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Office supplies"
                      className="checkout-input w-full text-sm"
                    />
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Amount (minor units, e.g. 500000 = ₦5,000)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={form.amountMinorUnits}
                      onChange={(e) => setForm((p) => ({ ...p, amountMinorUnits: e.target.value }))}
                      placeholder="500000"
                      className="checkout-input w-full text-sm"
                    />
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Country
                    </label>
                    <div className="relative">
                      <select
                        value={expenseCountryId}
                        onChange={(e) => {
                          setExpenseCountryId(e.target.value);
                          setForm((p) => ({ ...p, storeId: "" }));
                        }}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="">Select country…</option>
                        {(countries ?? []).map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}
                          </option>
                        ))}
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
                      Store (optional)
                    </label>
                    <div className="relative">
                      <select
                        value={form.storeId}
                        onChange={(e) => setForm((p) => ({ ...p, storeId: e.target.value }))}
                        disabled={!expenseCountryId}
                        className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                      >
                        <option value="">All stores in country</option>
                        {(stores ?? []).map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.name}
                          </option>
                        ))}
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
                      Currency
                    </label>
                    <div className="relative">
                      <select
                        value={form.currency}
                        onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        {["NGN", "GHS", "KES", "ZAR", "USD", "GBP"].map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={12}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                    </div>
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {saving ? "Saving…" : "Log Expense"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelOpen(false)}
                      className="px-6 py-3 border border-border text-xs uppercase text-muted-foreground cursor-pointer"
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
