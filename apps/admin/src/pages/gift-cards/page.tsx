import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useGiftCardLookup,
  useIssueGiftCard,
  useRedeemGiftCard,
  useVoidGiftCard,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

/** Gift cards screen — issue, lookup, redeem and void. */
export default function AdminGiftCardsPage() {
  const { companyId, countryId, storeId, currency } = useStoreScope();
  const issue = useIssueGiftCard();
  const redeem = useRedeemGiftCard();
  const voidCard = useVoidGiftCard();
  const [lookupCode, setLookupCode] = useState("");
  const lookup = useGiftCardLookup(lookupCode || null);

  const [code, setCode] = useState("");
  const [initialValue, setInitialValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const [redeemCode, setRedeemCode] = useState("");
  const [appliedAmount, setAppliedAmount] = useState("");
  const [orderId, setOrderId] = useState("");

  const card = (lookup.data ?? {}) as Record<string, unknown>;

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Gift Cards"
        description="Issue codes, check balances, redeem against orders and void."
      />
      <ScopeBar showStore={false} />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Issue gift card
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Code</Label>
            <Input className="h-8 text-xs" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Initial value (minor)</Label>
            <Input className="h-8 text-xs" value={initialValue} onChange={(e) => setInitialValue(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Expires</Label>
            <Input type="date" className="h-8 text-xs" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>
          <ActionButton
            label={issue.isPending ? "Issuing…" : "Issue card"}
            disabled={!companyId || !code || !initialValue}
            onClick={() => {
              issue.mutate({
                code,
                companyId: companyId!,
                storeId: storeId ?? undefined,
                countryId: countryId ?? undefined,
                currency,
                initialValue: Number(initialValue),
                expiresAt: expiresAt
                  ? new Date(expiresAt).toISOString()
                  : undefined,
              });
              toast.success("Gift card issued");
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Lookup code
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Code</Label>
              <Input className="h-8 text-xs w-56" value={lookupCode} onChange={(e) => setLookupCode(e.target.value)} />
            </div>
          </div>
          {lookup.data && (
            <DocTable
              rows={[card]}
              columns={[
                { key: "code", label: "Code" },
                {
                  key: "initialValue",
                  label: "Initial",
                  render: (doc) => String(doc.initialValue ?? 0),
                },
                {
                  key: "balance",
                  label: "Balance (minor)",
                  render: (doc) => String(doc.balance ?? 0),
                },
                {
                  key: "status",
                  label: "Status",
                  render: (doc) => <StatusPill value={doc.status} />,
                },
                {
                  key: "expiresAt",
                  label: "Expires",
                  render: (doc) => docDate(doc, "expiresAt"),
                },
              ]}
              actions={(doc) => (
                <ActionButton
                  label="Void"
                  onClick={() => voidCard.mutate(String(doc.code ?? ""))}
                />
              )}
            />
          )}
          {lookup.error && (
            <p className="text-[11px] text-destructive">
              Lookup failed:{" "}
              {lookup.error instanceof Error ? lookup.error.message : "unknown"}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Redeem against order
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Code</Label>
            <Input className="h-8 text-xs" value={redeemCode} onChange={(e) => setRedeemCode(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Applied amount (minor)</Label>
            <Input className="h-8 text-xs" value={appliedAmount} onChange={(e) => setAppliedAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Order id</Label>
            <Input className="h-8 text-xs" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <ActionButton
            label={redeem.isPending ? "Redeeming…" : "Redeem"}
            disabled={!redeemCode || !appliedAmount || !orderId}
            onClick={() =>
              redeem.mutate({
                code: redeemCode,
                appliedAmount: Number(appliedAmount),
                orderId,
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
