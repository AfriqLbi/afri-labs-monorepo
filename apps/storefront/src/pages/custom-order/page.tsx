import { useState } from "react";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import { Textarea } from "@labi/shared/components/ui/textarea";
import { useAuth } from "@labi/shared/hooks/use-auth";
import { useStoreScope } from "@labi/shared/components/providers/scope";
import { customRequests, media } from "@labi/shared/lib/api";
import { useCurrency } from "@labi/shared/components/providers/currency";

/** Custom order page — submits a tailoring request (custom-requests module). */
export default function CustomOrderPage() {
  const { storeId, countryId } = useStoreScope();
  const { isAuthenticated } = useAuth();
  const { activeCurrency } = useCurrency();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!storeId || !countryId) {
      toast.error("Store scope is still loading");
      return;
    }
    if (!title || !description) {
      toast.error("Add a title and description");
      return;
    }
    setBusy(true);
    try {
      await customRequests.create({
        storeId,
        countryId,
        guestEmail: isAuthenticated ? undefined : guestEmail || undefined,
        title,
        description,
        referenceImageUrls: imageUrl ? [imageUrl] : undefined,
        budget: budget ? Number(budget) : undefined,
        currency: activeCurrency,
      });
      toast.success("Request sent — we will reply with a quote");
      setTitle("");
      setDescription("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Custom orders
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            Commission a piece
          </h1>
          <p className="text-xs text-muted-foreground mt-2">
            Describe the garment, attach references and our studio will send a
            quote you can accept and pay online.
          </p>
        </div>

        <section className="space-y-3 border border-border p-5">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Title</Label>
            <Input className="h-9 text-xs" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Textarea
              className="text-xs min-h-28"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {!isAuthenticated && (
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Your email</Label>
              <Input
                type="email"
                className="h-9 text-xs"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
              />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Budget (minor units)
              </Label>
              <Input className="h-9 text-xs" value={budget} onChange={(e) => setBudget(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Reference image URL</Label>
              <Input className="h-9 text-xs" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
            </div>
          </div>
          <label className="text-[10px] uppercase tracking-[0.15em] text-primary cursor-pointer block">
            Upload reference
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const url = await media.upload(file, "labiafrica/custom");
                  setImageUrl(url);
                  toast.success("Reference uploaded");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Upload failed");
                }
              }}
            />
          </label>
          <Button
            className="h-10 text-[10px] uppercase tracking-[0.2em]"
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? "Sending…" : "Send request"}
          </Button>
        </section>
      </main>
      <Footer />
    </div>
  );
}
