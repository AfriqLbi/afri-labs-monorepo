import { useState } from "react";
import { toast } from "sonner";
import { useParams } from "react-router-dom";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import {
  useGroupOrderByToken,
  useJoinGroupOrder,
} from "@labi/shared/hooks/use-api-v2";

/** Public group-order join page — GET /group-orders/join/:token + POST join. */
export default function GroupOrderJoinPage() {
  const { token = "" } = useParams();
  const group = useGroupOrderByToken(token || null);
  const join = useJoinGroupOrder();

  const [name, setName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");

  const doc = (group.data ?? {}) as Record<string, unknown>;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-xl mx-auto px-4 py-12 space-y-6">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Group order
        </p>
        <h1
          className="text-3xl font-light"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          {String(doc.name ?? "Join the group order")}
        </h1>
        <p className="text-xs text-muted-foreground">
          {String(doc.spec ?? "")}
        </p>
        <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          Members {((doc.members as unknown[]) ?? []).length} · min qty{" "}
          {String(doc.minQty ?? "—")} · deadline{" "}
          {String(doc.deadline ?? "").slice(0, 10)}
        </p>

        {group.error && (
          <p className="text-xs text-destructive">
            This join link is invalid or has expired.
          </p>
        )}

        <section className="space-y-3 border border-border p-5">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Your name</Label>
            <Input className="h-9 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Email</Label>
            <Input
              type="email"
              className="h-9 text-xs"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
            />
          </div>
          <Button
            className="h-10 text-[10px] uppercase tracking-[0.2em]"
            disabled={!name || !guestEmail || !doc._id || join.isPending}
            onClick={() => {
              join.mutate(
                {
                  id: String(doc._id),
                  dto: { name, guestEmail },
                },
                { onSuccess: () => toast.success("You joined the group order") },
              );
            }}
          >
            Join this order
          </Button>
        </section>
      </main>
      <Footer />
    </div>
  );
}
