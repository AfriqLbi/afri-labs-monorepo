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
  docMinorUnits,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { CreatePanel } from "@labi/shared/components/admin/CreatePanel.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAssignCustomRequest,
  useAdminCancelCustomRequest,
  useAdminCreateQuote,
  useAdminCustomRequestQuotes,
  useAdminCustomRequests,
  useAdminSendQuote,
  useAdminUpdateCustomRequest,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

export default function AdminCustomOrdersPage() {
  const { storeId, countryId, currency, companyId } = useStoreScope();
  const requests = useAdminCustomRequests({
    storeId: storeId ?? undefined,
  });
  const assign = useAdminAssignCustomRequest();
  const cancel = useAdminCancelCustomRequest();
  const createQuote = useAdminCreateQuote();
  const sendQuote = useAdminSendQuote();
  const updateRequest = useAdminUpdateCustomRequest();

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const [selected, setSelected] = useState<string | null>(null);
  const quotes = useAdminCustomRequestQuotes(selected);
  const [staffId, setStaffId] = useState("");

  const [quoteLines, setQuoteLines] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("");
  const [validUntil, setValidUntil] = useState("");

  void companyId;

  const rows = requests.data ?? [];

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Custom Requests"
        description="Tailoring requests and quote workflow (custom-requests module)."
      />
      <ScopeBar />

      <DocTable
        loading={requests.isLoading}
        rows={rows}
        columns={[
          {
            key: "title",
            label: "Request",
            render: (doc) => (
              <button
                className="text-primary hover:underline text-left"
                onClick={() => setSelected(docId(doc) || null)}
              >
                {docText(doc, "title")}
              </button>
            ),
          },
          {
            key: "guestEmail",
            label: "Customer",
            render: (doc) =>
              String(doc.customerId ?? doc.guestEmail ?? "—").slice(0, 24),
          },
          {
            key: "budget",
            label: "Budget",
            render: (doc) => docMinorUnits(doc, "budget", String(doc.currency ?? currency)),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "assignedStaffId",
            label: "Assigned",
            render: (doc) => String(doc.assignedStaffId ?? "—").slice(0, 12),
          },
          {
            key: "createdAt",
            label: "Received",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Cancel"
              onClick={() => cancel.mutate(docId(doc))}
            />
          </div>
        )}
        empty="No custom requests for this store yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update request (PATCH /custom-requests/:id)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Request id
            </Label>
            <Input
              className="h-8 text-xs"
              value={selected ?? ""}
              onChange={(e) => setSelected(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Title</Label>
            <Input className="h-8 text-xs" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input
              className="h-8 text-xs"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-8 text-xs" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </div>
          <div className="lg:col-span-4">
            <ActionButton
              label={updateRequest.isPending ? "Saving…" : "Save request"}
              disabled={!selected || updateRequest.isPending}
              onClick={() =>
                updateRequest.mutate({
                  id: selected!,
                  dto: {
                    title: editTitle || undefined,
                    description: editDescription || undefined,
                    notes: editNotes || undefined,
                  },
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Assign staff
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Request id
            </Label>
            <Input
              className="h-8 text-xs w-56"
              value={selected ?? ""}
              onChange={(e) => setSelected(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Staff user id
            </Label>
            <Input
              className="h-8 text-xs w-56"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            />
          </div>
          <ActionButton
            label={assign.isPending ? "Assigning…" : "Assign"}
            disabled={!selected || !staffId || assign.isPending}
            onClick={() => {
              assign.mutate({ id: selected!, staffId });
              toast.success("Assignment sent");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New quote
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Request id
              </Label>
              <Input
                className="h-8 text-xs"
                value={selected ?? ""}
                onChange={(e) => setSelected(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Lines (JSON)
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder='[{"description":"Ankara set","qty":1,"unitPrice":4500000,"currency":"NGN"}]'
                value={quoteLines}
                onChange={(e) => setQuoteLines(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Delivery fee (minor)
              </Label>
              <Input
                className="h-8 text-xs"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Valid until
              </Label>
              <Input
                type="date"
                className="h-8 text-xs"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>
          </div>
          <ActionButton
            label={createQuote.isPending ? "Saving…" : "Create quote"}
            disabled={!selected || !quoteLines || createQuote.isPending}
            onClick={() => {
              let parsed: unknown;
              try {
                parsed = JSON.parse(quoteLines);
              } catch {
                toast.error("Lines must be valid JSON");
                return;
              }
              createQuote.mutate({
                customRequestId: selected!,
                storeId: storeId ?? undefined,
                countryId: countryId ?? undefined,
                lines: parsed as never,
                deliveryFee: deliveryFee ? Number(deliveryFee) : undefined,
                currency,
                validUntil: validUntil
                  ? new Date(validUntil).toISOString()
                  : new Date(Date.now() + 7 * 86_400_000).toISOString(),
              });
            }}
          />
        </CardContent>
      </Card>

      {selected && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Quotes for {selected.slice(-6)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DocTable
              loading={quotes.isLoading}
              rows={quotes.data ?? []}
              columns={[
                { key: "version", label: "Version" },
                {
                  key: "total",
                  label: "Total",
                  render: (doc) =>
                    docMinorUnits(doc, "total", String(doc.currency ?? currency)),
                },
                {
                  key: "status",
                  label: "Status",
                  render: (doc) => <StatusPill value={doc.status} />,
                },
                {
                  key: "validUntil",
                  label: "Valid until",
                  render: (doc) => docDate(doc, "validUntil"),
                },
              ]}
              actions={(doc) => (
                <ActionButton
                  label={sendQuote.isPending ? "Sending…" : "Send"}
                  onClick={() => sendQuote.mutate({ crId: selected!, qId: docId(doc) })}
                />
              )}
              empty="No quotes yet."
            />
          </CardContent>
        </Card>
      )}

      <CreatePanel
        title="What the screens cover"
        fields={[]}
        onSubmit={async () => undefined}
        extra={
          <p className="text-[10px] text-muted-foreground">
            Accept/reject quote endpoints are customer-facing; staff actions
            here are assign, cancel, create quote and send quote.
          </p>
        }
      />
    </div>
  );
}
