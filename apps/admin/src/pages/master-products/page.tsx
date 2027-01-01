/**
 * Admin — Master Products
 * Company-level product templates shared across stores and countries.
 * Row actions: edit the master's own fields, or jump to the Products page
 * filtered by that master to see (and add) its store listings.
 */
import { useEffect, useState } from "react";
import { Plus, Pencil, Eye, Search, X, ChevronDown, Package, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAdminMasterProducts } from "@labi/shared/hooks/use-api.ts";
import { useAdminMasterProductActions } from "@labi/shared/hooks/use-api-v2.ts";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import type { MasterProductView } from "@labi/shared/lib/api-v2.ts";
import { AdminTableSkeleton } from "@labi/shared/components/ui/skeleton.tsx";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@labi/shared/components/ui/table.tsx";
import { ApiErrorBoundary } from "@/components/ApiErrorBoundary.tsx";
import ProductFormModal from "../_components/ProductFormModal.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;
const STOCK_MODES = [
  { value: "ready_stock", label: "Ready Stock" },
  { value: "made_to_order", label: "Made to Order" },
  { value: "hybrid", label: "Hybrid" },
] as const;
const GENDERS = ["men", "women", "unisex"] as const;

// ── Edit modal ─────────────────────────────────────────────────────────────────

type MasterForm = {
  name: string;
  description: string;
  categories: string[];
  gender: string;
  stockMode: string;
  tags: string[];
};

function masterToForm(m: MasterProductView): MasterForm {
  return {
    name: m.name,
    description: m.description ?? "",
    categories: [...(m.categories ?? [])],
    gender: m.gender ?? "",
    stockMode: m.stockMode ?? "ready_stock",
    tags: [...(m.tags ?? [])],
  };
}

function emptyMasterForm(): MasterForm {
  return {
    name: "",
    description: "",
    categories: [],
    gender: "",
    stockMode: "ready_stock",
    tags: [],
  };
}

