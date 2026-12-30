/**
 * Admin — Organisation › Countries
 * List, create, and edit countries via GET/POST/PATCH /admin/countries.
 */
import { useState } from "react";
import { Plus, Pencil, Globe, ChevronDown, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminCountries,
  useAdminCreateCountry,
  useAdminUpdateCountry,
} from "@labi/shared/hooks/use-api.ts";
import type { ApiCountry } from "@labi/shared/lib/api.ts";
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
  isoCode: string;
  currency: string;
  minorUnit: string;
  timeZone: string;
  language: string;
  returnWindowDays: string;
  status: "active" | "paused" | "archived";
};

function emptyForm(): FormState {
  return {
    name: "",
    isoCode: "",
    currency: "",
    minorUnit: "100",
    timeZone: "Africa/Lagos",
    language: "en",
    returnWindowDays: "14",
    status: "active",
  };
}

function countryToForm(c: ApiCountry): FormState {
  return {
    name: c.name,
    isoCode: c.isoCode,
    currency: c.currency,
    minorUnit: String(c.minorUnit),
    timeZone: c.timeZone,
    language: c.language,
    returnWindowDays: String(c.returnWindowDays),
    status: c.status,
  };
}

const STATUS_COLORS: Record<string, string> = {
  active: "text-emerald-400 bg-emerald-400/10",
  paused: "text-yellow-400 bg-yellow-400/10",
  archived: "text-muted-foreground bg-muted/60",
};

export default function AdminOrganisationCountriesPage() {
  const { data: countries, isLoading, isError } = useAdminCountries();
  const createCountry = useAdminCreateCountry();
  const updateCountry = useAdminUpdateCountry();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiCountry | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (c: ApiCountry) => {
    setEditing(c);
    setForm(countryToForm(c));
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dto = {
      name: form.name,
      isoCode: form.isoCode.toUpperCase(),
      currency: form.currency.toUpperCase(),
      minorUnit: parseInt(form.minorUnit, 10) || 100,
      timeZone: form.timeZone,
      language: form.language,
      returnWindowDays: parseInt(form.returnWindowDays, 10) || 14,
      gatewayPriority: [],
      guestCheckoutEnabled: true,
      marketingConsentRequired: false,
      featureFlags: {},
      status: form.status,
    };

    if (editing) {
      updateCountry.mutate(
        { id: editing._id, dto },
        {
          onSuccess: () => {
            toast.success("Country updated");
            setModalOpen(false);
          },
          onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
        },
      );
    } else {
      createCountry.mutate(dto, {
        onSuccess: () => {
          toast.success("Country created");
          setModalOpen(false);
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Error"),
      });
    }
  };

  const isPending = createCountry.isPending || updateCountry.isPending;

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>
            Organisation
          </p>
          <h1 className="text-3xl font-light text-foreground" style={FONT_SERIF}>
            Countries
          </h1>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
          style={FONT_SANS}
        >
          <Plus size={13} /> New Country
        </button>
      </div>

      {/* Table */}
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
            Could not load countries — is the backend running?
          </span>
        </div>
      ) : !countries?.length ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <Globe className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No countries configured yet
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            Add a country to start configuring your regions.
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
                  ISO Code
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Currency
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
              {countries.map((c) => (
                <TableRow key={c._id}>
                  <TableCell className="py-4">
                    <div className="flex items-center gap-2">
                      <Globe size={12} className="text-muted-foreground shrink-0" />
                      <span className="text-sm text-foreground" style={FONT_SANS}>
                        {c.name}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground font-mono">{c.isoCode}</span>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                      {c.currency}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 inline-flex w-fit font-semibold ${STATUS_COLORS[c.status] ?? ""}`}
                      style={FONT_SANS}
                    >
                      {c.status}
                    </span>
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => openEdit(c)}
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
                    {editing ? "Edit Country" : "New Country"}
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    {editing ? editing.name : "Create Country"}
                  </h2>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {[
                    { label: "Country Name", key: "name" as const, placeholder: "Nigeria" },
                    { label: "ISO Code (2-letter)", key: "isoCode" as const, placeholder: "NG" },
                    { label: "Currency Code", key: "currency" as const, placeholder: "NGN" },
                    {
                      label: "Minor Unit (e.g. 100 for kobo)",
                      key: "minorUnit" as const,
                      placeholder: "100",
                      type: "number",
                    },
                    { label: "Time Zone", key: "timeZone" as const, placeholder: "Africa/Lagos" },
                    { label: "Language Code", key: "language" as const, placeholder: "en" },
                    {
                      label: "Return Window (days)",
                      key: "returnWindowDays" as const,
                      placeholder: "14",
                      type: "number",
                    },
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
                        value={form[key]}
                        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="checkout-input w-full text-sm"
                        required={key !== "minorUnit" && key !== "returnWindowDays"}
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
                      {editing ? "Save Changes" : "Create Country"}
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
