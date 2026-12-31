/**
 * Admin — Transfers
 * Create and manage inter-store stock transfers.
 */
import { useState } from "react";
import { Plus, ChevronDown, ArrowRightLeft, X, Search, AlertTriangle } from "lucide-react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminTransfers,
  useAdminCreateTransfer,
  useAdminApproveTransfer,
  useAdminRejectTransfer,
  useAdminShipTransfer,
  useAdminReceiveTransfer,
  useAdminCountries,
  useAdminStores,
  useAdminProducts,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiTransfer } from "@labi/shared/lib/api.ts";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { AdminTableSkeleton } from "@labi/shared/components/ui/skeleton.tsx";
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
  requested: "text-yellow-400 bg-yellow-400/10",
  approved: "text-blue-400 bg-blue-400/10",
  rejected: "text-destructive bg-destructive/10",
  shipped: "text-primary bg-primary/10",
  received: "text-orange-400 bg-orange-400/10",
  resolved: "text-emerald-400 bg-emerald-400/10",
};

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "requested", label: "Requested" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "shipped", label: "Shipped" },
  { value: "received", label: "Received" },
  { value: "resolved", label: "Resolved" },
];

type TransferItem = { productId: string; title: string; qty: number };

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminTransfersPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [fromCountryId, setFromCountryId] = useState("");
  const [toCountryId, setToCountryId] = useState("");
  const [fromStoreId, setFromStoreId] = useState("");
  const [toStoreId, setToStoreId] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  const [notes, setNotes] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [trackingRef, setTrackingRef] = useState("");
  const [shipTarget, setShipTarget] = useState<string | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<ApiTransfer | null>(null);
  const [receivedQtys, setReceivedQtys] = useState<Record<string, number>>({});

  const {
    data: transfers,
    isLoading,
    isError,
  } = useAdminTransfers({ status: statusFilter || undefined });
  const { data: countries } = useAdminCountries();
  const { data: fromStores } = useAdminStores(fromCountryId || undefined);
  const { data: toStores } = useAdminStores(toCountryId || undefined);
  const { data: productSearch } = useAdminProducts({
    q: productQuery || undefined,
    limit: 8,
  });

  const createTransfer = useAdminCreateTransfer();
  const approveTransfer = useAdminApproveTransfer();
  const rejectTransfer = useAdminRejectTransfer();
  const shipTransfer = useAdminShipTransfer();
  const receiveTransfer = useAdminReceiveTransfer();

  const addItem = (productId: string, title: string) => {
    setItems((prev) => {
      if (prev.find((i) => i.productId === productId)) return prev;
      return [...prev, { productId, title, qty: 1 }];
    });
  };

  const updateItemQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, qty } : i)));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromStoreId || !toStoreId) {
      toast.error("Select source and destination stores");
      return;
    }
    if (!items.length) {
      toast.error("Add at least one item");
      return;
    }
    createTransfer.mutate(
      {
        fromStoreId,
        toStoreId,
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
        notes: notes || undefined,
      },
      {
        onSuccess: () => {
          toast.success("Transfer created");
          setModalOpen(false);
          resetForm();
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      },
    );
  };

  const resetForm = () => {
    setFromCountryId("");
    setToCountryId("");
    setFromStoreId("");
    setToStoreId("");
    setItems([]);
    setNotes("");
    setProductQuery("");
  };

  const handleAction = (
    action: "approve" | "reject" | "ship" | "receive",
    id: string,
    extra?: ApiTransfer,
  ) => {
    if (action === "approve") {
      approveTransfer.mutate(id, {
        onSuccess: () => toast.success("Transfer approved"),
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      });
    } else if (action === "reject") {
      rejectTransfer.mutate(id, {
        onSuccess: () => toast.success("Transfer rejected"),
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      });
    } else if (action === "ship") {
      shipTransfer.mutate(
        { id, dto: { trackingRef: trackingRef || undefined } },
        {
          onSuccess: () => {
            toast.success("Transfer shipped");
            setShipTarget(null);
            setTrackingRef("");
          },
          onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
        },
      );
    } else if (action === "receive" && extra) {
      const dto = {
        items: extra.items.map((item) => ({
          productId: item.productId,
          receivedQty: receivedQtys[item.productId] ?? item.qty,
        })),
      };
      receiveTransfer.mutate(
        { id, dto },
        {
          onSuccess: () => {
            toast.success("Transfer received");
            setReceiveTarget(null);
            setReceivedQtys({});
          },
          onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
        },
      );
    }
  };

  const isMutating =
    createTransfer.isPending ||
    approveTransfer.isPending ||
    rejectTransfer.isPending ||
    shipTransfer.isPending ||
    receiveTransfer.isPending;

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
            Admin
          </p>
          <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
            Transfers
          </h1>
        </div>
        <div className="flex gap-3">
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="checkout-input text-xs appearance-none pr-8 w-44"
            >
              {STATUS_OPTIONS.map((o) => (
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
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 cursor-pointer"
            style={FONT_SANS}
          >
            <Plus size={13} /> New Transfer
          </button>
        </div>
      </div>

      {isLoading ? (
        <AdminTableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load transfers.
          </span>
        </div>
      ) : !transfers?.length ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <ArrowRightLeft className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No transfers found
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Create a transfer to move stock between stores.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Transfer ID
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Route
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Items
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Date
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Status
                </TableHead>
                <TableHead
                  className="text-[9px] tracking-[0.2em] uppercase"
                  style={FONT_SANS}
                ></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.map((t) => (
                <TableRow key={t._id}>
                  <TableCell className="py-4">
                    <p className="text-sm font-semibold text-foreground" style={FONT_SANS}>
                      {t._id.slice(-8).toUpperCase()}
                    </p>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {t.fromStoreName ?? t.fromStoreId.slice(-6)} →{" "}
                      {t.toStoreName ?? t.toStoreId.slice(-6)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {t.items.length}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {fmtDate(t.createdAt)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 font-semibold ${STATUS_COLORS[t.status] ?? ""}`}
                      style={FONT_SANS}
                    >
                      {t.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2 flex-wrap">
                      {t.status === "requested" && (
                        <>
                          <button
                            onClick={() => handleAction("approve", t._id)}
                            disabled={isMutating}
                            className="text-xs border border-emerald-500/40 text-emerald-400 px-2.5 py-1 hover:bg-emerald-500/10 cursor-pointer disabled:opacity-50"
                            style={FONT_SANS}
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleAction("reject", t._id)}
                            disabled={isMutating}
                            className="text-xs border border-destructive/40 text-destructive px-2.5 py-1 hover:bg-destructive/10 cursor-pointer disabled:opacity-50"
                            style={FONT_SANS}
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {t.status === "approved" && (
                        <button
                          onClick={() => setShipTarget(t._id)}
                          className="text-xs border border-primary/40 text-primary px-2.5 py-1 hover:bg-primary/10 cursor-pointer"
                          style={FONT_SANS}
                        >
                          Ship
                        </button>
                      )}
                      {t.status === "shipped" && (
                        <button
                          onClick={() => {
                            setReceiveTarget(t);
                            setReceivedQtys(
                              Object.fromEntries(t.items.map((i) => [i.productId, i.qty])),
                            );
                          }}
                          className="text-xs border border-primary/40 text-primary px-2.5 py-1 hover:bg-primary/10 cursor-pointer"
                          style={FONT_SANS}
                        >
                          Receive
                        </button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Ship dialog */}
      {shipTarget && (
        <>
          <div className="fixed inset-0 bg-black/60 z-40" onClick={() => setShipTarget(null)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-background border border-border z-50 p-6 space-y-4">
            <h3 className="text-lg font-light" style={FONT_SERIF}>
              Ship Transfer
            </h3>
            <input
              type="text"
              value={trackingRef}
              onChange={(e) => setTrackingRef(e.target.value)}
              placeholder="Tracking reference (optional)"
              className="checkout-input w-full text-sm"
            />
            <div className="flex gap-3">
              <button
                onClick={() => handleAction("ship", shipTarget)}
                disabled={isMutating}
                className="flex-1 bg-primary text-primary-foreground py-2.5 text-xs tracking-[0.1em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                style={FONT_SANS}
              >
                {isMutating ? <Spinner className="size-4 mx-auto" /> : "Confirm Ship"}
              </button>
              <button
                onClick={() => setShipTarget(null)}
                className="px-4 border border-border text-xs text-muted-foreground cursor-pointer"
                style={FONT_SANS}
              >
                Cancel
              </button>
            </div>
          </div>
        </>
      )}

      {/* Receive dialog */}
      {receiveTarget && (
        <>
          <div className="fixed inset-0 bg-black/60 z-40" onClick={() => setReceiveTarget(null)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-background border border-border z-50 p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-light" style={FONT_SERIF}>
              Receive Transfer
            </h3>
            <div className="space-y-3">
              {receiveTarget.items.map((item) => (
                <div key={item.productId} className="flex items-center justify-between gap-3">
                  <span className="text-xs text-foreground flex-1" style={FONT_SANS}>
                    {item.title ?? item.productId.slice(-8)}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground" style={FONT_SANS}>
                      Expected: {item.qty}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={receivedQtys[item.productId] ?? item.qty}
                      onChange={(e) =>
                        setReceivedQtys((p) => ({
                          ...p,
                          [item.productId]: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="checkout-input w-20 text-xs py-1"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => handleAction("receive", receiveTarget._id, receiveTarget)}
                disabled={isMutating}
                className="flex-1 bg-primary text-primary-foreground py-2.5 text-xs tracking-[0.1em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                style={FONT_SANS}
              >
                {isMutating ? <Spinner className="size-4 mx-auto" /> : "Confirm Receipt"}
              </button>
              <button
                onClick={() => setReceiveTarget(null)}
                className="px-4 border border-border text-xs text-muted-foreground cursor-pointer"
                style={FONT_SANS}
              >
                Cancel
              </button>
            </div>
          </div>
        </>
      )}

      {/* Create Transfer Modal */}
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
                    New Transfer
                  </h2>
                  <button
                    onClick={() => setModalOpen(false)}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleCreate} className="space-y-4">
                  {/* Source country + store */}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      From Country
                    </label>
                    <div className="relative">
                      <select
                        value={fromCountryId}
                        onChange={(e) => {
                          setFromCountryId(e.target.value);
                          setFromStoreId("");
                        }}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="">Select source country…</option>
                        {countries?.map((c) => (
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
                      From Store
                    </label>
                    <div className="relative">
                      <select
                        value={fromStoreId}
                        onChange={(e) => setFromStoreId(e.target.value)}
                        disabled={!fromCountryId}
                        className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                      >
                        <option value="">Select source store…</option>
                        {fromStores?.map((s) => (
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

                  {/* Destination country + store */}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      To Country
                    </label>
                    <div className="relative">
                      <select
                        value={toCountryId}
                        onChange={(e) => {
                          setToCountryId(e.target.value);
                          setToStoreId("");
                        }}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="">Select destination country…</option>
                        {countries?.map((c) => (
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
                      To Store
                    </label>
                    <div className="relative">
                      <select
                        value={toStoreId}
                        onChange={(e) => setToStoreId(e.target.value)}
                        disabled={!toCountryId}
                        className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                      >
                        <option value="">Select destination store…</option>
                        {toStores?.map((s) => (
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

                  {/* Product search */}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Add Products
                    </label>
                    <div className="relative mb-2">
                      <Search
                        size={12}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      />
                      <input
                        type="text"
                        value={productQuery}
                        onChange={(e) => setProductQuery(e.target.value)}
                        placeholder="Search…"
                        className="checkout-input pl-8 w-full text-sm"
                      />
                    </div>
                    {productSearch && productQuery && (
                      <div className="border border-border divide-y divide-border max-h-40 overflow-y-auto">
                        {productSearch.items.map((p) => (
                          <button
                            key={p._id}
                            type="button"
                            onClick={() => addItem(p._id, p.title)}
                            className="w-full px-3 py-2 text-left text-xs hover:bg-muted flex justify-between items-center cursor-pointer"
                            style={FONT_SANS}
                          >
                            <span>{p.title}</span>
                            <Plus size={11} className="text-primary" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cart items */}
                  {items.length > 0 && (
                    <div className="border border-border divide-y divide-border">
                      {items.map((item) => (
                        <div
                          key={item.productId}
                          className="px-3 py-2 flex items-center justify-between gap-3"
                        >
                          <span
                            className="text-xs text-foreground flex-1 truncate"
                            style={FONT_SANS}
                          >
                            {item.title}
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              updateItemQty(item.productId, parseInt(e.target.value, 10) || 1)
                            }
                            className="checkout-input w-16 text-xs py-1"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setItems((p) => p.filter((i) => i.productId !== item.productId))
                            }
                            className="text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Notes (optional)
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={2}
                      className="checkout-input w-full text-sm resize-none"
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {createTransfer.isPending ? <Spinner className="size-4" /> : null}
                      Create Transfer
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
