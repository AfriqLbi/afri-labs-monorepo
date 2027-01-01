/**
 * Admin — Suppliers
 * List and create supplier records.
 * Visible to: super_admin, country_manager, store_manager
 */
import { useState } from "react";
import { Plus, Package, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAdminSuppliers } from "@labi/shared/hooks/use-api-v2.ts";
import { suppliers as suppliersApi, getCompanyId } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { AdminTableSkeleton } from "@labi/shared/components/ui/skeleton.tsx";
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

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type SupplierDoc = {
  _id?: string;
  name?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  countryCode?: string;
};

export default function AdminSuppliersPage() {
  const { canManageInventory } = useRbac();
  const qc = useQueryClient();
  const { data: suppliers, isLoading, isError } = useAdminSuppliers();
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    contactName: "",
    email: "",
    phone: "",
    countryCode: "NG",
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Prefer the resolved company id (env → cookie → localStorage) over a
      // bare env read; an empty companyId must never reach the backend.
      const companyId = getCompanyId();
      if (!companyId) {
        toast.error("No company selected — cannot create a supplier");
        return;
      }
      await suppliersApi.create({
        companyId,
        name: form.name,
        contactName: form.contactName || null,
        contactEmail: form.email || null,
        contactPhone: form.phone || null,
        countryCode: form.countryCode,
        currency: "NGN",
      });
      toast.success("Supplier created");
      setPanelOpen(false);
      void qc.invalidateQueries({ queryKey: ["v2-admin-suppliers"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Could not create supplier");
    } finally {
      setSaving(false);
    }
  };

  const list = (suppliers ?? []) as SupplierDoc[];

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader
        title="Suppliers"
        description="Vendor and supplier directory"
        action={
          canManageInventory && (
            <button
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
              style={FONT_SANS}
            >
              <Plus size={13} /> New Supplier
            </button>
          )
        }
      />

      {isLoading ? (
        <AdminTableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load suppliers.
          </span>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <Package className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No suppliers yet
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Add a supplier to start tracking purchase orders.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Supplier
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Contact
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Email
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Country
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((s) => (
                <TableRow key={s._id ?? ""}>
                  <TableCell className="py-4">
                    <p className="text-sm font-light text-foreground" style={FONT_SERIF}>
                      {s.name}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {s.contactName ?? "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {s.email ?? "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs font-mono text-muted-foreground">
                      {s.countryCode ?? "—"}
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
                    New Supplier
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    Add Supplier
                  </h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  {[
                    {
                      label: "Company Name",
                      key: "name" as const,
                      placeholder: "Ankara Fabrics Ltd",
                    },
                    {
                      label: "Contact Name",
                      key: "contactName" as const,
                      placeholder: "Chidi Okeke",
                    },
                    {
                      label: "Email",
                      key: "email" as const,
                      placeholder: "chidi@supplier.ng",
                      type: "email",
                    },
                    { label: "Phone", key: "phone" as const, placeholder: "+2348012345678" },
                    { label: "Country ISO Code", key: "countryCode" as const, placeholder: "NG" },
                  ].map(({ label, key, placeholder, type }) => (
                    <div key={key}>
                      <label
                        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                        style={FONT_SANS}
                      >
                        {label}
                      </label>
                      <input
                        type={type ?? "text"}
                        required={key === "name"}
                        value={form[key]}
                        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="checkout-input w-full text-sm"
                      />
                    </div>
                  ))}
                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {saving ? "Creating…" : "Add Supplier"}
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
