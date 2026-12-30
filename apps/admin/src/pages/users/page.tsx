/**
 * Admin — Users
 * List staff users, create new staff, assign roles.
 * Visible to: super_admin, country_manager
 */
import { useState } from "react";
import { Plus, ShieldCheck, ChevronDown, Users, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  useAdminUsers,
  useAdminAssignUserRole,
  useAdminCreateUser,
} from "@labi/shared/hooks/use-api-v2.ts";
import { useAdminCountries, useAdminStores } from "@labi/shared/hooks/use-api.ts";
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
import { PageHeader } from "../_components/PageHeader.tsx";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import type { RoleEntry, StaffRole } from "@labi/shared/lib/api-v2.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;
const FONT_SERIF = { fontFamily: "'Cormorant Garamond', serif" } as const;

const ROLE_OPTIONS: StaffRole[] = [
  "super_admin",
  "country_manager",
  "store_manager",
  "store_staff",
  "finance",
  "tailor",
  "customer",
];

const ROLE_COLORS: Record<string, string> = {
  super_admin: "text-primary bg-primary/10",
  country_manager: "text-blue-400 bg-blue-400/10",
  store_manager: "text-emerald-400 bg-emerald-400/10",
  store_staff: "text-muted-foreground bg-muted/60",
  finance: "text-yellow-400 bg-yellow-400/10",
  tailor: "text-violet-400 bg-violet-400/10",
  customer: "text-muted-foreground bg-muted/60",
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
  const [roleFilter, setRoleFilter] = useState("");
  const {
    data: users,
    isLoading,
    isError,
  } = useAdminUsers(roleFilter ? { role: roleFilter } : undefined);

  // Create user panel
  const [createOpen, setCreateOpen] = useState(false);
  const createUser = useAdminCreateUser();
  const [createForm, setCreateForm] = useState({
    email: "",
    firstName: "",
    lastName: "",
    password: "",
    role: "store_staff" as StaffRole,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    createUser.mutate(
      {
        email: createForm.email,
        firstName: createForm.firstName,
        lastName: createForm.lastName,
        password: createForm.password,
        roles: [{ role: createForm.role, scopeType: "company" }],
      },
      {
        onSuccess: () => {
          toast.success("Staff user created");
          setCreateOpen(false);
          setCreateForm({
            email: "",
            firstName: "",
            lastName: "",
            password: "",
            role: "store_staff",
          });
        },
        onError: (err: unknown) => toast.error((err as Error).message ?? "Could not create user"),
      },
    );
  };

  // Assign role panel
  const [assignTarget, setAssignTarget] = useState<UserDoc | null>(null);
  const assignRole = useAdminAssignUserRole();
  const { data: countries } = useAdminCountries();
  const [scopeCountryId, setScopeCountryId] = useState("");
  const { data: scopeStores } = useAdminStores(scopeCountryId || undefined);
  const [assignForm, setAssignForm] = useState<{
    role: StaffRole;
    scopeType: "company" | "country" | "store";
    scopeId: string;
  }>({ role: "store_staff", scopeType: "company", scopeId: "" });

  const openAssign = (u: UserDoc) => {
    setAssignTarget(u);
    const existing = u.roles?.[0];
    setAssignForm({
      role: (existing?.role as StaffRole) ?? "store_staff",
      scopeType: (existing?.scopeType as "company" | "country" | "store") ?? "company",
      scopeId: existing?.scopeId ?? "",
    });
  };

  const handleAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    const id = assignTarget._id ?? assignTarget.id ?? "";
    const roleEntry: RoleEntry = {
      role: assignForm.role,
      scopeType: assignForm.scopeType,
      scopeId: assignForm.scopeType !== "company" ? assignForm.scopeId : undefined,
    };
    assignRole.mutate(
      { id, roles: [roleEntry] },
      {
        onSuccess: () => {
          toast.success("Role assigned");
          setAssignTarget(null);
        },
        onError: (err: unknown) => toast.error((err as Error).message ?? "Could not assign role"),
      },
    );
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
                {ROLE_OPTIONS.filter((r) => r !== "customer").map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={12}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
            </div>
            {canManageUsers && (
              <button
                onClick={() => setCreateOpen(true)}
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
        <AdminTableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <div className="flex items-center gap-3 py-12 text-destructive">
          <AlertTriangle className="size-5" />
          <span className="text-sm" style={FONT_SANS}>
            Could not load users — check your connection and permissions.
          </span>
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <Users className="size-10 text-muted-foreground" />
          <p className="text-2xl font-light text-muted-foreground" style={FONT_SERIF}>
            No users found
          </p>
          <p className="text-sm text-muted-foreground" style={FONT_SANS}>
            {roleFilter
              ? "Try a different role filter, or"
              : "Create a staff account to get started."}
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Name / Email
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Primary Role
                </TableHead>
                <TableHead className="text-[9px] tracking-[0.2em] uppercase" style={FONT_SANS}>
                  Scope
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
              {list.map((u) => {
                const id = u._id ?? u.id ?? "";
                const primaryRole = u.roles?.[0]?.role ?? "—";
                const scopeType = u.roles?.[0]?.scopeType ?? "—";
                const scopeId = u.roles?.[0]?.scopeId;
                const name = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email;
                return (
                  <TableRow key={id}>
                    <TableCell className="py-4">
                      <p className="text-sm text-foreground" style={FONT_SERIF}>
                        {name}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>
                        {u.email}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit inline-flex items-center gap-1 font-semibold ${ROLE_COLORS[primaryRole] ?? "text-muted-foreground bg-muted/60"}`}
                        style={FONT_SANS}
                      >
                        <ShieldCheck size={9} />
                        {primaryRole.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs text-muted-foreground" style={FONT_SANS}>
                        {scopeType}
                        {scopeId ? ` · ${scopeId.slice(-8)}` : ""}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-[9px] tracking-[0.1em] uppercase px-2 py-0.5 w-fit inline-flex font-semibold ${u.status === "active" || !u.status ? "text-emerald-400 bg-emerald-400/10" : "text-muted-foreground bg-muted/60"}`}
                        style={FONT_SANS}
                      >
                        {u.status ?? "active"}
                      </span>
                    </TableCell>
                    <TableCell>
                      {canManageUsers && (
                        <button
                          onClick={() => openAssign(u)}
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                          style={FONT_SANS}
                        >
                          <ShieldCheck size={12} /> Assign Role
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

      {/* Create user panel */}
      <AnimatePresence>
        {createOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={() => setCreateOpen(false)}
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
                    New Staff User
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    Create Account
                  </h2>
                </div>
                <form onSubmit={handleCreate} className="space-y-4">
                  {[
                    { label: "First Name", key: "firstName" as const, placeholder: "Emeka" },
                    { label: "Last Name", key: "lastName" as const, placeholder: "Okafor" },
                    {
                      label: "Email",
                      key: "email" as const,
                      placeholder: "emeka@labiafrica.com",
                      type: "email",
                    },
                    {
                      label: "Temporary Password",
                      key: "password" as const,
                      placeholder: "Min. 8 characters",
                      type: "password",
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
                        required
                        value={createForm[key]}
                        onChange={(e) => setCreateForm((p) => ({ ...p, [key]: e.target.value }))}
                        placeholder={placeholder}
                        className="checkout-input w-full text-sm"
                      />
                    </div>
                  ))}
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Role
                    </label>
                    <div className="relative">
                      <select
                        value={createForm.role}
                        onChange={(e) =>
                          setCreateForm((p) => ({ ...p, role: e.target.value as StaffRole }))
                        }
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        {ROLE_OPTIONS.filter((r) => r !== "customer").map((r) => (
                          <option key={r} value={r}>
                            {r.replace(/_/g, " ")}
                          </option>
                        ))}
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
                      disabled={createUser.isPending}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {createUser.isPending ? <Spinner className="size-4" /> : null}
                      Create User
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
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

      {/* Assign role panel */}
      <AnimatePresence>
        {assignTarget && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={() => setAssignTarget(null)}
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
                    Assign Role
                  </p>
                  <h2 className="text-2xl font-light text-foreground" style={FONT_SERIF}>
                    {`${assignTarget.firstName ?? ""} ${assignTarget.lastName ?? ""}`.trim() ||
                      assignTarget.email}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1" style={FONT_SANS}>
                    {assignTarget.email}
                  </p>
                </div>
                <form onSubmit={handleAssign} className="space-y-4">
                  <div>
                    <label
                      className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                      style={FONT_SANS}
                    >
                      Role
                    </label>
                    <div className="relative">
                      <select
                        value={assignForm.role}
                        onChange={(e) =>
                          setAssignForm((p) => ({ ...p, role: e.target.value as StaffRole }))
                        }
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r.replace(/_/g, " ")}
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
                      Scope Type
                    </label>
                    <div className="relative">
                      <select
                        value={assignForm.scopeType}
                        onChange={(e) =>
                          setAssignForm((p) => ({
                            ...p,
                            scopeType: e.target.value as "company" | "country" | "store",
                            scopeId: "",
                          }))
                        }
                        className="checkout-input w-full text-sm appearance-none pr-8"
                      >
                        <option value="company">Company (global)</option>
                        <option value="country">Country</option>
                        <option value="store">Store</option>
                      </select>
                      <ChevronDown
                        size={12}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                    </div>
                  </div>
                  {assignForm.scopeType === "country" && (
                    <div>
                      <label
                        className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                        style={FONT_SANS}
                      >
                        Country
                      </label>
                      <div className="relative">
                        <select
                          required
                          value={assignForm.scopeId}
                          onChange={(e) =>
                            setAssignForm((p) => ({ ...p, scopeId: e.target.value }))
                          }
                          className="checkout-input w-full text-sm appearance-none pr-8"
                        >
                          <option value="">Select country…</option>
                          {(countries ?? []).map((c) => (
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
                  )}
                  {assignForm.scopeType === "store" && (
                    <div className="space-y-4">
                      <div>
                        <label
                          className="block text-[10px] tracking-[0.15em] uppercase text-muted-foreground mb-1.5"
                          style={FONT_SANS}
                        >
                          Country
                        </label>
                        <div className="relative">
                          <select
                            value={scopeCountryId}
                            onChange={(e) => {
                              setScopeCountryId(e.target.value);
                              setAssignForm((p) => ({ ...p, scopeId: "" }));
                            }}
                            className="checkout-input w-full text-sm appearance-none pr-8"
                          >
                            <option value="">Select country…</option>
                            {(countries ?? []).map((c) => (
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
                          Store
                        </label>
                        <div className="relative">
                          <select
                            required
                            value={assignForm.scopeId}
                            onChange={(e) =>
                              setAssignForm((p) => ({ ...p, scopeId: e.target.value }))
                            }
                            disabled={!scopeCountryId}
                            className="checkout-input w-full text-sm appearance-none pr-8 disabled:opacity-50"
                          >
                            <option value="">Select store…</option>
                            {(scopeStores ?? []).map((s) => (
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
                    </div>
                  )}
                  <div className="flex gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={assignRole.isPending}
                      className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 text-xs tracking-[0.15em] uppercase font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-60"
                      style={FONT_SANS}
                    >
                      {assignRole.isPending ? <Spinner className="size-4" /> : null}
                      Assign Role
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignTarget(null)}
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
