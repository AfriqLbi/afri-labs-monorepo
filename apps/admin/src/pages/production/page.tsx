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
  useAdminCancelProductionJob,
  useAdminProductionJobs,
  useAdminUpdateProductionJob,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const STAGE_INDEX: Record<string, number> = {
  cutting: 0,
  sewing: 1,
  quality_check: 2,
  ready: 3,
  delivered: 4,
};

/** Production screen — backend-v2 production-jobs module. */
export default function AdminProductionPage() {
  const { storeId } = useStoreScope();
  const jobs = useAdminProductionJobs({ storeId: storeId ?? undefined });
  const update = useAdminUpdateProductionJob();
  const cancel = useAdminCancelProductionJob();

  const [jobId, setJobId] = useState("");
  const [stage, setStage] = useState("cutting");
  const [tailorId, setTailorId] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Production Jobs"
        description="Tailoring jobs, stage progression and QC (production-jobs module)."
      />
      <ScopeBar />

      <DocTable
        loading={jobs.isLoading}
        rows={jobs.data ?? []}
        columns={[
          {
            key: "orderId",
            label: "Job",
            render: (doc) =>
              `${String(doc.orderId ?? "").slice(-6)} · ${docText(doc, "status")}`,
          },
          {
            key: "dueDate",
            label: "Due",
            render: (doc) => docDate(doc, "dueDate"),
          },
          {
            key: "assignedTailorId",
            label: "Tailor",
            render: (doc) => String(doc.assignedTailorId ?? "—").slice(-6),
          },
          {
            key: "qcStatus",
            label: "QC",
            render: (doc) => <StatusPill value={doc.qcStatus ?? "pending"} />,
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "reworkCount",
            label: "Reworks",
            render: (doc) => String(doc.reworkCount ?? 0),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Advance"
              onClick={() =>
                update.mutate({
                  id: docId(doc),
                  dto: {
                    stageIndex: Math.min(
                      (STAGE_INDEX[String(doc.status)] ?? 0) + 1,
                      4,
                    ),
                  },
                })
              }
            />
            <ActionButton label="Cancel" onClick={() => cancel.mutate(docId(doc))} />
          </div>
        )}
        empty="No production jobs for this store."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Update job
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Job id</Label>
            <Input
              className="h-8 text-xs"
              value={jobId}
              onChange={(e) => setJobId(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Stage</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              {Object.keys(STAGE_INDEX).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Assign tailor (user id)
            </Label>
            <Input
              className="h-8 text-xs"
              value={tailorId}
              onChange={(e) => setTailorId(e.target.value)}
            />
          </div>
          <ActionButton
            label={update.isPending ? "Saving…" : "Apply"}
            disabled={!jobId || update.isPending}
            onClick={() =>
              update.mutate({
                id: jobId,
                dto: {
                  stageIndex: STAGE_INDEX[stage] ?? 0,
                  assignedTailorId: tailorId || undefined,
                },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
