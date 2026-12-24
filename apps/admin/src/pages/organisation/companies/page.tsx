import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../../_components/PageHeader.tsx";
import { ActionButton, StatusPill } from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import { useAdminUserActions } from "@labi/shared/hooks/use-api.ts";
import { organisation, setCompanyId } from "@labi/shared/lib/api.ts";

/** Companies screen — company records plus the X-Company-Id pinning flow. */
export default function AdminCompaniesPage() {
  const actions = useAdminUserActions();

  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [createStatus, setCreateStatus] = useState<string | null>(null);

  const [companyId, setCompanyIdInput] = useState("");
  const [companyDoc, setCompanyDoc] = useState<Record<string, unknown> | null>(
    null,
  );

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Companies"
        description="Company records — the root scope for catalogue, coupons and suppliers."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New company
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Legal name</Label>
            <Input className="h-8 text-xs" value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </div>
          <ActionButton
            label={actions.isPending ? "Saving…" : "Create company"}
            disabled={!name}
            onClick={() => {
              actions.mutate(
                { action: "create-company", dto: { name, legalName } },
                {
                  onSuccess: (data) => {
                    const doc = (data ?? {}) as Record<string, unknown>;
                    setCreateStatus(String(doc._id ?? "created"));
                    toast.success("Company created");
                  },
                },
              );
            }}
          />
          {createStatus && (
            <p className="text-[11px] text-muted-foreground self-end">
              New id: {createStatus}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Load company by id
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Company id</Label>
              <Input
                className="h-8 text-xs"
                value={companyId}
                onChange={(e) => setCompanyIdInput(e.target.value)}
              />
            </div>
            <ActionButton
              label="Fetch"
              onClick={() => {
                organisation
                  .getCompany(companyId)
                  .then((doc) => setCompanyDoc(doc as Record<string, unknown>))
                  .catch((err: unknown) =>
                    toast.error(err instanceof Error ? err.message : "Fetch failed"),
                  );
              }}
            />
            <ActionButton
              label="Pin for requests"
              onClick={() => {
                setCompanyId(companyId);
                toast.success("Company pinned for X-Company-Id");
              }}
            />
          </div>

          {companyDoc && (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <p>
                Name: <strong>{String(companyDoc.name ?? "—")}</strong>
              </p>
              <p>
                Legal name:{" "}
                <strong>{String(companyDoc.legalName ?? "—")}</strong>
              </p>
              <p>
                Status:{" "}
                <StatusPill
                  value={String(companyDoc.status ?? "active")}
                />
              </p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Update status
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder="active / paused"
                onChange={(e) =>
                  setCompanyDoc((prev) =>
                    prev ? { ...prev, status: e.target.value } : prev,
                  )
                }
              />
            </div>
            <ActionButton
              label={actions.isPending ? "Updating…" : "Update company"}
              disabled={!companyId || !companyDoc}
              onClick={() =>
                actions.mutate({
                  action: "update-company",
                  dto: {
                    id: companyId,
                    status: String(companyDoc?.status ?? "active"),
                  },
                })
              }
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
