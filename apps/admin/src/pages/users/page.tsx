import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAssignRoles,
  useAdminCreateUser,
  useAdminSetWholesale,
  useAdminUsers,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";
import { userName, userRole, type RoleEntry } from "@labi/shared/lib/api.ts";

const ROLE_OPTIONS = [
  "super_admin",
  "country_manager",
  "store_manager",
  "store_staff",
  "finance",
  "tailor",
  "customer",
];

const SCOPE_OPTIONS = ["company", "country", "store"];

/** Users screen — staff/customer administration (auth module /users routes). */
export default function AdminUsersPage() {
  const { countries, countryId, storeId, companyId } = useStoreScope();
  const users = useAdminUsers({ limit: 100 });
  const create = useAdminCreateUser();
  const assign = useAdminAssignRoles();
  const setWholesale = useAdminSetWholesale();

  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("store_staff");

  const [userId, setUserId] = useState("");
  const [assignRole, setAssignRole] = useState("store_staff");
  const [scopeType, setScopeType] = useState("store");
  const [scopeId, setScopeId] = useState("");

  const rows = users.data ?? [];

  const effectiveScopeId =
    scopeId ||
    (scopeType === "store" ? (storeId ?? "") : scopeType === "country" ? (countryId ?? "") : (companyId ?? ""));

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Users"
        description="Create accounts, assign scoped roles and toggle wholesale pricing."
      />

      <DocTable
        loading={users.isLoading}
        rows={rows as unknown as Record<string, unknown>[]}
        columns={[
          {
            key: "email",
            label: "User",
            render: (doc) => (
              <span>
                {String(doc.email ?? "")}
                <span className="block text-muted-foreground text-[10px]">
                  {String(doc.firstName ?? "")} {String(doc.lastName ?? "")}
                </span>
              </span>
            ),
          },
          {
            key: "roles",
            label: "Roles",
            render: (doc) =>
              ((doc.roles as RoleEntry[]) ?? [])
                .map((r) => `${r.role}@${r.scopeType}`)
                .join(", ") || "—",
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status ?? "active"} />,
          },
          {
            key: "isWholesale",
            label: "Wholesale",
            render: (doc) => <StatusPill value={doc.isWholesale ? "yes" : "no"} />,
          },
          {
            key: "createdAt",
            label: "Joined",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label={doc.isWholesale ? "Clear wholesale" : "Set wholesale"}
              onClick={() => setWholesale.mutate({ id: docId(doc), isWholesale: !doc.isWholesale })}
            />
          </div>
        )}
        empty="No users visible to your scope."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Create user
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Email</Label>
            <Input className="h-8 text-xs" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">First name</Label>
            <Input className="h-8 text-xs" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Last name</Label>
            <Input className="h-8 text-xs" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Password</Label>
            <Input
              type="password"
              className="h-8 text-xs"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Role</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <ActionButton
            label={create.isPending ? "Creating…" : "Create user"}
            disabled={!email || !firstName || !lastName || !password}
            onClick={() => {
              const entry: RoleEntry = {
                role: role as RoleEntry["role"],
                scopeType: role === "customer" ? "company" : scopeType as RoleEntry["scopeType"],
                scopeId: role === "customer" ? null : effectiveScopeId || null,
              };
              create.mutate({
                email,
                firstName,
                lastName,
                password,
                roles: [entry],
              });
              toast.success("User created");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Assign roles
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">User id</Label>
            <Input className="h-8 text-xs" value={userId} onChange={(e) => setUserId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Role</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={assignRole}
              onChange={(e) => setAssignRole(e.target.value)}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Scope</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={scopeType}
              onChange={(e) => setScopeType(e.target.value)}
            >
              {SCOPE_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Scope id (optional)
            </Label>
            <Input
              className="h-8 text-xs"
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
              placeholder={effectiveScopeId || "scope id"}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Store (if store scope)</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={scopeType === "store" ? (scopeId || (storeId ?? "")) : ""}
              onChange={(e) => {
                setScopeType("store");
                setScopeId(e.target.value);
              }}
            >
              <option value="">Select…</option>
              {countries.flatMap((c) =>
                c.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {c.name} · {s.name}
                  </option>
                )),
              )}
            </select>
          </div>
          <ActionButton
            label={assign.isPending ? "Assigning…" : "Assign role"}
            disabled={!userId || !effectiveScopeId}
            onClick={() =>
              assign.mutate({
                id: userId,
                roles: [
                  {
                    role: assignRole as RoleEntry["role"],
                    scopeType: scopeType as RoleEntry["scopeType"],
                    scopeId: effectiveScopeId || null,
                  },
                ],
              })
            }
          />
        </CardContent>
      </Card>

      <p className="text-[10px] text-muted-foreground">
        Signed-in users: {rows.length}. Example display name mapping:{" "}
        {rows[0] ? userName(rows[0]) : "—"} ({rows[0] ? userRole(rows[0]) : "—"}).
      </p>
    </div>
  );
}
