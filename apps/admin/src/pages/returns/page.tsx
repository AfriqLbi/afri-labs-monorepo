import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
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
  useAdminApproveReturn,
  useAdminInspectReturn,
  useAdminReceiveReturn,
  useAdminResolveReturn,
  useAdminReturns,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Returns screen — approve / receive / inspect / resolve flow. */
export default function AdminReturnsPage() {
  const { storeId } = useStoreScope();
  const returns = useAdminReturns({ storeId: storeId ?? undefined });
  const approve = useAdminApproveReturn();
  const receive = useAdminReceiveReturn();
  const inspect = useAdminInspectReturn();
  const resolve = useAdminResolveReturn();

  const [returnId, setReturnId] = useState("");
  const [lineVariantId, setLineVariantId] = useState("");
  const [condition, setCondition] = useState("resaleable");
  const [resolution, setResolution] = useState("refund");
  const [staffNotes, setStaffNotes] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Returns"
        description="Return approvals, inspection and resolution (returns module)."
      />
      <ScopeBar />

      <DocTable
        loading={returns.isLoading}
        rows={returns.data ?? []}
        columns={[
          {
            key: "orderId",
            label: "Return",
            render: (doc) => String(doc.orderId ?? docId(doc)).slice(-8),
          },
          {
            key: "requestedResolution",
            label: "Requested",
            render: (doc) => <StatusPill value={doc.requestedResolution} />,
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "createdAt",
            label: "Created",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton label="Approve" onClick={() => approve.mutate(docId(doc))} />
            <ActionButton label="Receive" onClick={() => receive.mutate(docId(doc))} />
            <ActionButton
              label="Resolve"
              onClick={() =>
                resolve.mutate({
                  id: docId(doc),
                  dto: {
                    resolvedAs: String(
                      doc.requestedResolution ?? "refund",
                    ) as "refund",
                    staffNotes: staffNotes || null,
                  },
                })
              }
            />
          </div>
        )}
        empty="No returns in this scope."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Record inspection
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Return id</Label>
            <Input className="h-8 text-xs" value={returnId} onChange={(e) => setReturnId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Line variant id
            </Label>
            <Input
              className="h-8 text-xs"
              value={lineVariantId}
              onChange={(e) => setLineVariantId(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Condition</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            >
              {["resaleable", "damaged", "missing_parts"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Staff notes</Label>
            <Input className="h-8 text-xs" value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} />
          </div>
          <ActionButton
            label={inspect.isPending ? "Saving…" : "Save inspection"}
            disabled={!returnId || !lineVariantId}
            onClick={() => {
              inspect.mutate({
                id: returnId,
                dto: {
                  lines: [
                    {
                      orderLineVariantId: lineVariantId,
                      conditionOnReceipt: condition as
                        | "resaleable"
                        | "damaged"
                        | "missing_parts",
                    },
                  ],
                  staffNotes: staffNotes || null,
                },
              });
              toast.success("Inspection saved");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Resolve as
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Return id</Label>
            <Input className="h-8 text-xs" value={returnId} onChange={(e) => setReturnId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Resolution</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
            >
              {["refund", "exchange", "store_credit", "repair", "reject"].map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} />
          </div>
          <ActionButton
            label={resolve.isPending ? "Resolving…" : "Resolve"}
            disabled={!returnId}
            onClick={() =>
              resolve.mutate({
                id: returnId,
                dto: {
                  resolvedAs: resolution as "refund",
                  staffNotes: staffNotes || null,
                },
              })
            }
          />
        </CardContent>
      </Card>

      <p className="text-[10px] text-muted-foreground">
        Customers submit returns from the storefront; this screen handles the
        staff steps — approve, receive, inspect and resolve.
      </p>
    </div>
  );
}
