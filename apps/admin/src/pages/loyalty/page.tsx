import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docId,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminCreateEarnRule,
  useAdminEarnRules,
  useAdminUpdateEarnRule,
  useLoyaltyAccountLookup,
  useStoreCreditActions,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const TRIGGERS = ["order_placed", "referral_completed"];

/** Loyalty screen — earn rules, account lookup and store-credit actions. */
export default function AdminLoyaltyPage() {
  const { storeId, countryId, currency } = useStoreScope();
  const rules = useAdminEarnRules();
  const createRule = useAdminCreateEarnRule();
  const updateRule = useAdminUpdateEarnRule();

  const [triggerEvent, setTriggerEvent] = useState("order_placed");
  const [pointsPerMinorUnit, setPointsPerMinorUnit] = useState("");
  const [fixedPoints, setFixedPoints] = useState("");

  const [customerId, setCustomerId] = useState("");
  const account = useLoyaltyAccountLookup(customerId || null);

  const [ruleId, setRuleId] = useState("");
  const [ruleActive, setRuleActive] = useState("true");

  const [creditAmount, setCreditAmount] = useState("");
  const [creditReason, setCreditReason] = useState("");
  const creditActions = useStoreCreditActions();

  const accountDoc = (account.data ?? {}) as Record<string, unknown>;

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Loyalty & Store Credit"
        description="Earn rules, customer balances and manual credit adjustments."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New earn rule
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Trigger</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={triggerEvent}
              onChange={(e) => setTriggerEvent(e.target.value)}
            >
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              Points per minor unit
            </Label>
            <Input
              className="h-8 text-xs"
              value={pointsPerMinorUnit}
              onChange={(e) => setPointsPerMinorUnit(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Fixed points</Label>
            <Input className="h-8 text-xs" value={fixedPoints} onChange={(e) => setFixedPoints(e.target.value)} />
          </div>
          <ActionButton
            label={createRule.isPending ? "Saving…" : "Create rule"}
            disabled={!pointsPerMinorUnit && !fixedPoints}
            onClick={() => {
              createRule.mutate({
                storeId: storeId ?? undefined,
                countryId: countryId ?? undefined,
                triggerEvent: triggerEvent as "order_placed",
                pointsPerMinorUnit: pointsPerMinorUnit
                  ? Number(pointsPerMinorUnit)
                  : null,
                fixedPoints: fixedPoints ? Number(fixedPoints) : null,
                isActive: true,
              });
              toast.success("Earn rule created");
            }}
          />
        </CardContent>
      </Card>

      <DocTable
        loading={rules.isLoading}
        rows={rules.data ?? []}
        columns={[
          {
            key: "triggerEvent",
            label: "Trigger",
            render: (doc) => <StatusPill value={doc.triggerEvent} />,
          },
          {
            key: "pointsPerMinorUnit",
            label: "Pts / minor unit",
            render: (doc) =>
              doc.pointsPerMinorUnit != null
                ? String(doc.pointsPerMinorUnit)
                : "—",
          },
          {
            key: "fixedPoints",
            label: "Fixed points",
            render: (doc) =>
              doc.fixedPoints != null ? String(doc.fixedPoints) : "—",
          },
          {
            key: "isActive",
            label: "Active",
            render: (doc) => (
              <StatusPill value={doc.isActive ? "active" : "inactive"} />
            ),
          },
        ]}
        actions={(doc) => (
          <ActionButton
            label={doc.isActive === false ? "Activate" : "Deactivate"}
            onClick={() =>
              updateRule.mutate({
                id: docId(doc),
                dto: { isActive: doc.isActive === false },
              })
            }
          />
        )}
        empty="No earn rules yet."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Customer lookup
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Customer user id
              </Label>
              <Input
                className="h-8 text-xs"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Rule id</Label>
              <Input className="h-8 text-xs" value={ruleId} onChange={(e) => setRuleId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Rule active</Label>
              <select
                className="h-8 text-xs border border-border rounded px-2 bg-background"
                value={ruleActive}
                onChange={(e) => setRuleActive(e.target.value)}
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            </div>
            <ActionButton
              label={updateRule.isPending ? "Updating…" : "Update rule"}
              disabled={!ruleId}
              onClick={() =>
                updateRule.mutate({
                  id: ruleId,
                  dto: { isActive: ruleActive === "true" },
                })
              }
            />
          </div>

          {account.data && (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <p>
                Points: <strong>{String(accountDoc.points ?? 0)}</strong>
              </p>
              <p>
                Tier: <strong>{String(accountDoc.tier ?? "—")}</strong>
              </p>
              <p>
                Transactions:{" "}
                <strong>
                  {((accountDoc.transactions as unknown[]) ?? []).length}
                </strong>
              </p>
            </div>
          )}
          {account.error && (
            <p className="text-[11px] text-destructive">
              Lookup failed:{" "}
              {account.error instanceof Error ? account.error.message : "unknown"}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">
                Credit amount (minor)
              </Label>
              <Input className="h-8 text-xs" value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
            </div>
            <div className="space-y-1 lg:col-span-2">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Reason</Label>
              <Input className="h-8 text-xs" value={creditReason} onChange={(e) => setCreditReason(e.target.value)} />
            </div>
            <ActionButton
              label={creditActions.isPending ? "Applying…" : `Credit ${currency}`}
              disabled={!customerId || !storeId || !countryId || !creditAmount || !creditReason}
              onClick={() =>
                creditActions.mutate({
                  action: "credit",
                  customerId,
                  dto: {
                    storeId,
                    countryId,
                    amount: Number(creditAmount),
                    reason: creditReason,
                  },
                })
              }
            />
          </div>
          <p className="text-[10px] text-muted-foreground">
            Store-credit balance reads (GET /customers/:id/store-credit) expect a
            JSON body, which browsers cannot send with GET — a query-param variant
            is needed on the backend before a balance column can appear here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
