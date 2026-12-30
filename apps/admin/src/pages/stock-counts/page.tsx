/**
 * Admin — Stock Counts
 * Create counts, enter blind counts, review variance, approve.
 */
import { useState } from "react";
import { Plus, ChevronDown, ClipboardList, X, ChevronRight, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminStockCounts,
  useAdminStockCount,
  useAdminCreateStockCount,
  useAdminStartStockCount,
  useAdminSubmitStockCountLines,
  useAdminSubmitStockCount,
  useAdminApproveStockCount,
  useAdminCountries,
  useAdminStores,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiStockCount } from "@labi/shared/lib/api.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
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

const STATUS_COLORS: Record<string, string> = {
  draft: "text-muted-foreground bg-muted/60",
  in_progress: "text-primary bg-primary/10",
  submitted: "text-yellow-400 bg-yellow-400/10",
  approved: "text-emerald-400 bg-emerald-400/10",
};

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function CountDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: count, isLoading } = useAdminStockCount(id);
  const startCount = useAdminStartStockCount();
  const submitLines = useAdminSubmitStockCountLines();
  const submitCount = useAdminSubmitStockCount();
  const approveCount = useAdminApproveStockCount();
  const [countedQtys, setCountedQtys] = useState<Record<string, string>>({});

  if (isLoading)
    return (
      <div className="flex items-center gap-3 p-6 text-muted-foreground">
        <Spinner className="size-5" />
        <span style={FONT_SANS}>Loading…</span>
      </div>
    );
  if (!count) return null;

  const isMutating =
    startCount.isPending ||
    submitLines.isPending ||
    submitCount.isPending ||
    approveCount.isPending;

  const handleSubmitLines = () => {
    submitLines.mutate(
      {
        id: count._id,
        dto: {
          lines: count.lines.map((l) => ({
            productId: l.productId,
            countedQty: parseInt(countedQtys[l.productId] ?? "0", 10),
          })),
        },
      },
      {
        onSuccess: () => toast.success("Lines saved"),
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
            Stock Count
          </p>
          <h2 className="text-xl font-light" style={FONT_SERIF}>
            {count._id.slice(-8).toUpperCase()}
          </h2>
          <p className="text-xs text-muted-foreground" style={FONT_SANS}>
            {count.countType.toUpperCase()} · {count.status.replace("_", " ").toUpperCase()}
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead style={FONT_SANS}>Product</TableHead>
              <TableHead className="w-24 text-center" style={FONT_SANS}>
                Expected
              </TableHead>
              <TableHead className="w-28 text-center" style={FONT_SANS}>
                {count.status === "in_progress" ? "Count" : "Counted"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {count.lines.map((line) => (
              <TableRow key={line.productId}>
                <TableCell className="text-xs" style={FONT_SANS}>
                  {line.title ?? line.productId.slice(-8)}
                </TableCell>
                <TableCell className="text-xs text-center text-muted-foreground" style={FONT_SANS}>
                  {count.status === "in_progress" ? "—" : line.expectedQty}
                </TableCell>
                <TableCell className="text-center">
                  {count.status === "in_progress" ? (
                    <input
                      type="number"
                      min={0}
                      value={countedQtys[line.productId] ?? ""}
                      onChange={(e) =>
                        setCountedQtys((p) => ({ ...p, [line.productId]: e.target.value }))
                      }
                      className="checkout-input w-20 text-xs py-1 text-center"
                      placeholder="0"
                    />
                  ) : (
                    <span
                      className={`text-xs font-semibold ${line.countedQty === null ? "text-muted-foreground" : line.countedQty === line.expectedQty ? "text-emerald-400" : "text-yellow-400"}`}
                      style={FONT_SANS}
                    >
                      {line.countedQty ?? "—"}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {["submitted", "approved"].includes(count.status) && (
        <div className="bg-muted/40 border border-border px-4 py-3">
          <p
            className="text-[9px] tracking-[0.2em] uppercase text-muted-foreground mb-2"
            style={FONT_SANS}
          >
            Variance
          </p>
          {count.lines
            .filter((l) => l.countedQty !== null && l.countedQty !== l.expectedQty)
            .map((l) => (
              <div key={l.productId} className="flex justify-between text-xs" style={FONT_SANS}>
                <span>{l.title ?? l.productId.slice(-8)}</span>
                <span
                  className={
                    l.countedQty! < l.expectedQty ? "text-destructive" : "text-emerald-400"
                  }
                >
                  {l.countedQty! - l.expectedQty > 0 ? "+" : ""}
                  {(l.countedQty ?? 0) - l.expectedQty}
                </span>
              </div>
            ))}
          {count.lines.every((l) => l.countedQty === null || l.countedQty === l.expectedQty) && (
            <p className="text-xs text-emerald-400" style={FONT_SANS}>
              No variance — all counts match.
            </p>
          )}
        </div>
      )}

      <div className="flex gap-3 flex-wrap">
        {count.status === "draft" && (
          <button
            onClick={() =>
              startCount.mutate(count._id, {
                onSuccess: () => toast.success("Count started"),
                onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
              })
            }
            disabled={isMutating}
            className="bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold cursor-pointer disabled:opacity-60"
            style={FONT_SANS}
          >
            Start Count
          </button>
        )}
        {count.status === "in_progress" && (
          <>
            <button
              onClick={handleSubmitLines}
              disabled={isMutating}
              className="border border-primary/40 text-primary px-4 py-2.5 text-xs tracking-[0.1em] uppercase cursor-pointer disabled:opacity-60"
              style={FONT_SANS}
            >
              Save Lines
            </button>
            <button
              onClick={() =>
                submitCount.mutate(count._id, {
                  onSuccess: () => toast.success("Count submitted"),
                  onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
                })
              }
              disabled={isMutating}
              className="bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold cursor-pointer disabled:opacity-60"
              style={FONT_SANS}
            >
              Submit Count
            </button>
          </>
        )}
        {count.status === "submitted" && (
          <button
            onClick={() =>
              approveCount.mutate(count._id, {
                onSuccess: () => {
                  toast.success("Count approved");
                  onClose();
                },
                onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
              })
            }
            disabled={isMutating}
            className="bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.1em] uppercase font-semibold cursor-pointer disabled:opacity-60"
            style={FONT_SANS}
          >
            Approve Count
          </button>
        )}
      </div>
    </div>
  );
}

export default function AdminStockCountsPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [countryId, setCountryId] = useState("");
  const [storeFilter, setStoreFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const { data: countries } = useAdminCountries();
  const { data: stores } = useAdminStores(countryId || undefined);
  const {
    data: counts,
    isLoading,
    isError,
  } = useAdminStockCounts({ storeId: storeFilter || undefined, status: statusFilter || undefined });
  const createCount = useAdminCreateStockCount();
  const [form, setForm] = useState({
    storeId: "",
    countType: "full" as "full" | "spot",
    notes: "",
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.storeId) {
      toast.error("Select a store");
      return;
    }
    createCount.mutate(
      { storeId: form.storeId, countType: form.countType, notes: form.notes || undefined },
      {
        onSuccess: () => {
          toast.success("Stock count created");
          setModalOpen(false);
          setForm({ storeId: "", countType: "full", notes: "" });
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      },
    );
  };

  if (detailId) {
    return (
      <div className="p-8">
        <button
          onClick={() => setDetailId(null)}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary mb-6 cursor-pointer"
          style={FONT_SANS}
        >
          <ChevronRight size={12} className="rotate-180" /> Back to list
        </button>
        <CountDetail id={detailId} onClose={() => setDetailId(null)} />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
            Admin
          </p>
          <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
            Stock Counts
          </h1>
        </div>
        <div className="flex gap-3 flex-wrap">
          {[
            {
              value: countryId,
              onChange: (v: string) => {
                setCountryId(v);
                setStoreFilter("");
              },
              options: countries?.map((c) => ({ value: c._id, label: c.name })) ?? [],
              placeholder: "All Countries",
              disabled: false,
            },
            {
              value: storeFilter,
              onChange: setStoreFilter,
              options: stores?.map((s) => ({ value: s._id, label: s.name })) ?? [],
              placeholder: "All Stores",
              disabled: !countryId,
            },
            {
              value: statusFilter,
              onChange: setStatusFilter,
              options: [
                { value: "draft", label: "Draft" },
                { value: "in_progress", label: "In Progress" },
                { value: "submitted", label: "Submitted" },
                { value: "approved", label: "Approved" },
              ],
              placeholder: "All Statuses",
              disabled: false,
            },
          ].map((sel, i) => (
            <div key={i} className="relative">
              <select
                value={sel.value}
                onChange={(e) => sel.onChange(e.target.value)}
                disabled={sel.disabled}
                className="checkout-input text-xs appearance-none pr-8 w-40 disabled:opacity-50"
              >
                <option value="">{sel.placeholder}</option>
                {sel.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={12}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
            </div>
          ))}
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer"
            style={FONT_SANS}
          >
            <Plus size={13} /> New Count
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Loading…
          </span>
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <AlertTriangle size={28} className="text-destructive" />
          <p className="text-sm" style={FONT_SANS}>
            Could not load stock counts.
          </p>
        </div>
      ) : !counts?.length ? (
        <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
          <ClipboardList size={28} />
          <p className="text-sm" style={FONT_SANS}>
            No stock counts yet. Create one to begin.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead style={FONT_SANS}>Reference</TableHead>
                <TableHead style={FONT_SANS}>Store</TableHead>
                <TableHead style={FONT_SANS}>Type</TableHead>
                <TableHead style={FONT_SANS}>Lines</TableHead>
                <TableHead style={FONT_SANS}>Status</TableHead>
                <TableHead style={FONT_SANS}>Date</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(counts as ApiStockCount[]).map((c) => (
                <TableRow key={c._id}>
                  <TableCell className="font-mono text-xs" style={FONT_SANS}>
                    {c._id.slice(-8).toUpperCase()}
                  </TableCell>
                  <TableCell className="text-xs" style={FONT_SANS}>
                    {c.storeName ?? c.storeId.slice(-8)}
                  </TableCell>
                  <TableCell className="text-xs uppercase" style={FONT_SANS}>
                    {c.countType}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                    {c.lines.length}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[c.status] ?? ""}`}
                      style={FONT_SANS}
                    >
                      {c.status.replace("_", " ")}
                    </span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground" style={FONT_SANS}>
                    {fmtDate(c.createdAt)}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => setDetailId(c._id)}
                      className="text-xs text-muted-foreground hover:text-primary underline underline-offset-2 cursor-pointer"
                      style={FONT_SANS}
                    >
                      Open →
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AnimatePresence>
        {modalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={() => setModalOpen(false)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-background border-l border-border z-50 overflow-y-auto"
            >
              <div className="p-8 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-light" style={FONT_SERIF}>
                    New Stock Count
                  </h2>
                  <button
                    onClick={() => setModalOpen(false)}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  {[
                    {
                      label: "Country",
                      value: countryId,
                      onChange: (v: string) => setCountryId(v),
                      opts: countries?.map((c) => ({ v: c._id, l: c.name })) ?? [],
                      disabled: false,
                    },
                    {
                      label: "Store",
                      value: form.storeId,
                      onChange: (v: string) => setForm((p) => ({ ...p, storeId: v })),
                      opts: stores?.map((s) => ({ v: s._id, l: s.name })) ?? [],
                      disabled: !countryId,
                    },
                  ].map((sel) => (
                    <div key={sel.label}>
                      <label
                        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                        style={FONT_SANS}
                      >
                        {sel.label}
                      </label>
                      <div className="relative">
                        <select
                          value={sel.value}
                          onChange={(e) => sel.onChange(e.target.value)}
                          disabled={sel.disabled}
                          className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                          required
                        >
                          <option value="">Select {sel.label.toLowerCase()}…</option>
                          {sel.opts.map((o) => (
                            <option key={o.v} value={o.v}>
                              {o.l}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={12}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                        />
                      </div>
                    </div>
                  ))}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Count Type
                    </label>
                    <div className="flex gap-3">
                      {(["full", "spot"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, countType: t }))}
                          className={`flex-1 py-2.5 text-xs tracking-[0.1em] uppercase border transition-all cursor-pointer ${form.countType === t ? "border-primary bg-primary/5 text-primary font-semibold" : "border-border text-muted-foreground"}`}
                          style={FONT_SANS}
                        >
                          {t === "full" ? "Full Count" : "Spot Count"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Notes (optional)
                    </label>
                    <textarea
                      value={form.notes}
                      onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                      rows={2}
                      className="checkout-input w-full text-sm resize-none"
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={createCount.isPending}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {createCount.isPending ? <Spinner className="size-4" /> : null}Create Count
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-6 border border-border text-xs text-muted-foreground cursor-pointer"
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
