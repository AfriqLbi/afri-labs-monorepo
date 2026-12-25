import { useState } from "react";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import { Textarea } from "@labi/shared/components/ui/textarea";
import {
  useAdminSupportTickets,
  useCreateSupportTicket,
} from "@labi/shared/hooks/use-api-v2";
import { useStoreScope } from "@labi/shared/components/providers/scope";

/** Support page — raise a ticket and list the ones you can see. */
export default function SupportPage() {
  const { storeId, countryId } = useStoreScope();
  const tickets = useAdminSupportTickets({
    storeId: storeId ?? undefined,
  });
  const create = useCreateSupportTicket();

  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [channel, setChannel] = useState<"web" | "email" | "whatsapp">("web");
  const [orderId, setOrderId] = useState("");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Support
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            How can we help?
          </h1>
        </div>

        <section className="space-y-3 border border-border p-5">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Subject</Label>
            <Input className="h-9 text-xs" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Details</Label>
            <Textarea
              className="text-xs min-h-24"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Channel</Label>
              <select
                className="h-9 text-xs border border-border rounded px-2 bg-background w-full"
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as "web" | "email" | "whatsapp")
                }
              >
                {["web", "email", "whatsapp"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Order id (optional)
              </Label>
              <Input className="h-9 text-xs" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
            </div>
          </div>
          <Button
            className="h-10 text-[10px] uppercase tracking-[0.2em]"
            disabled={!storeId || !countryId || !subject || !description}
            onClick={() => {
              create.mutate({
                storeId: storeId!,
                countryId: countryId!,
                subject,
                description,
                channel,
                orderId: orderId || null,
              });
              toast.success("Ticket created");
              setSubject("");
              setDescription("");
            }}
          >
            Open a ticket
          </Button>
        </section>

        <section className="space-y-2">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Tickets visible to you
          </p>
          {(tickets.data ?? []).map((ticket) => (
            <div key={String(ticket._id)} className="border border-border p-4 text-xs">
              <p>{String(ticket.subject ?? "Ticket")}</p>
              <p className="text-[10px] text-muted-foreground mt-1">
                status {String(ticket.status ?? "open")} ·{" "}
                {String(ticket.createdAt ?? "").slice(0, 10)}
              </p>
            </div>
          ))}
          {tickets.data?.length === 0 && (
            <p className="text-xs text-muted-foreground">No tickets yet.</p>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
