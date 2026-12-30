/**
 * Admin — Coupons
 * List, create and deactivate coupon codes.
 * Visible to: super_admin, country_manager
 */
import { useState } from "react";
import { Plus, ChevronDown, Tag, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAdminCoupons } from "@labi/shared/hooks/use-api-v2.ts";
import { coupons as couponsApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { formatPrice } from "@labi/shared/lib/products.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type CouponDoc = {
  _id?: string;
  code?: string;
  discountType?: string;
  value?: number;
  isActive?: boolean;
  usedCount?: number;
  maxUses?: number | null;
  expiresAt?: string | null;
};

function fmtDiscount(doc: CouponDoc): string {
  if (doc.discountType === "percent") return `${((doc.value ?? 0) / 100).toFixed(0)}% off`;
  if (doc.discountType === "fixed") return `${formatPrice(doc.value ?? 0)} off`;
  if (doc.discountType === "free_delivery") return "Free delivery";
  return String(doc.value ?? "");
}

export default function AdminCouponsPage() {
  const { canManageCoupons } = useRbac();
  const qc = useQueryClient();
  const { data: coupons, isLoading, isError } = useAdminCoupons();
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: "",
    discountType: "percent" as "percent" | "fixed" | "free_delivery",
    value: "",
    maxUses: "",
    expiresAt: "",
    companyId: import.meta.env.VITE_COMPANY_ID ?? "",
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await couponsApi.create({
        code: form.code.toUpperCase(),
        discountType: form.discountType,
        value: parseFloat(form.value) || 0,
        maxUses: form.maxUses ? parseInt(form.maxUses, 10) : undefined,
        expiresAt: form.expiresAt || undefined,
        companyId: form.companyId,
      });
      toast.success("Coupon created");
      setPanelOpen(false);
      void qc.invalidateQueries({ queryKey: ["v2-admin-coupons"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Could not create coupon");
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    try {
      await couponsApi.update(id, { isActive: false });
      toast.success("Coupon deactivated");
      void qc.invalidateQueries({ queryKey: ["v2-admin-coupons"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const list = (coupons ?? []) as CouponDoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Coupons"
        description="Discount codes and promotional pricing"
        action={
          canManageCoupons && (
            <button
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
              style={FONT_SANS}
            >
              <Plus size={13} /> New Coupon
            </button>
          )
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading…
          </span>
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load coupons.
          </span>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <Tag className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No coupons yet
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Create a discount code to run promotions.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Code
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Discount
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Uses
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Expires
                </TableHead>
                <TableHead
                  className="text-[9px] tracking-[0.2em] uppercase"
                  style={FONT_SANS}
                ></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => {
                const id = c._id ?? "";
                return (
                  <TableRow key={id}>
                    <TableCell className="py-4">
                      <p className="text-sm font-mono text-foreground tracking-wider">{c.code}</p>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-1.5 py-0.5 mt-1 inline-flex font-semibold ${c.isActive ? "text-emerald-400 bg-emerald-400/10" : "text-muted-foreground bg-muted/60"}`}
                        style={FONT_SANS}
                      >
                        {c.isActive ? "Active" : "Inactive"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-primary font-semibold" style={FONT_SANS}>
                        {fmtDiscount(c)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                        {c.usedCount ?? 0}
                        {c.maxUses ? ` / ${c.maxUses}` : ""}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                        {c.expiresAt
                          ? new Date(c.expiresAt).toLocaleDateString("en-NG", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "No expiry"}
                      </span>
                    </TableCell>
                    <TableCell>
                      {canManageCoupons && c.isActive && (
                        <button
                          onClick={() => handleDeactivate(id)}
                          className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                          style={FONT_SANS}
                        >
                          Deactivate
                        </button>
                      )}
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
                    New Coupon
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    Create Discount Code
                  </h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Code
                    </label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                      }
                      placeholder="SAVE20"
                      className="checkout-input w-full text-sm font-mono tracking-wider"
                    />
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Discount Type
                    </label>
                    <div className="relative">
                      <select
                        value={form.discountType}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            discountType: e.target.value as typeof form.discountType,
                          }))
                        }
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="percent">Percentage off</option>
                        <option value="fixed">Fixed amount off</option>
                        <option value="free_delivery">Free delivery</option>
                      </select>
                      <ChevronDown
                        size={12}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                    </div>
                  </div>
                  {form.discountType !== "free_delivery" && (
                    <div>
                      <label
                        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                        style={FONT_SANS}
                      >
                        {form.discountType === "percent"
                          ? "Percent (basis points, e.g. 2000 = 20%)"
                          : "Amount (minor units, e.g. 500000 = ₦5,000)"}
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={form.value}
                        onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))}
                        placeholder={form.discountType === "percent" ? "2000" : "500000"}
                        className="checkout-input w-full text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Max Uses (optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.maxUses}
                      onChange={(e) => setForm((p) => ({ ...p, maxUses: e.target.value }))}
                      placeholder="Unlimited"
                      className="checkout-input w-full text-sm"
                    />
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Expiry Date (optional)
                    </label>
                    <input
                      type="date"
                      value={form.expiresAt}
                      onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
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
                      {saving ? <Spinner className="size-4" /> : null} Create Coupon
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
