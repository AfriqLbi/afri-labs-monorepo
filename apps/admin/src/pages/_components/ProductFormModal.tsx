/**
 * ProductFormModal — three-step product creation matching backend-v2's model:
 *   Step 1: Master Product (company-level template: name, description, category, stock mode)
 *   Step 2: Store Product (per-store overrides: name, description, images)
 *   Step 3: Variants (per-size rows: SKU + price + initial stock + preorder)
 *
 * Step 1 is mode-based when creating: "Use existing master" attaches a master
 * from the Master Products list (steps 2-3 then build the store listing and
 * variants against it), while "Create new master" keeps the original flow.
 *
 * EDIT MODE: the form is prefilled from the store product and only store-level
 * fields and variant pricing are editable — master switching is deliberately
 * not offered here; masters are managed on the Master Products screen.
 */
import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2, Upload, ImageIcon, Check } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminCreateProduct,
  useAdminUpdateProduct,
  useAdminMasterProducts,
} from "@labi/shared/hooks/use-api.ts";
import {
  useProductVariants,
  useAdminUpdateVariantStockSettings,
  useAdminCreatePrice,
  useAdminUpdateVariant,
} from "@labi/shared/hooks/use-api-v2.ts";
import { adminMedia } from "@labi/shared/lib/api.ts";
import type { ApiProduct } from "@labi/shared/lib/api.ts";
import type { MasterProductView } from "@labi/shared/lib/api-v2.ts";
import { useStoreScope } from "@labi/shared/hooks/use-api-v2.ts";
import { Skeleton } from "@labi/shared/components/ui/skeleton.tsx";
import { AdminCheckbox } from "@labi/shared/components/admin/AdminToggle.tsx";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

const STATUSES = ["draft", "active", "archived"] as const;
const STOCK_MODES = [
  { value: "ready_stock", label: "Ready Stock (ships immediately)" },
  { value: "made_to_order", label: "Made to Order (production required)" },
  { value: "hybrid", label: "Hybrid (both ready and made-to-order)" },
] as const;

function emptyForm() {
  return {
    // Step 1 — master product
    masterName: "",
    masterDescription: "",
    categories: [] as string[],
    _categoryInput: "",
    gender: "" as string,
    stockMode: "ready_stock" as "ready_stock" | "made_to_order" | "hybrid",
    // Step 2 — store product
    name: "",
    description: "",
    images: [] as string[],
    status: "active" as (typeof STATUSES)[number],
    tags: [] as string[],
    _tagInput: "",
    // Step 3 — variants
    sku: "",
    sizes: "",
    price: "",
    // Per-size stock / preorder (create mode)
    sizeStocks: {} as Record<string, string>,
    sizePreorders: {} as Record<string, boolean>,
    sizeLeadDays: {} as Record<string, string>,
    sizePrices: {} as Record<string, string>,
    sizeWeights: {} as Record<string, string>,
  };
}

function productToForm(p: ApiProduct) {
  // ApiProduct.categories can carry either plain strings or the adapter's
  // { id, name, slug } objects — normalise both into chip-friendly strings.
  const rawCategories = (p as unknown as { categories?: unknown[] }).categories;
  const categories = (Array.isArray(rawCategories) ? rawCategories : []).map((c) =>
    typeof c === "string" ? c : String((c as { name?: string }).name ?? ""),
  );
  return {
    masterName: p.title,
    masterDescription: p.description ?? "",
    categories,
    _categoryInput: "",
    gender: (p as unknown as { gender?: string }).gender ?? "",
    stockMode: "ready_stock" as const,
    name: p.title,
    description: p.description ?? "",
    images: p.images.length ? [...p.images] : [],
    status: p.status as (typeof STATUSES)[number],
    tags: Array.isArray(p.tags) ? [...p.tags] : [],
    _tagInput: "",
    sku: p.sku ?? "",
    sizes: (p.sizes ?? []).join(", "),
    price: String(p.price || ""),
    // Per-size stock / preorder — not pre-populated for edit (loaded from variants)
    sizeStocks: {} as Record<string, string>,
    sizePreorders: {} as Record<string, boolean>,
    sizeLeadDays: {} as Record<string, string>,
    sizePrices: {} as Record<string, string>,
    sizeWeights: {} as Record<string, string>,
  };
}

