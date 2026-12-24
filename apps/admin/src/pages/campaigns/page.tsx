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
  useAdminCampaignAction,
  useAdminCampaigns,
  useAdminCreateCampaign,
  useAdminCreateSegment,
  useAdminSegmentPreview,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const TEMPLATE_TYPES = ["plain", "html", "promo"];

/** Campaigns screen — newsletter campaigns and audience segments. */
export default function AdminCampaignsPage() {
  const { storeId, countryId } = useStoreScope();
  const campaigns = useAdminCampaigns();
  const createCampaign = useAdminCreateCampaign();
  const campaignAction = useAdminCampaignAction();
  const createSegment = useAdminCreateSegment();
  const previewSegment = useAdminSegmentPreview();

  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [htmlBody, setHtmlBody] = useState("");
  const [templateType, setTemplateType] = useState("html");
  const [scheduledAt, setScheduledAt] = useState("");

  const [segmentName, setSegmentName] = useState("");
  const [segmentFilters, setSegmentFilters] = useState("");
  const [segmentId, setSegmentId] = useState("");
  const [previewCount, setPreviewCount] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Campaigns"
        description="Newsletter campaigns, sending and audience segments."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New campaign
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Name</Label>
            <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Subject</Label>
            <Input className="h-8 text-xs" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1 lg:col-span-2">
            <Label className="text-[10px] uppercase tracking-[0.15em]">HTML body</Label>
            <Input className="h-8 text-xs" value={htmlBody} onChange={(e) => setHtmlBody(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Template</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={templateType}
              onChange={(e) => setTemplateType(e.target.value)}
            >
              {TEMPLATE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Scheduled</Label>
            <Input type="date" className="h-8 text-xs" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={createCampaign.isPending ? "Saving…" : "Create campaign"}
              disabled={!name || !subject}
              onClick={() => {
                createCampaign.mutate({
                  name,
                  subject,
                  htmlBody,
                  templateType,
                  segmentId: null,
                  scheduledAt: scheduledAt
                    ? new Date(scheduledAt).toISOString()
                    : null,
                  status: "draft",
                  storeId: storeId ?? null,
                  countryId: countryId ?? null,
                });
                toast.success("Campaign created");
              }}
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={campaigns.isLoading}
        rows={campaigns.data ?? []}
        columns={[
          { key: "name", label: "Campaign" },
          { key: "subject", label: "Subject" },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "recipientCount",
            label: "Recipients",
            render: (doc) =>
              doc.recipientCount != null ? String(doc.recipientCount) : "—",
          },
          {
            key: "sentAt",
            label: "Sent",
            render: (doc) => docDate(doc, "sentAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Send"
              onClick={() => campaignAction.mutate({ action: "send", id: docId(doc) })}
            />
            <ActionButton
              label="Cancel"
              onClick={() => campaignAction.mutate({ action: "cancel", id: docId(doc) })}
            />
          </div>
        )}
        empty="No campaigns yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Segments
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Segment name</Label>
              <Input className="h-8 text-xs" value={segmentName} onChange={(e) => setSegmentName(e.target.value)} />
            </div>
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Filters (JSON array)
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder='[{"field":"country","op":"eq","value":"NG"}]'
                value={segmentFilters}
                onChange={(e) => setSegmentFilters(e.target.value)}
              />
            </div>
            <ActionButton
              label={createSegment.isPending ? "Saving…" : "Create segment"}
              disabled={!segmentName}
              onClick={() => {
                let filters: unknown = [];
                try {
                  filters = segmentFilters ? JSON.parse(segmentFilters) : [];
                } catch {
                  toast.error("Filters must be valid JSON");
                  return;
                }
                createSegment.mutate({
                  name: segmentName,
                  description: null,
                  filters,
                });
              }}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Segment id</Label>
              <Input className="h-8 text-xs" value={segmentId} onChange={(e) => setSegmentId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Preview result</Label>
              <Input className="h-8 text-xs" value={previewCount} readOnly />
            </div>
            <ActionButton
              label={previewSegment.isPending ? "Loading…" : "Preview audience"}
              disabled={!segmentId}
              onClick={() => {
                previewSegment.mutate(segmentId, {
                  onSuccess: (data) => {
                    const doc = (data ?? {}) as Record<string, unknown>;
                    setPreviewCount(String(doc.count ?? doc.total ?? "done"));
                  },
                });
              }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
