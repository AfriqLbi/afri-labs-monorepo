import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  docId,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreateLookbook,
  useAdminDeleteLookbook,
  useAdminUpdateLookbook,
  useAdminLookbooks,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";
import { media } from "@labi/shared/lib/api.ts";
import { toast } from "sonner";

/** Lookbook management screen (lookbooks module). */
export default function AdminLookbookPage() {
  const { companyId, countryId } = useStoreScope();
  const lookbooks = useAdminLookbooks();
  const create = useAdminCreateLookbook();
  const update = useAdminUpdateLookbook();
  const remove = useAdminDeleteLookbook();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState("");

  const [editId, setEditId] = useState("");
  const [editTitle, setEditTitle] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Lookbook"
        description="Published lookbooks shown on the storefront."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New lookbook
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Title</Label>
            <Input className="h-8 text-xs" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input
              className="h-8 text-xs"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Cover URL</Label>
            <Input className="h-8 text-xs" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <ActionButton
              label={create.isPending ? "Saving…" : "Create"}
              disabled={!companyId || !countryId || !title}
              onClick={() =>
                create.mutate({
                  companyId: companyId!,
                  countryId: countryId!,
                  title,
                  description: description || undefined,
                  coverImageUrl: coverUrl || undefined,
                })
              }
            />
            <label className="text-[10px] uppercase tracking-[0.15em] text-primary cursor-pointer self-center">
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await media.upload(file, "labiafrica/lookbooks");
                    setCoverUrl(url);
                    toast.success("Cover uploaded");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Upload failed");
                  }
                }}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={lookbooks.isLoading}
        rows={lookbooks.data ?? []}
        columns={[
          { key: "title", label: "Title" },
          { key: "description", label: "Description" },
          {
            key: "coverImageUrl",
            label: "Cover",
            render: (doc) =>
              doc.coverImageUrl ? (
                <a
                  className="text-primary hover:underline"
                  href={String(doc.coverImageUrl)}
                  target="_blank"
                  rel="noreferrer"
                >
                  View
                </a>
              ) : (
                "—"
              ),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Retitle"
              onClick={() => {
                setEditId(docId(doc));
                setEditTitle(String(doc.title ?? ""));
              }}
            />
            <ActionButton label="Delete" onClick={() => remove.mutate(docId(doc))} />
          </div>
        )}
        empty="No lookbooks yet."
      />

      {editId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Edit title
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Lookbook id</Label>
              <Input className="h-8 text-xs" value={editId} onChange={(e) => setEditId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">New title</Label>
              <Input className="h-8 text-xs" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <ActionButton
              label={update.isPending ? "Saving…" : "Save"}
              disabled={update.isPending}
              onClick={() => {
                update.mutate({ id: editId, dto: { title: editTitle } });
                setEditId("");
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