export default function ProductFormModal({ open, onClose, product }: Props) {
  const isEdit = !!product;
  const [form, setForm] = useState(emptyForm);
  // Step 1 mode — attach an existing master or create a new one.
  const [masterMode, setMasterMode] = useState<"existing" | "new">("existing");
  const [selectedMasterId, setSelectedMasterId] = useState("");
  const [masterSearchInput, setMasterSearchInput] = useState("");
  const [masterSearch, setMasterSearch] = useState("");
  // Load-more window for the master picker — the endpoint caps a single fetch
  // at 1000 rows and reports total, so widen the window (clamped to the same
  // cap) instead of silently truncating at the first page.
  const [masterLimit, setMasterLimit] = useState(100);
  // Snapshot of the chosen master, cached at selection time so the read-only
  // reference block survives later searches that filter it out of results.
  const [selectedMasterSnapshot, setSelectedMasterSnapshot] = useState<MasterProductView | null>(
    null,
  );
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modeDefaulted = useRef(false);

  // Edit mode — per-variant preorder overrides (variantId → { preorderEnabled, preorderLeadDays })
  const [variantPreorders, setVariantPreorders] = useState<
    Record<string, { preorderEnabled: boolean; preorderLeadDays: string }>
  >({});

  // Edit mode — per-variant price overrides (variantId → price string in major units)
  const [variantPrices, setVariantPrices] = useState<Record<string, string>>({});

  // Edit mode — per-variant weight overrides (variantId → weight string in grams)
  const [variantWeights, setVariantWeights] = useState<Record<string, string>>({});

  const createMut = useAdminCreateProduct();
  const updateMut = useAdminUpdateProduct();
  const createPriceMut = useAdminCreatePrice();
  const updateStockSettingsMut = useAdminUpdateVariantStockSettings();
  const updateVariantMut = useAdminUpdateVariant();
  const { storeId, currency, country } = useStoreScope();
  const minorUnit = country?.minorUnit ?? 100;
  const mastersQuery = useAdminMasterProducts({
    q: masterSearch || undefined,
    limit: masterLimit,
  });
  const masters = mastersQuery.data?.items ?? [];
  const mastersTotal = mastersQuery.data?.total ?? masters.length;
  // Prefer the cached snapshot; fall back to the current page only if the
  // snapshot is missing (e.g. a refetch replaced the items).
  const selectedMaster: MasterProductView | null =
    selectedMasterSnapshot ?? masters.find((m) => m.id === selectedMasterId) ?? null;
  const isSaving =
    createMut.isPending ||
    updateMut.isPending ||
    updateStockSettingsMut.isPending ||
    updateVariantMut.isPending ||
    createPriceMut.isPending;

  // Edit mode — load existing variants for the stock/preorder section
  const variantsQuery = useProductVariants(isEdit ? storeId : null, isEdit ? product!._id : null);
  const variants = variantsQuery.data ?? [];

  useEffect(() => {
    if (open) {
      setForm(product ? productToForm(product) : emptyForm());
      setSelectedMasterId("");
      setSelectedMasterSnapshot(null);
      setMasterSearchInput("");
      setMasterSearch("");
      setMasterLimit(100);
      setVariantPreorders({});
      setVariantPrices({});
      setVariantWeights({});
      modeDefaulted.current = Boolean(product);
    }
  }, [open, product]);

  // Debounce the master picker search box (300ms) — same cadence as the page
  // search inputs.
  useEffect(() => {
    const t = setTimeout(() => setMasterSearch(masterSearchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [masterSearchInput]);

  // Default the mode once per open: existing master when the company already
  // has masters, new master when the list is empty. Never overrides a choice
  // the user already made.
  useEffect(() => {
    if (!open || isEdit || modeDefaulted.current || mastersQuery.isLoading) return;
    setMasterMode(masters.length ? "existing" : "new");
    modeDefaulted.current = true;
  }, [open, isEdit, mastersQuery.isLoading, masters.length]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  const set = (field: keyof ReturnType<typeof emptyForm>, value: unknown) =>
    setForm((f) => ({ ...f, [field]: value }));

  const uploadFile = async (file: File, targetIdx?: number) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be under 10 MB");
      return;
    }
    const insertIdx = targetIdx ?? form.images.length;
    setUploadingIdx(insertIdx);
    try {
      const url = await adminMedia.upload(file);
      setForm((f) => {
        const imgs = [...f.images];
        if (targetIdx !== undefined) imgs[targetIdx] = url;
        else imgs.push(url);
        return { ...f, images: imgs };
      });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Upload failed");
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>, idx?: number) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    if (idx !== undefined) uploadFile(files[0], idx);
    else files.forEach((f) => uploadFile(f));
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    files.forEach((f) => uploadFile(f));
  };

  const removeImage = (i: number) =>
    set(
      "images",
      form.images.filter((_, idx) => idx !== i),
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEdit && masterMode === "new" && !form.masterName.trim()) {
      toast.error("Master product name is required");
      return;
    }
    if (!isEdit && masterMode === "existing" && !selectedMasterId) {
      toast.error("Select a master product to attach");
      return;
    }
    if (!form.name.trim()) {
      toast.error("Store product name is required");
      return;
    }
    const price = parseFloat(form.price);
    if (!isEdit && (isNaN(price) || price <= 0)) {
      toast.error("Enter a valid price");
      return;
    }
    if (uploadingIdx !== null) {
      toast.error("Please wait for uploads to finish");
      return;
    }

    const dto: Record<string, unknown> = {
      title: form.name.trim(),
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      images: form.images,
      status: form.status,
      tags: form.tags,
      price,
    };

    if (!isEdit) {
      // Build per-size stock map from form.sizeStocks
      const sizeDefs = form.sizes.trim()
        ? form.sizes
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : ["default"];

      const sizeStocksNum: Record<string, number> = {};
      for (const sz of sizeDefs) {
        sizeStocksNum[sz] = parseInt(form.sizeStocks[sz] ?? "0", 10) || 0;
      }
      dto.sizeStocks = sizeStocksNum;

      // Per-size preorder maps
      const sizePreordersMap: Record<string, boolean> = {};
      const sizeLeadDaysMap: Record<string, number | null> = {};
      for (const sz of sizeDefs) {
        const key = sz === "One size" ? "default" : sz;
        sizePreordersMap[key] = form.sizePreorders[key] ?? false;
        sizeLeadDaysMap[key] =
          form.sizePreorders[key] && form.sizeLeadDays[key]
            ? parseInt(form.sizeLeadDays[key], 10) || null
            : null;
      }
      dto.sizePreorders = sizePreordersMap;
      dto.sizeLeadDays = sizeLeadDaysMap;

      // Per-size prices — convert major units input to minor units for the API
      const sizePricesMap: Record<string, number> = {};
      for (const sz of sizeDefs) {
        const key = sz === "One size" ? "default" : sz;
        const raw = form.sizePrices[key] ?? "";
        const major = parseFloat(raw);
        if (raw && !isNaN(major) && major > 0) {
          sizePricesMap[key] = Math.round(major * minorUnit);
        }
      }
      if (Object.keys(sizePricesMap).length > 0) {
        dto.sizePrices = sizePricesMap;
      }

      // Per-size weights in grams
      const sizeWeightsMap: Record<string, number> = {};
      for (const sz of sizeDefs) {
        const key = sz === "One size" ? "default" : sz;
        const raw = form.sizeWeights?.[key] ?? "";
        const grams = parseInt(raw, 10);
        if (raw && !isNaN(grams) && grams >= 0) {
          sizeWeightsMap[key] = grams;
        }
      }
      if (Object.keys(sizeWeightsMap).length > 0) {
        dto.sizeWeights = sizeWeightsMap;
      }

      dto.currency = currency;

      // Shared variant payload — assembled once for both master modes so the
      // existing-master and new-master submit paths cannot drift.
      if (form.sizes.trim()) {
        dto.sizes = form.sizes
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (form.sku.trim()) dto.sku = form.sku.trim().toUpperCase();

      if (masterMode === "new") {
        dto.masterName = form.masterName.trim();
        dto.masterDescription = form.masterDescription.trim() || undefined;
        dto.categories = form.categories.length ? form.categories : undefined;
        dto.gender = form.gender || undefined;
        // Keep backward compat: set category from categories array for legacy callers
        if (form.categories.length === 1) dto.category = form.categories[0];
        else if (form.categories.length === 0) dto.category = undefined;
        else dto.category = form.categories[0]; // primary category for legacy callers
        dto.stockMode = form.stockMode;
      } else {
        // Attach the selected master — master creation is skipped entirely and
        // steps 2-3 (store listing, variants, pricing) run against it.
        dto.masterProductId = selectedMasterId;
      }
    }

    try {
      if (isEdit) {
        await updateMut.mutateAsync({ id: product!._id, dto });
        // Fire updateVariantStockSettings for each changed variant
        const variantUpdates = Object.entries(variantPreorders);
        if (variantUpdates.length > 0 && storeId) {
          await Promise.all(
            variantUpdates.map(([variantId, settings]) =>
              updateStockSettingsMut.mutateAsync({
                variantId,
                dto: {
                  storeId,
                  preorderEnabled: settings.preorderEnabled,
                  preorderLeadDays:
                    settings.preorderEnabled && settings.preorderLeadDays
                      ? parseInt(settings.preorderLeadDays, 10) || null
                      : null,
                },
              }),
            ),
          );
        }
        // Fire createPrice for each variant whose price was changed
        if (storeId) {
          const priceEntries = Object.entries(variantPrices).filter(([, v]) => {
            const major = parseFloat(v);
            return v !== "" && !isNaN(major) && major > 0;
          });
          if (priceEntries.length > 0) {
            await Promise.all(
              priceEntries.map(([variantId, majorStr]) =>
                createPriceMut.mutateAsync({
                  storeId,
                  dto: {
                    variantId,
                    price: Math.round(parseFloat(majorStr) * minorUnit),
                    currency,
                  },
                }),
              ),
            );
          }
        }
        // Fire updateVariant only for weights that actually differ from the
        // loaded value. An emptied field clears a previously stored weight
        // (weightGrams: null) instead of being skipped.
        const originalWeights = new Map(
          variants.map((v) => [v._id, v.weightGrams ?? null] as const),
        );
        const weightUpdates: { id: string; weightGrams: number | null }[] = [];
        for (const [variantId, raw] of Object.entries(variantWeights)) {
          const original = originalWeights.get(variantId) ?? null;
          if (raw === "") {
            if (original != null) weightUpdates.push({ id: variantId, weightGrams: null });
            continue;
          }
          const grams = parseInt(raw, 10);
          if (isNaN(grams) || grams < 0) continue;
          if (grams !== original) weightUpdates.push({ id: variantId, weightGrams: grams });
        }
        if (weightUpdates.length > 0) {
          await Promise.all(
            weightUpdates.map(({ id, weightGrams }) =>
              updateVariantMut.mutateAsync({ id, dto: { weightGrams } }),
            ),
          );
        }
        toast.success("Product updated");
      } else {
        await createMut.mutateAsync(dto);
        toast.success("Product created — master template, store listing, and variants all set up");
      }
      onClose();
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Something went wrong");
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            className="fixed top-0 right-0 h-full w-full max-w-2xl bg-card border-l border-border z-50 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-7 py-5 border-b border-border shrink-0">
              <div>
                <p
                  className="text-[10px] tracking-[0.3em] uppercase text-primary"
                  style={FONT_SANS}
                >
                  {isEdit ? "Edit Product" : "New Product"}
                </p>
                <h2 className="text-2xl font-light text-foreground mt-0.5" style={FONT_SERIF}>
                  {isEdit ? product!.title : "Create a product"}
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
              onSubmit={handleSubmit}
              id="product-form"
              className="flex-1 overflow-y-auto px-7 py-6 space-y-7"
            >
              {/* ── Step 1: Master Product Template ── */}
              {!isEdit && (
                <div className="space-y-4">
                  {/* Mode switch — attach an existing master or create a new one */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMasterMode("existing")}
                      className={`px-3 py-2.5 text-[10px] tracking-[0.15em] uppercase border transition-colors cursor-pointer ${masterMode === "existing" ? "bg-primary text-primary-foreground border-primary font-semibold" : "border-border text-muted-foreground hover:border-primary hover:text-primary"}`}
                      style={FONT_SANS}
                    >
                      Use existing master
                    </button>
                    <button
                      type="button"
                      onClick={() => setMasterMode("new")}
                      className={`px-3 py-2.5 text-[10px] tracking-[0.15em] uppercase border transition-colors cursor-pointer ${masterMode === "new" ? "bg-primary text-primary-foreground border-primary font-semibold" : "border-border text-muted-foreground hover:border-primary hover:text-primary"}`}
                      style={FONT_SANS}
                    >
                      Create new master
                    </button>
                  </div>
                  {masterMode === "existing" && (
                    <Section
                      title="Master Product Template"
                      hint="Attach a master shared across all stores and countries"
                    >
                      <Field label="Search masters">
                        <input
                          value={masterSearchInput}
                          onChange={(e) => setMasterSearchInput(e.target.value)}
                          placeholder="Search master products…"
                          className="checkout-input"
                        />
                      </Field>
                      {mastersQuery.isLoading ? (
                        <div className="space-y-2">
                          <Skeleton className="h-10 w-full" />
                          <Skeleton className="h-10 w-full" />
                        </div>
                      ) : mastersQuery.isError ? (
                        <p className="text-[10px] text-destructive" style={FONT_SANS}>
                          Could not load master products — is the backend running?
                        </p>
                      ) : (
                        <Field label="Master product *">
                          <select
                            value={selectedMasterId}
                            onChange={(e) => {
                              setSelectedMasterId(e.target.value);
                              setSelectedMasterSnapshot(
                                masters.find((m) => m.id === e.target.value) ?? null,
                              );
                            }}
                            className="checkout-input"
                          >
                            <option value="">Select a master product…</option>
                            {masters.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                                {(m.categories ?? []).length ? ` — ${m.categories.join(", ")}` : ""}
                                {m.gender ? ` · ${m.gender}` : ""}
                                {` · ${m.storeProductCount} listing${m.storeProductCount === 1 ? "" : "s"}`}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                      {masters.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3">
                          <p className="text-[10px] text-muted-foreground" style={FONT_SANS}>
                            Showing {masters.length} of {mastersTotal} master
                            {mastersTotal === 1 ? "" : "s"}
                          </p>
                          {masters.length < mastersTotal && masters.length < 1000 && (
                            <button
                              type="button"
                              onClick={() => setMasterLimit((l) => Math.min(l + 500, 1000))}
                              className="text-[10px] tracking-[0.15em] uppercase text-primary border-b border-primary pb-0.5 cursor-pointer"
                              style={FONT_SANS}
                            >
                              Load more masters
                            </button>
                          )}
                        </div>
                      )}
                      {selectedMaster && (
                        <div className="border border-border bg-muted/20 p-4 space-y-2">
                          <p
                            className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground"
                            style={FONT_SANS}
                          >
                            Selected master (read-only — edit it on the Master Products screen)
                          </p>
                          <p className="text-sm font-light text-foreground" style={FONT_SERIF}>
                            {selectedMaster.name}
                          </p>
                          {selectedMaster.description && (
                            <p
                              className="text-xs text-muted-foreground line-clamp-2"
                              style={FONT_SERIF}
                            >
                              {selectedMaster.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {(selectedMaster.categories ?? []).map((cat, i) => (
                              <span
                                key={i}
                                className="bg-primary/10 text-primary text-[9px] tracking-[0.1em] uppercase px-2 py-0.5"
                                style={FONT_SANS}
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                          <p
                            className="text-[10px] text-muted-foreground uppercase tracking-wide"
                            style={FONT_SANS}
                          >
                            {selectedMaster.gender ? `Gender: ${selectedMaster.gender} · ` : ""}
                            Stock mode:{" "}
                            {(selectedMaster.stockMode ?? "ready_stock").replace(/_/g, " ")}
                          </p>
                        </div>
                      )}
                    </Section>
                  )}
                  {masterMode === "new" && (
                    <Section
                      title="Master Product Template"
                      hint="Shared across all stores and countries — the canonical design"
                    >
                      <Field label="Master Product Name *">
                        <input
                          value={form.masterName}
                          onChange={(e) => set("masterName", e.target.value)}
                          placeholder="Adunola Wrap Dress"
                          required
                          className="checkout-input"
                        />
                      </Field>
                      <Field
                        label="Master Description"
                        hint="Template-level copy shared by every listing"
                      >
                        <textarea
                          value={form.masterDescription}
                          onChange={(e) => set("masterDescription", e.target.value)}
                          placeholder="Hand-dyed wrap silhouette designed to be re-listed across stores…"
                          rows={2}
                          className="checkout-input resize-none w-full"
                        />
                      </Field>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Field
                          label="Categories"
                          hint="Type a category, press Enter/comma to add it"
                        >
                          {/* Tag input — holds only the current in-progress word */}
                          <input
                            value={form._categoryInput ?? ""}
                            onChange={(e) => set("_categoryInput", e.target.value)}
                            onKeyDown={(e) => {
                              const raw = (form._categoryInput ?? "").trim();
                              if ((e.key === "Enter" || e.key === ",") && raw) {
                                e.preventDefault();
                                if (!form.categories.includes(raw)) {
                                  set("categories", [...form.categories, raw]);
                                }
                                set("_categoryInput", "");
                              } else if (
                                e.key === "Backspace" &&
                                !form._categoryInput &&
                                form.categories.length > 0
                              ) {
                                set("categories", form.categories.slice(0, -1));
                              }
                            }}
                            onBlur={() => {
                              const raw = (form._categoryInput ?? "").trim();
                              if (raw && !form.categories.includes(raw)) {
                                set("categories", [...form.categories, raw]);
                                set("_categoryInput", "");
                              }
                            }}
                            placeholder={
                              form.categories.length === 0
                                ? "dresses, women, occasion"
                                : "Add another…"
                            }
                            className="checkout-input"
                          />

                          {/* Chips */}
                          {form.categories.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {form.categories.map((cat, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center gap-1 bg-primary/10 text-primary text-[10px] tracking-[0.1em] uppercase px-2 py-0.5"
                                  style={FONT_SANS}
                                >
                                  {cat}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      set(
                                        "categories",
                                        form.categories.filter((_, idx) => idx !== i),
                                      )
                                    }
                                    className="hover:text-destructive cursor-pointer leading-none"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </Field>
                        <Field label="Gender">
                          <select
                            value={form.gender}
                            onChange={(e) => set("gender", e.target.value)}
                            className="checkout-input"
                          >
                            <option value="">Not specified</option>
                            <option value="men">Men</option>
                            <option value="women">Women</option>
                            <option value="unisex">Unisex</option>
                          </select>
                        </Field>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div />
                        <Field label="Stock Mode">
                          <select
                            value={form.stockMode}
                            onChange={(e) => set("stockMode", e.target.value)}
                            className="checkout-input"
                          >
                            {STOCK_MODES.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    </Section>
                  )}
                </div>
              )}

              {/* ── Step 2: Store Product Overrides ── */}
              <Section
                title={isEdit ? "Product Details" : "Store Product Listing"}
                hint={isEdit ? undefined : "Overrides the master for this specific store"}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Store Product Name *">
                    <input
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="Adunola Wrap Dress — Lagos"
                      required
                      className="checkout-input"
                    />
                  </Field>
                  <Field label="Status">
                    <select
                      value={form.status}
                      onChange={(e) => set("status", e.target.value)}
                      className="checkout-input"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Description">
                  <textarea
                    value={form.description}
                    onChange={(e) => set("description", e.target.value)}
                    placeholder="A figure-flattering wrap silhouette cut from hand-printed ankara fabric…"
                    rows={3}
                    className="checkout-input resize-none w-full"
                  />
                </Field>

                {/* Tags — master-owned; persists on create and edit */}
                <Field label="Tags" hint="Shared with the master product — Enter/comma to add">
                  {/* Tag input — holds only the current in-progress word */}
                  <input
                    value={form._tagInput ?? ""}
                    onChange={(e) => set("_tagInput", e.target.value)}
                    onKeyDown={(e) => {
                      const raw = (form._tagInput ?? "").trim();
                      if ((e.key === "Enter" || e.key === ",") && raw) {
                        e.preventDefault();
                        if (!form.tags.includes(raw)) {
                          set("tags", [...form.tags, raw]);
                        }
                        set("_tagInput", "");
                      } else if (e.key === "Backspace" && !form._tagInput && form.tags.length > 0) {
                        set("tags", form.tags.slice(0, -1));
                      }
                    }}
                    onBlur={() => {
                      const raw = (form._tagInput ?? "").trim();
                      if (raw && !form.tags.includes(raw)) {
                        set("tags", [...form.tags, raw]);
                        set("_tagInput", "");
                      }
                    }}
                    placeholder={
                      form.tags.length === 0 ? "new-arrival, ankara, editorial" : "Add another…"
                    }
                    className="checkout-input"
                  />

                  {/* Chips */}
                  {form.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {form.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-[10px] tracking-[0.1em] uppercase px-2 py-0.5"
                          style={FONT_SANS}
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() =>
                              set(
                                "tags",
                                form.tags.filter((_, idx) => idx !== i),
                              )
                            }
                            className="hover:text-destructive cursor-pointer leading-none"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </Field>

                {/* Images */}
                <Field label="Images" hint="First image is the cover — hover to reorder or replace">
                  {form.images.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                      {form.images.map((url, i) => (
                        <div
                          key={url + i}
                          className="relative group aspect-square bg-muted border border-border overflow-hidden"
                        >
                          <img
                            src={url}
                            alt={`Image ${i + 1}`}
                            className="w-full h-full object-cover"
                          />
                          {i === 0 && (
                            <span
                              className="absolute top-1 left-1 text-[8px] tracking-[0.1em] uppercase bg-primary text-primary-foreground px-1.5 py-0.5"
                              style={FONT_SANS}
                            >
                              Cover
                            </span>
                          )}
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                            <label
                              title="Replace image"
                              className="cursor-pointer text-white hover:text-primary transition-colors"
                            >
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleFileInput(e, i)}
                              />
                              <Upload size={14} />
                            </label>
                            {i > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const imgs = [...form.images];
                                  const [m] = imgs.splice(i, 1);
                                  imgs.splice(i - 1, 0, m);
                                  set("images", imgs);
                                }}
                                className="text-white hover:text-primary text-xs font-bold cursor-pointer"
                              >
                                ←
                              </button>
                            )}
                            {i < form.images.length - 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const imgs = [...form.images];
                                  const [m] = imgs.splice(i, 1);
                                  imgs.splice(i + 1, 0, m);
                                  set("images", imgs);
                                }}
                                className="text-white hover:text-primary text-xs font-bold cursor-pointer"
                              >
                                →
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeImage(i)}
                              className="text-white hover:text-destructive cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          {uploadingIdx === i && <Skeleton className="absolute inset-0" />}
                        </div>
                      ))}
                    </div>
                  )}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed transition-colors cursor-pointer flex flex-col items-center justify-center gap-3 py-6 px-4 ${dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFileInput(e)}
                    />
                    <div
                      className={`w-10 h-10 border flex items-center justify-center transition-colors ${dragOver ? "border-primary text-primary" : "border-border text-muted-foreground"}`}
                    >
                      <ImageIcon size={18} />
                    </div>
                    <p className="text-sm font-light text-muted-foreground" style={FONT_SERIF}>
                      {dragOver ? "Drop to upload" : "Drag & drop images here"}
                    </p>
                  </div>
                </Field>
              </Section>

              {/* ── Step 3: Variant / Pricing ── */}
              <Section
                title="Variants & Pricing"
                hint="Each size becomes a separate SKU. Leave sizes empty for a one-size product."
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {!isEdit && (
                    <>
                      <Field label="Base SKU" hint="Auto-appends size suffix (e.g. ADUN-S)">
                        <input
                          value={form.sku}
                          onChange={(e) => set("sku", e.target.value)}
                          placeholder="ADUN"
                          className="checkout-input"
                        />
                      </Field>
                      <Field label="Sizes (comma-separated)" hint="Each size creates a variant">
                        <input
                          value={form.sizes}
                          onChange={(e) => set("sizes", e.target.value)}
                          placeholder="XS, S, M, L, XL"
                          className="checkout-input"
                        />
                      </Field>
                    </>
                  )}
                  <Field label="Price (NGN) *">
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={form.price}
                      onChange={(e) => set("price", e.target.value)}
                      placeholder="42000"
                      required={!isEdit}
                      className="checkout-input"
                    />
                  </Field>
                </div>

                {/* Per-size stock & preorder (create mode only) */}
                {!isEdit &&
                  (() => {
                    const sizeDefs = form.sizes.trim()
                      ? form.sizes
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                      : ["One size"];
                    return (
                      <div className="mt-4 space-y-2">
                        <p
                          className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground"
                          style={FONT_SANS}
                        >
                          Stock & Price per size
                        </p>
                        <div className="border border-border divide-y divide-border">
                          {sizeDefs.map((sz) => {
                            const key = sz === "One size" ? "default" : sz;
                            const preorderOn = form.sizePreorders[key] ?? false;
                            return (
                              <div key={key} className="flex flex-col gap-2 p-3">
                                <div className="flex flex-wrap items-center gap-3">
                                  <span
                                    className="text-xs font-semibold text-foreground min-w-[3rem]"
                                    style={FONT_SANS}
                                  >
                                    {sz}
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-1">
                                    <label
                                      className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                      style={FONT_SANS}
                                    >
                                      Initial stock
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step={1}
                                      value={form.sizeStocks[key] ?? "0"}
                                      onChange={(e) =>
                                        setForm((f) => ({
                                          ...f,
                                          sizeStocks: { ...f.sizeStocks, [key]: e.target.value },
                                        }))
                                      }
                                      className="checkout-input w-20"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <label
                                      className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                      style={FONT_SANS}
                                    >
                                      Price ({currency})
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={form.sizePrices[key] ?? ""}
                                      onChange={(e) =>
                                        setForm((f) => ({
                                          ...f,
                                          sizePrices: { ...f.sizePrices, [key]: e.target.value },
                                        }))
                                      }
                                      placeholder="0.00"
                                      className="checkout-input w-24"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <label
                                      className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                      style={FONT_SANS}
                                    >
                                      Weight (g)
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step={1}
                                      value={form.sizeWeights?.[key] ?? ""}
                                      onChange={(e) =>
                                        setForm((f) => ({
                                          ...f,
                                          sizeWeights: {
                                            ...(f.sizeWeights ?? {}),
                                            [key]: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="0"
                                      className="checkout-input w-20"
                                    />
                                  </div>
                                  <AdminCheckbox
                                    checked={preorderOn}
                                    onCheckedChange={(v) =>
                                      setForm((f) => ({
                                        ...f,
                                        sizePreorders: {
                                          ...f.sizePreorders,
                                          [key]: v,
                                        },
                                      }))
                                    }
                                    label="Allow preorder"
                                  />
                                </div>
                                {preorderOn && (
                                  <div className="flex items-center gap-2 pl-0 sm:pl-16">
                                    <label
                                      className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                      style={FONT_SANS}
                                    >
                                      Lead days
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      step={1}
                                      value={form.sizeLeadDays[key] ?? ""}
                                      onChange={(e) =>
                                        setForm((f) => ({
                                          ...f,
                                          sizeLeadDays: {
                                            ...f.sizeLeadDays,
                                            [key]: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder="14"
                                      className="checkout-input w-20"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                {/* Stock & Preorder section (edit mode) */}
                {isEdit && (
                  <div className="mt-4 space-y-2">
                    <p
                      className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground"
                      style={FONT_SANS}
                    >
                      Stock, Price &amp; Preorder
                    </p>
                    {variantsQuery.isLoading ? (
                      <div className="space-y-2">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                      </div>
                    ) : variants.length === 0 ? (
                      <p className="text-xs text-muted-foreground" style={FONT_SANS}>
                        No variants found.
                      </p>
                    ) : (
                      <div className="border border-border divide-y divide-border">
                        {variants.map((v) => {
                          const sizeLabel = v.attributes?.size ?? "One size";
                          const current = variantPreorders[v._id] ?? {
                            preorderEnabled: v.preorderEnabled ?? false,
                            preorderLeadDays: String(v.preorderLeadDays ?? ""),
                          };
                          const preorderOn = current.preorderEnabled;
                          return (
                            <div key={v._id} className="flex flex-col gap-2 p-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <span
                                  className="text-xs font-semibold text-foreground min-w-[3rem]"
                                  style={FONT_SANS}
                                >
                                  {sizeLabel}
                                </span>
                                <span
                                  className="text-[10px] text-muted-foreground"
                                  style={FONT_SANS}
                                >
                                  Stock: {v.availableStock !== null ? v.availableStock : "—"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <label
                                    className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                    style={FONT_SANS}
                                  >
                                    Price ({currency})
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={
                                      variantPrices[v._id] ??
                                      (v.priceMinorUnits != null
                                        ? String(v.priceMinorUnits / minorUnit)
                                        : "")
                                    }
                                    onChange={(e) =>
                                      setVariantPrices((prev) => ({
                                        ...prev,
                                        [v._id]: e.target.value,
                                      }))
                                    }
                                    placeholder="0.00"
                                    className="checkout-input w-24"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <label
                                    className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                    style={FONT_SANS}
                                  >
                                    Weight (g)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    value={
                                      variantWeights[v._id] ??
                                      (v.weightGrams != null ? String(v.weightGrams) : "")
                                    }
                                    onChange={(e) =>
                                      setVariantWeights((prev) => ({
                                        ...prev,
                                        [v._id]: e.target.value,
                                      }))
                                    }
                                    placeholder="0"
                                    className="checkout-input w-20"
                                  />
                                </div>
                                <AdminCheckbox
                                  checked={preorderOn}
                                  onCheckedChange={(next) =>
                                    setVariantPreorders((prev) => ({
                                      ...prev,
                                      [v._id]: {
                                        ...current,
                                        preorderEnabled: next,
                                      },
                                    }))
                                  }
                                  label="Allow preorder"
                                />
                              </div>
                              {preorderOn && (
                                <div className="flex items-center gap-2 pl-0 sm:pl-16">
                                  <label
                                    className="text-[10px] tracking-[0.1em] uppercase text-muted-foreground"
                                    style={FONT_SANS}
                                  >
                                    Lead days
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={current.preorderLeadDays}
                                    onChange={(e) =>
                                      setVariantPreorders((prev) => ({
                                        ...prev,
                                        [v._id]: {
                                          ...current,
                                          preorderLeadDays: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="14"
                                    className="checkout-input w-20"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </Section>

              {/* Submit */}
              <div className="flex gap-3 pt-2 pb-4">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold cursor-pointer disabled:opacity-60"
                  style={FONT_SANS}
                >
                  {isSaving ? "Saving…" : isEdit ? "Save Changes" : "Create Product"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-3 border border-border text-xs tracking-[0.15em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  style={FONT_SANS}
                >
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  product?: ApiProduct;
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div>
        <p
          className="text-[10px] tracking-[0.25em] uppercase text-primary font-semibold"
          style={FONT_SANS}
        >
          {title}
        </p>
        {hint && (
          <p className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>
            {hint}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
        style={FONT_SANS}
      >
        {label}
        {hint && (
          <span className="ml-1 normal-case tracking-normal text-muted-foreground/60 text-[9px]">
            ({hint})
          </span>
        )}
      </label>
      {children}
    </div>
  );
}
