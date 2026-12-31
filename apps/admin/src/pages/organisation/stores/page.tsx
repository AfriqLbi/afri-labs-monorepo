/**
 * Admin — Organisation › Stores
 * List, create, and edit stores per country.
 */
import { useState } from "react";
import { Plus, Pencil, Store, ChevronDown, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminCountries,
  useAdminStores,
  useAdminCreateStore,
  useAdminUpdateStore,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiStore } from "@labi/shared/lib/api.ts";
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

type FormState = {
  name: string;
  countryId: string;
  address: string;
  phone: string;
  email: string;
  status: "active" | "paused" | "archived";
};

function emptyForm(countryId = ""): FormState {
  return { name: "", countryId, address: "", phone: "", email: "", status: "active" };
}

function storeToForm(s: ApiStore): FormState {
  return {
    name: s.name,
    countryId: s.countryId,
    address: s.address ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    status: s.status,
  };
}

const STATUS_COLORS: Record<string, string> = {
  active: "text-emerald-400 bg-emerald-400/10",
  paused: "text-yellow-400 bg-yellow-400/10",
  archived: "text-muted-foreground bg-muted/60",
};

export default function AdminOrganisationStoresPage() {
  const { data: countries } = useAdminCountries();
  const [selectedCountry, setSelectedCountry] = useState("");
  const { data: stores, isLoading, isError } = useAdminStores(selectedCountry || undefined);
  const createStore = useAdminCreateStore();
  const updateStore = useAdminUpdateStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiStore | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(selectedCountry));
    setModalOpen(true);
  };

  const openEdit = (s: ApiStore) => {
    setEditing(s);
    setForm(storeToForm(s));
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dto = {
      name: form.name,
      countryId: form.countryId,
      address: form.address || undefined,
      phone: form.phone || undefined,
      notificationEmail: form.email || undefined,
      status: form.status,
    };

    if (editing) {
      updateStore.mutate(
        { id: editing._id, dto },
        {
          onSuccess: () => {
            toast.success("Store updated");
            setModalOpen(false);
          },
          onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
        },
      );
    } else {
      createStore.mutate(dto, {
        onSuccess: () => {
          toast.success("Store created");
          setModalOpen(false);
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      });
    }
  };

  const isPending = createStore.isPending || updateStore.isPending;

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
            Organisation
          </p>
          <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
            Stores
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {/* Country filter */}
          <div className="relative">
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="checkout-input text-xs appearance-none pr-8 w-44"
            >
              <option value="">All Countries</option>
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
          <button
            onClick={openCreate}
            disabled={!selectedCountry}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-40"
            style={FONT_SANS}
          >
            <Plus size={13} /> New Store
          </button>
        </div>
      </div>

      {!selectedCountry ? (
        <p className="text-muted-foreground text-sm py-8" style={FONT_SANS}>
          Select a country to view its stores.
        </p>
      ) : isLoading ? (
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
            Could not load stores.
          </span>
        </div>
      ) : !stores?.length ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <Store className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No stores for this country yet
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Create a store to start managing inventory and orders.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Name
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Address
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
              {stores.map((s) => (
                <TableRow key={s._id}>
                  <TableCell className="py-4">
                    <div className="flex items-center gap-2">
                      <Store size={12} className="text-muted-foreground shrink-0" />
                      <span className="text-sm text-foreground" style={FONT_SANS}>
                        {s.name}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {s.address ?? "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 inline-flex w-fit font-semibold ${STATUS_COLORS[s.status] ?? ""}`}
                      style={FONT_SANS}
                    >
                      {s.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => openEdit(s)}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                      style={FONT_SANS}
                    >
                      <Pencil size={12} /> Edit
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Modal */}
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
              <div className="p-8 space-y-6">
                <div>
                  <p
                    className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1"
                    style={FONT_SANS}
                  >
                    {editing ? "Edit Store" : "New Store"}
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    {editing ? editing.name : "Create Store"}
                  </h2>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Country
                    </label>
                    <div className="relative">
                      <select
                        value={form.countryId}
                        onChange={(e) => setForm((p) => ({ ...p, countryId: e.target.value }))}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                        required
                      >
                        <option value="">Select country…</option>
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

                  {[
                    {
                      label: "Store Name",
                      key: "name" as const,
                      placeholder: "Lagos Island Store",
                      required: true,
                    },
                    {
                      label: "Address",
                      key: "address" as const,
                      placeholder: "123 Broad St, Lagos Island",
                    },
                    { label: "Phone", key: "phone" as const, placeholder: "+234 801 000 0000" },
                    {
                      label: "Email",
                      key: "email" as const,
                      placeholder: "lagos@labiafrica.com",
                      type: "email",
                    },
                  ].map(({ label, key, placeholder, required, type }) => (
                    <div key={key}>
                      <label
                        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                        style={FONT_SANS}
                      >
                        {label}
                      </label>
                      <input
                        type={type ?? "text"}
                        value={form[key]}
                        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="checkout-input w-full text-sm"
                        required={required}
                      />
                    </div>
                  ))}

                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Status
                    </label>
                    <div className="relative">
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, status: e.target.value as FormState["status"] }))
                        }
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="archived">Archived</option>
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
                      disabled={isPending}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {isPending ? <Spinner className="size-4" /> : null}
                      {editing ? "Save Changes" : "Create Store"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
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
