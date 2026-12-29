/**
 * Admin — Users
 * List staff users, create new staff, assign roles.
 * Visible to: super_admin, country_manager
 */
import { useState } from "react";
import { Plus, Pencil, ShieldCheck, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAdminUsers } from "@labi/shared/hooks/use-api-v2.ts";
import { users as usersApi } from "@labi/shared/lib/api-v2.ts";
import { useQueryClient } from "@tanstack/react-query";
import { Spinner } from "@labi/shared/components/ui/spinner.tsx";
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

const ROLE_OPTIONS = [
  "super_admin",
  "country_manager",
  "store_manager",
  "store_staff",
  "finance",
  "tailor",
];

const ROLE_COLORS: Record<string, string> = {
  super_admin: "text-primary bg-primary/10",
  country_manager: "text-blue-400 bg-blue-400/10",
  store_manager: "text-emerald-400 bg-emerald-400/10",
  store_staff: "text-muted-foreground bg-muted/60",
  finance: "text-yellow-400 bg-yellow-400/10",
  tailor: "text-violet-400 bg-violet-400/10",
};

type UserDoc = {
  _id?: string;
  id?: string;
  email: string;
  firstName: string;
  lastName: string;
  status?: string;
  roles?: { role: string; scopeType: string; scopeId?: string | null }[];
};

export default function AdminUsersPage() {
  const { canManageUsers } = useRbac();
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState("");
  const { data: users, isLoading, isError } = useAdminUsers(
    roleFilter ? { role: roleFilter } : undefined,
  );

  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    email: "",
    firstName: "",
    lastName: "",
    password: "",
    role: "store_staff" as string,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await usersApi.create({
        email: form.email,
        firstName: form.firstName,
        lastName: form.lastName,
        password: form.password,
        roles: [{ role: form.role as "store_staff", scopeType: "company" }],
      });
      toast.success("Staff user created");
      setPanelOpen(false);
      setForm({ email: "", firstName: "", lastName: "", password: "", role: "store_staff" });
      void qc.invalidateQueries({ queryKey: ["v2-admin-users"] });
    } catch (err: unknown) {
      toast.error((err as Error).message ?? "Could not create user");
    } finally {
      setSaving(false);
    }
  };

  const list = (users ?? []) as UserDoc[];

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Users"
        description="Staff accounts and role assignments"
        action={
          <div className="flex items-center gap-3">
            <div className="relative">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="checkout-input appearance-none pr-8 text-xs w-44"
                style={FONT_SANS}
              >
                <option value="">All Roles</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
            {canManageUsers && (
              <button
                onClick={() => setPanelOpen(true)}
                className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
                style={FONT_SANS}
              >
                <Plus size={13} /> New User
              </button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <div className="flex items-center gap-3 py-12 text-muted-foreground">
          <Spinner className="size-5" />
          <span className="text-sm" style={FONT_SANS}>Loading users…</span>
        </div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>
          Could not load users.
        </p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm py-12" style={FONT_SANS}>No users found.</p>
      ) : (
        <div className="bg-card border border-border">
          <div className="hidden md:grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-3 border-b border-border">
            {["Name / Email", "Primary Role", "Status", ""].map((h) => (
              <span key={h} className="text-[9px] tracking-[0.2em] uppercase text-muted-foreground" style={FONT_SANS}>{h}</span>
            ))}
          </div>
          <div className="divide-y divide-border">
            {list.map((u) => {
              const id = u._id ?? u.id ?? "";
              const primaryRole = u.roles?.[0]?.role ?? "—";
              const name = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email;
              return (
                <div key={id} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-4 items-center">
                  <div>
                    <p className="text-sm text-foreground" style={FONT_SERIF}>{name}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>{u.email}</p>
                  </div>
                  <span
                    className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit inline-flex font-semibold ${ROLE_COLORS[primaryRole] ?? "text-muted-foreground bg-muted/60"}`}
                    style={FONT_SANS}
                  >
                    <ShieldCheck size={9} className="mr-1" />
                    {primaryRole.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit inline-flex font-semibold ${u.status === "active" ? "text-emerald-400 bg-emerald-400/10" : "text-muted-foreground bg-muted/60"}`}
                    style={FONT_SANS}
                  >
                    {u.status ?? "active"}
                  </span>
                  <div />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create panel */}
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
                  <p className="text-[9px] tracking-[0.3em] uppercase text-primary mb-1" style={FONT_SANS}>New Staff User</p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>Create Account</h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  {[
                    { label: "First Name", key: "firstName" as const, placeholder: "Emeka" },
                    { label: "Last Name", key: "lastName" as const, placeholder: "Okafor" },
                    { label: "Email", key: "email" as const, placeholder: "emeka@labiafrica.com", type: "email" },
                    { label: "Temporary Password", key: "password" as const, placeholder: "Min. 8 characters", type: "password" },
                  ].map(({ label, key, placeholder, type }) => (
                    <div key={key}>
                      <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>{label}</label>
                      <input
                        type={type ?? "text"}
                        required
                        value={form[key]}
                        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="checkout-input w-full text-sm"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5" style={FONT_SANS}>Role</label>
                    <div className="relative">
                      <select
                        value={form.role}
                        onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
                        ))}
                      </select>
                      <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    </div>
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60" style={FONT_SANS}>
                      {saving ? <Spinner className="size-4" /> : null}
                      Create User
                    </button>
                    <button type="button" onClick={() => setPanelOpen(false)} className="px-6 py-3 border border-border text-xs tracking-[0.15em] uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer" style={FONT_SANS}>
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
