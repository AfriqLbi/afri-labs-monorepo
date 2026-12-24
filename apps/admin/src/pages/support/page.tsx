import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
  docText,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAssignSupportTicket,
  useAdminSupportTickets,
  useAdminUpdateSupportTicket,
  useAdminUsers,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const TICKET_STATUSES = ["open", "in_progress", "resolved", "closed"];

/** Support tickets screen (support module). */
export default function AdminSupportPage() {
  const { storeId } = useStoreScope();
  const tickets = useAdminSupportTickets({ storeId: storeId ?? undefined });
  const update = useAdminUpdateSupportTicket();
  const assign = useAdminAssignSupportTicket();
  const users = useAdminUsers({ limit: 100 });

  const [ticketId, setTicketId] = useState("");
  const [status, setStatus] = useState("in_progress");
  const [staffNotes, setStaffNotes] = useState("");
  const [staffId, setStaffId] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Support Tickets"
        description="Customer tickets raised from the storefront help page."
      />
      <ScopeBar />

      <DocTable
        loading={tickets.isLoading}
        rows={tickets.data ?? []}
        columns={[
          {
            key: "subject",
            label: "Ticket",
            render: (doc) => (
              <span>
                {docText(doc, "subject")}
                <span className="block text-muted-foreground text-[10px]">
                  {docText(doc, "channel")}
                </span>
              </span>
            ),
          },
          {
            key: "customerId",
            label: "Customer",
            render: (doc) => String(doc.customerId ?? "guest").slice(-6),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "assignedStaffId",
            label: "Assigned",
            render: (doc) => String(doc.assignedStaffId ?? "—").slice(-6),
          },
          {
            key: "createdAt",
            label: "Created",
            render: (doc) => docDate(doc, "createdAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            {TICKET_STATUSES.filter((s) => s !== String(doc.status)).map((s) => (
              <ActionButton
                key={s}
                label={s}
                onClick={() =>
                  update.mutate({
                    id: docId(doc),
                    dto: {
                      status: s as "open" | "in_progress" | "resolved" | "closed",
                    },
                  })
                }
              />
            ))}
          </div>
        )}
        empty="No support tickets in this scope."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update ticket
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Ticket id</Label>
            <Input className="h-8 text-xs" value={ticketId} onChange={(e) => setTicketId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Status</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Staff notes</Label>
            <Input className="h-8 text-xs" value={staffNotes} onChange={(e) => setStaffNotes(e.target.value)} />
          </div>
          <ActionButton
            label={update.isPending ? "Saving…" : "Update status"}
            disabled={!ticketId}
            onClick={() =>
              update.mutate({
                id: ticketId,
                dto: {
                  status: status as "open" | "in_progress" | "resolved" | "closed",
                  staffNotes: staffNotes || null,
                },
              })
            }
          />
          <div className="space-y-1 lg:col-span-3">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Assign staff user</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            >
              <option value="">Select…</option>
              {(users.data ?? []).map((u) => (
                <option key={u._id ?? u.email} value={String(u._id ?? "")}>
                  {String(u.email ?? "")}
                </option>
              ))}
            </select>
          </div>
          <ActionButton
            label={assign.isPending ? "Assigning…" : "Assign"}
            disabled={!ticketId || !staffId}
            onClick={() => assign.mutate({ id: ticketId, staffId })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