/** Chip/tag input shared by the categories and tags fields (ProductFormModal pattern). */
function ChipInput({
  values,
  onChange,
  placeholder,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [input, setInput] = useState("");
  const commit = (raw: string) => {
    const word = raw.trim();
    if (word && !values.includes(word)) onChange([...values, word]);
    setInput("");
  };
  return (
    <div>
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === ",") && input.trim()) {
            e.preventDefault();
            commit(input);
          } else if (e.key === "Backspace" && !input && values.length > 0) {
            onChange(values.slice(0, -1));
          }
        }}
        onBlur={() => input.trim() && commit(input)}
        placeholder={values.length === 0 ? placeholder : "Add another…"}
        className="checkout-input"
      />
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {values.map((val, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 bg-primary/10 text-primary text-[10px] tracking-[0.1em] uppercase px-2 py-0.5"
              style={FONT_SANS}
            >
              {val}
              <button
                type="button"
                onClick={() => onChange(values.filter((_, idx) => idx !== i))}
                className="hover:text-destructive cursor-pointer leading-none"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MasterEditModal({
  master,
  onClose,
}: {
  master: MasterProductView | null;
  onClose: () => void;
}) {
  const [form, setForm] = useState<MasterForm>(emptyMasterForm);
  const updateMut = useAdminMasterProductActions();
  const isSaving = updateMut.isPending;

  useEffect(() => {
    if (master) setForm(masterToForm(master));
  }, [master]);

  useEffect(() => {
    if (!master) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [master, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!master) return;
    if (!form.name.trim()) {
      toast.error("Master product name is required");
      return;
    }
    try {
      await updateMut.mutateAsync({
        action: "update-master",
        id: master.id,
        dto: {
          name: form.name.trim(),
          // Explicit clears: an empty description and an unset gender are sent
          // through ("" / null) so the backend nulls the stored value instead
          // of silently keeping the previous one.
          description: form.description.trim(),
          categories: form.categories,
          gender: form.gender || null,
          stockMode: form.stockMode,
          tags: form.tags,
        },
      });
      toast.success("Master product updated");
      onClose();
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Something went wrong");
    }
  };

  return (
    <AnimatePresence>
      {master && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/70 z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 80 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="fixed top-0 right-0 h-full w-full max-w-xl bg-card border-l border-border z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-7 py-5 border-b border-border shrink-0">
              <div>
                <p
                  className="text-[10px] tracking-[0.3em] uppercase text-primary"
                  style={FONT_SANS}
                >
                  Edit Master Product
                </p>
                <h2 className="text-2xl font-light text-foreground mt-0.5" style={FONT_SERIF}>
                  {master.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            {/* Body */}
            <form
              id="master-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto px-7 py-6 space-y-6"
            >
              <div>
                <label
                  className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                  style={FONT_SANS}
                >
                  Master Product Name *
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  className="checkout-input"
                />
              </div>
              <div>
                <label
                  className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                  style={FONT_SANS}
                >
                  Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3}
                  className="checkout-input resize-none w-full"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                    style={FONT_SANS}
                  >
                    Categories
                  </label>
                  <ChipInput
                    values={form.categories}
                    onChange={(categories) => setForm((f) => ({ ...f, categories }))}
                    placeholder="dresses, women, occasion"
                  />
                </div>
                <div>
                  <label
                    className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                    style={FONT_SANS}
                  >
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                    className="checkout-input"
                  >
                    <option value="">Not specified</option>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g.charAt(0).toUpperCase() + g.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                    style={FONT_SANS}
                  >
                    Stock Mode
                  </label>
                  <select
                    value={form.stockMode}
                    onChange={(e) => setForm((f) => ({ ...f, stockMode: e.target.value }))}
                    className="checkout-input"
                  >
                    {STOCK_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                    style={FONT_SANS}
                  >
                    Tags
                  </label>
                  <ChipInput
                    values={form.tags}
                    onChange={(tags) => setForm((f) => ({ ...f, tags }))}
                    placeholder="ankara, bridal, ready-to-ship"
                  />
                </div>
              </div>
            </form>
            {/* Footer */}
            <div className="shrink-0 px-7 py-5 border-t border-border flex gap-3 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-3 text-xs tracking-[0.15em] uppercase border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                style={FONT_SANS}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="master-form"
                disabled={isSaving}
                className="px-8 py-3 text-xs tracking-[0.15em] uppercase bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60 cursor-pointer"
                style={FONT_SANS}
              >
                {isSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function AdminMasterProductsPage() {
  const navigate = useNavigate();
  const { isSuperAdmin } = useRbac();
  // Filters live on the URL (?q=&category=&gender=) so they survive refresh and
  // can be shared as links — parity with the Products page's ?master= filter.
  // The free-text inputs keep local state so typing can be debounced before
  // the param is written.
  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("q") ?? "";
  const categoryFilter = searchParams.get("category") ?? "";
  const gender = searchParams.get("gender") ?? "";
  const [searchInput, setSearchInput] = useState(searchQuery);
  const [categoryInput, setCategoryInput] = useState(categoryFilter);
  const [editMaster, setEditMaster] = useState<MasterProductView | null>(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  // Result window — the endpoint caps a single fetch at 1000 rows and reports
  // `total`, so widen the window (capped at the same 1000) instead of
  // truncating at the first page.
  const [visibleCount, setVisibleCount] = useState(100);

  const setFilterParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  // Debounce the free-text filters (300ms) — same pattern as the Products page.
  // Any filter change restarts the result window from the first page.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== searchQuery) setFilterParam("q", searchInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (categoryInput.trim() !== categoryFilter) setFilterParam("category", categoryInput.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [categoryInput]);
  useEffect(() => {
    setVisibleCount(100);
  }, [searchQuery, categoryFilter, gender]);

  const { data, isLoading, isError } = useAdminMasterProducts({
    q: searchQuery || undefined,
    category: categoryFilter || undefined,
    gender: gender || undefined,
    limit: visibleCount,
  });
  const masters = data?.items ?? [];
  const mastersTotal = data?.total ?? masters.length;

  const openCreateProduct = () => {
    setEditMaster(null);
    setProductModalOpen(true);
  };

  const viewListings = (m: MasterProductView) => {
    navigate(
      `/products?master=${encodeURIComponent(m.id)}&masterName=${encodeURIComponent(m.name)}`,
    );
  };

  return (
    <ApiErrorBoundary label="Admin Master Products">
      <>
        <div className="flex flex-col gap-6 p-4 sm:p-6">
          <PageHeader
            title="Master Products"
            description="Company-level templates shared by every store listing, variant, and price."
            action={
              <div className="flex items-center gap-3">
                {/* Search */}
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search masters…"
                    className="checkout-input pl-9 pr-8 text-xs w-52"
                  />
                  {searchInput && (
                    <button
                      onClick={() => {
                        setSearchInput("");
                        setFilterParam("q", "");
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                {/* Category filter */}
                <div className="relative">
                  <input
                    type="text"
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value)}
                    placeholder="Filter by category…"
                    className="checkout-input text-xs w-44"
                  />
                  {categoryInput && (
                    <button
                      onClick={() => {
                        setCategoryInput("");
                        setFilterParam("category", "");
                      }}
                      aria-label="Clear category filter"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                {/* Gender filter */}
                <div className="relative">
                  <select
                    aria-label="Gender"
                    value={gender}
                    onChange={(e) => setFilterParam("gender", e.target.value)}
                    className="checkout-input appearance-none pr-8 text-xs w-36"
                  >
                    <option value="">All genders</option>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g.charAt(0).toUpperCase() + g.slice(1)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  />
                </div>
                {/* New product (creates its master) */}
                <button
                  onClick={openCreateProduct}
                  className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
                  style={FONT_SANS}
                >
                  <Plus size={13} /> New Product
                </button>
              </div>
            }
          />
          {/* Table */}
          {isLoading ? (
            <AdminTableSkeleton rows={8} cols={6} />
          ) : isError ? (
            <div className="flex items-center gap-3 py-12 text-destructive">
              <AlertTriangle className="size-5" />
              <span className="text-sm" style={FONT_SANS}>
                Could not load master products — is the backend running?
              </span>
            </div>
          ) : masters.length === 0 ? (
            <div className="py-20 text-center space-y-4">
              <Package className="size-10 text-muted-foreground mx-auto" />
              <p className="text-3xl font-light text-muted-foreground" style={FONT_SERIF}>
                No master products yet
              </p>
              <button
                onClick={openCreateProduct}
                className="inline-flex items-center gap-2 text-xs tracking-[0.2em] uppercase text-primary border-b border-primary pb-0.5 cursor-pointer"
                style={FONT_SANS}
              >
                <Plus size={12} /> Create your first product
              </button>
            </div>
          ) : (
            <div className="bg-card border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {[
                      "Name",
                      "Categories",
                      "Gender",
                      "Stock Mode",
                      "Listings (all stores)",
                      "Tags",
                      "Actions",
                    ].map((h) => (
                      <TableHead
                        key={h}
                        className="text-[9px] tracking-[0.2em] uppercase"
                        style={FONT_SANS}
                      >
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {masters.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="py-4">
                        <p
                          className="text-sm font-light text-foreground truncate"
                          style={FONT_SERIF}
                        >
                          {m.name}
                        </p>
                        {m.description && (
                          <p
                            className="text-[10px] text-muted-foreground/70 mt-0.5 line-clamp-1"
                            style={FONT_SERIF}
                          >
                            {m.description}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {(m.categories ?? []).length > 0 ? (
                            m.categories.map((cat, i) => (
                              <span
                                key={i}
                                className="bg-primary/10 text-primary text-[9px] tracking-[0.1em] uppercase px-2 py-0.5"
                                style={FONT_SANS}
                              >
                                {cat}
                              </span>
                            ))
                          ) : (
                            <span
                              className="text-[10px] text-muted-foreground/60"
                              style={FONT_SANS}
                            >
                              —
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span
                          className="text-[9px] tracking-[0.1em] uppercase text-muted-foreground"
                          style={FONT_SANS}
                        >
                          {m.gender ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className="text-[9px] tracking-[0.1em] uppercase text-muted-foreground"
                          style={FONT_SANS}
                        >
                          {(m.stockMode ?? "ready_stock").replace(/_/g, " ")}
                        </span>
                      </TableCell>
                      <TableCell>
                        {/* Count spans every store/country — the Products page it
                            links to is scoped to the selected store, so surface
                            the store ids instead of implying a per-store tally. */}
                        <span
                          className="text-sm text-foreground"
                          style={FONT_SANS}
                          title={`Listings across ${m.storeIds.length} store(s): ${m.storeIds.join(", ")}`}
                        >
                          {m.storeProductCount}
                        </span>
                        <p className="text-[9px] text-muted-foreground/70 mt-0.5" style={FONT_SANS}>
                          {m.storeIds.length} store{m.storeIds.length === 1 ? "" : "s"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p
                          className="text-[10px] text-muted-foreground/70 truncate max-w-[12rem]"
                          style={FONT_SANS}
                          title={(m.tags ?? []).join(", ")}
                        >
                          {(m.tags ?? []).join(", ") || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {/* Master writes (POST/PATCH /master-products) are
                              super_admin-only on the backend — managers attach
                              masters through product creation instead, so the
                              edit pencil is hidden for them rather than 403ing. */}
                          {isSuperAdmin && (
                            <button
                              onClick={() => setEditMaster(m)}
                              title="Edit master product"
                              className="text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                            >
                              <Pencil size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => viewListings(m)}
                            title="View store listings"
                            className="text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                          >
                            <Eye size={14} />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {/* Result-count / load-more affordance driven by the envelope's total.
              The endpoint caps one fetch at 1000 rows, so the widened window is
              clamped to the same cap. */}
          {!isLoading && !isError && mastersTotal > masters.length && masters.length < 1000 && (
            <div className="flex flex-wrap items-center gap-4">
              <p className="text-[10px] text-muted-foreground" style={FONT_SANS}>
                Showing {masters.length} of {mastersTotal} master
                {mastersTotal === 1 ? "" : "s"}
              </p>
              <button
                onClick={() => setVisibleCount((c) => Math.min(c + 500, 1000))}
                className="text-[10px] tracking-[0.15em] uppercase text-primary border-b border-primary pb-0.5 cursor-pointer"
                style={FONT_SANS}
              >
                Load more masters
              </button>
            </div>
          )}
        </div>
        {/* Edit master modal */}
        <MasterEditModal master={editMaster} onClose={() => setEditMaster(null)} />
        {/* Product creation modal — masters are created through it */}
        <ProductFormModal open={productModalOpen} onClose={() => setProductModalOpen(false)} />
      </>
    </ApiErrorBoundary>
  );
}
