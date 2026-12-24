import { useState } from "react";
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
  useAdminCreateGroupOrder,
  useAdminGroupOrderAction,
  useAdminGroupOrders,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Group orders screen — collective orders with a public join link. */
export default function AdminGroupOrdersPage() {
  const { storeId, countryId } = useStoreScope();
  const groups = useAdminGroupOrders({ storeId: storeId ?? undefined });
  const create = useAdminCreateGroupOrder();
  const action = useAdminGroupOrderAction();

  const [name, setName] = useState("");
  const [spec, setSpec] = useState("");
  const [minQty, setMinQty] = useState("10");
  const [deadline, setDeadline] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [payMode, setPayMode] = useState("organiser_pays");

  const [groupId, setGroupId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [memberSpec, setMemberSpec] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Group Orders"
        description="Collective orders members join through a shareable token link."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New group order
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Spec</Label>
            <Input
              className="h-8 text-xs"
              placeholder="Aso-oke set, indigo, size per member"
              value={spec}
              onChange={(e) => setSpec(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Min qty</Label>
            <Input className="h-8 text-xs" value={minQty} onChange={(e) => setMinQty(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Deadline</Label>
            <Input type="date" className="h-8 text-xs" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Event date</Label>
            <Input type="date" className="h-8 text-xs" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Pay mode</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={payMode}
              onChange={(e) => setPayMode(e.target.value)}
            >
              {["organiser_pays", "members_pay"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create group order"}
              disabled={!storeId || !countryId || !name || !spec || !deadline}
              onClick={() =>
                create.mutate({
                  storeId,
                  countryId,
                  name,
                  spec,
                  minQty: Number(minQty) || 1,
                  deadline: new Date(deadline).toISOString(),
                  eventDate: eventDate ? new Date(eventDate).toISOString() : null,
                  payMode,
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={groups.isLoading}
        rows={groups.data ?? []}
        columns={[
          { key: "name", label: "Group" },
          {
            key: "spec",
            label: "Spec",
            render: (doc) => String(doc.spec ?? "—").slice(0, 40),
          },
          {
            key: "members",
            label: "Members",
            render: (doc) => String(((doc.members as unknown[]) ?? []).length),
          },
          {
            key: "minQty",
            label: "Min qty",
            render: (doc) => String(doc.minQty ?? "—"),
          },
          {
            key: "deadline",
            label: "Deadline",
            render: (doc) => docDate(doc, "deadline"),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "joinUrl",
            label: "Join link",
            render: (doc) =>
              doc.joinUrl ? (
                <a
                  className="text-primary hover:underline"
                  href={String(doc.joinUrl)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Copy / open
                </a>
              ) : (
                "—"
              ),
          },
        ]}
        actions={(doc) => (
          <ActionButton
            label="Close"
            onClick={() => action.mutate({ action: "close", id: docId(doc) })}
          />
        )}
        empty="No group orders yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update member spec
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Group id</Label>
            <Input className="h-8 text-xs" value={groupId} onChange={(e) => setGroupId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Member id</Label>
            <Input className="h-8 text-xs" value={memberId} onChange={(e) => setMemberId(e.target.value)} />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Individual spec</Label>
            <Input className="h-8 text-xs" value={memberSpec} onChange={(e) => setMemberSpec(e.target.value)} />
          </div>
          <ActionButton
            label={action.isPending ? "Saving…" : "Save spec"}
            disabled={!groupId || !memberId}
            onClick={() =>
              action.mutate({
                action: "member-spec",
                id: groupId,
                memberId,
                individualSpec: memberSpec,
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
