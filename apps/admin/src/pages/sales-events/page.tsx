/**
 * Admin — Sales Events
 * List and manage promotional sales events (percentage discounts across
 * selected stores for a date window).
 * Visible to: super_admin, country_manager
 */
import { useState } from "react";
import { Plus, ChevronDown, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAdminSalesEvents } from "@labi/shared/hooks/use-api-v2.ts";
import { salesEvents as salesEventsApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

type EventDoc = {
  _id?: string;
  name?: string;
  discountBasisPoints?: number;
  startAt?: string;
  endAt?: string;
  status?: string;
  storeIds?: string[];
};

const STATUS_COLORS: Record<string, string> = {
  draft: "text-yellow-400 bg-yellow-400/10",
  active: "text-emerald-400 bg-emerald-400/10",
  scheduled: "text-blue-400 bg-blue-400/10",
  ended: "text-muted-foreground bg-muted/60",
  cancelled: "text-destructive bg-destructive/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminSalesEventsPage() {
  const { isRegionalManager } = useRbac();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const { data: events, isLoading, isError } = useAdminSalesEvents(
    statusFilter ? { status: statusFilter } : undefined,
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    discountBasisPoints: "1000",
    startAt: "",
    endAt: "",
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await salesEventsApi.create({
        name: form.name,
        discountRules: [{ type: "percent", basisPoints: parseInt(form.discountBasisPoints, 10) }],
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      toast.success("Sales event created");
      setPanelOpen(false);
      void qc.invalidateQueries({ queryKey: ["v2-admin-sales-events"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Could not create event");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm("Cancel this event?")) return;
    try {
      await salesEventsApi.cancel(id);
      toast.success("Event cancelled");
      void qc.invalidateQueries({ queryKey: ["v2-admin-sales-events"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Failed");
    }
  };

  const list = (events ?? []) as EventDoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Sales Events"
        description="Time-limited discount promotions"
        action={
          <div className="flex items-center gap-3">
            <div className="relative">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="checkout-input appearance-none pr-8 text-xs w-40" style={FONT_SANS}>
                <option value="">All Status</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="active">Active</option>
                <option value="ended">Ended</option>
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
            {isRegionalManager && (
              <button onClick={() => setPanelOpen(true)} className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer" style={FONT_SANS}>
                <Plus size={13} /> New Event
              </button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground"><Spinner className="size-5" /><span className="text-sm" style={FONT_SANS}>Loading…</span></div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>Could not load events.</p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>No sales events yet.</p>
      ) : (
        <div className="bg-card border border-border divide-y divide-border">
          {list.map((ev) => {
            const id = ev._id ?? "";
            const discount = ((ev.discountBasisPoints ?? 0) / 100).toFixed(0);
            return (
              <div key={id} className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <p className="text-sm font-light text-foreground" style={FONT_SERIF}>{ev.name}</p>
                    <span className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[ev.status ?? "draft"] ?? ""}`} style={FONT_SANS}>{ev.status}</span>
                  </div>
                  <p className="text-xs text-muted-foreground" style={FONT_SANS}>
                    {discount}% off · {ev.startAt ? fmtDate(ev.startAt) : "—"} → {ev.endAt ? fmtDate(ev.endAt) : "—"}
                  </p>
                </div>
                {isRegionalManager && ev.status !== "cancelled" && ev.status !== "ended" && (
                  <button onClick={() => handleCancel(id)} className="flex items-center gap-1.5 text-[10px] tracking-[0.1em] uppercase text-muted-foreground hover:text-destructive transition-colors cursor-pointer" style={FONT_SANS}>
                    <X size={11} /> Cancel
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {panelOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 z-40" onClick={() => setPanelOpen(false)} />
            <motion.div
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-background border-l border-border z-50 overflow-y-auto"
            >
              <div className="p-8 space-y-6">
                <div>
                  <p className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>New Sales Event</p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>Create Promotion</h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div>
                    <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>Event Name</label>
                    <input required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Summer Sale 2026" className="checkout-input w-full text-sm" />
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>Discount (basis points, 1000 = 10%)</label>
                    <input type="number" required min={1} max={10000} value={form.discountBasisPoints} onChange={(e) => setForm((p) => ({ ...p, discountBasisPoints: e.target.value }))} placeholder="1000" className="checkout-input w-full text-sm" />
                    {form.discountBasisPoints && <p className="text-[10px] text-primary mt-1" style={FONT_SANS}>{(parseInt(form.discountBasisPoints || "0") / 100).toFixed(0)}% off</p>}
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>Start Date</label>
                    <input type="datetime-local" required value={form.startAt} onChange={(e) => setForm((p) => ({ ...p, startAt: e.target.value }))} className="checkout-input w-full text-sm" />
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>End Date</label>
                    <input type="datetime-local" required value={form.endAt} onChange={(e) => setForm((p) => ({ ...p, endAt: e.target.value }))} className="checkout-input w-full text-sm" />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60" style={FONT_SANS}>
                      {saving ? <Spinner className="size-4" /> : null} Create Event
                    </button>
                    <button type="button" onClick={() => setPanelOpen(false)} className="px-6 py-3 border border-border text-xs tracking-[0.15em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer" style={FONT_SANS}>Cancel</button>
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
