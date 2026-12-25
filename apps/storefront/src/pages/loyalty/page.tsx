import { useState } from "react";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import {
  useGenerateReferralCode,
  useMyLoyaltyAccount,
  useMyReferralCodes,
  useRedeemLoyaltyPoints,
} from "@labi/shared/hooks/use-api-v2";
import { useStoreScope } from "@labi/shared/components/providers/scope";

/** Loyalty page — points balance, referral codes and redemption. */
export default function LoyaltyPage() {
  const account = useMyLoyaltyAccount();
  const codes = useMyReferralCodes();
  const generate = useGenerateReferralCode();
  const redeem = useRedeemLoyaltyPoints();
  const { storeId, countryId } = useStoreScope();

  const [points, setPoints] = useState("");
  const [rate, setRate] = useState("100");

  const doc = (account.data ?? {}) as Record<string, unknown>;
  const transactions = (doc.transactions as Record<string, unknown>[]) ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Loyalty
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            Points & referrals
          </h1>
        </div>

        <section className="grid gap-4 sm:grid-cols-3 border border-border p-5">
          <div>
            <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Points
            </p>
            <p className="text-2xl font-light mt-1">{String(doc.points ?? 0)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Tier
            </p>
            <p className="text-2xl font-light mt-1">{String(doc.tier ?? "—")}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
              Transactions
            </p>
            <p className="text-2xl font-light mt-1">{transactions.length}</p>
          </div>
        </section>

        <section className="space-y-3 border border-border p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Redeem points
          </p>
          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Points</Label>
              <Input className="h-9 text-xs" value={points} onChange={(e) => setPoints(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Minor units per point
              </Label>
              <Input className="h-9 text-xs" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <Button
              className="h-9 text-[10px] uppercase tracking-[0.15em]"
              disabled={!points || redeem.isPending}
              onClick={() => {
                redeem.mutate({
                  points: Number(points),
                  redemptionRateMinorUnits: Number(rate) || 100,
                  storeId: storeId ?? undefined,
                  countryId: countryId ?? undefined,
                });
                toast.success("Redemption requested");
              }}
            >
              Redeem
            </Button>
          </div>
        </section>

        <section className="space-y-3 border border-border p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Your referral codes
          </p>
          <Button
            variant="outline"
            className="h-9 text-[10px] uppercase tracking-[0.15em]"
            disabled={generate.isPending}
            onClick={() => generate.mutate()}
          >
            Generate a code
          </Button>
          <div className="space-y-1">
            {(codes.data ?? []).map((code) => (
              <div key={String(code._id ?? code.code)} className="text-xs">
                <span className="text-primary">{String(code.code ?? "")}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · used {String(code.usageCount ?? 0)}
                </span>
              </div>
            ))}
            {codes.data?.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No referral codes yet.
              </p>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
