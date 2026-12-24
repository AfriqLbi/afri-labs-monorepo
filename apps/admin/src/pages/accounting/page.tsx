import { useState } from "react";
import { PageHeader } from "../_components/PageHeader.tsx";
import { ScopeBar } from "@labi/shared/components/admin/ScopeBar.tsx";
import {
  ActionButton,
  DocTable,
  StatusPill,
  docDate,
  docId,
  docMinorUnits,
} from "@labi/shared/components/admin/DocTable.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import { Input } from "@labi/shared/components/ui/input.tsx";
import { Label } from "@labi/shared/components/ui/label.tsx";
import {
  useAdminAccountingPeriodAction,
  useAdminAccountingPeriods,
  useAdminCreateAccountingPeriod,
  useAdminCreateExpense,
  useAdminExpenseAction,
  useAdminExpenses,
  useStoreScope,
} from "@labi/shared/hooks/use-api.ts";

const CATEGORIES = ["fabric", "utilities", "salaries", "logistics", "marketing", "other"];

/** Accounting screen — monthly periods and expense approvals. */
export default function AdminAccountingPage() {
  const { storeId, countryId, currency } = useStoreScope();
  const periods = useAdminAccountingPeriods();
  const expenses = useAdminExpenses();

  const createPeriod = useAdminCreateAccountingPeriod();
  const periodAction = useAdminAccountingPeriodAction();
  const createExpense = useAdminCreateExpense();
  const expenseAction = useAdminExpenseAction();

  const [period, setPeriod] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [description, setDescription] = useState("");

  const [rejectionReason, setRejectionReason] = useState("");

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title="Accounting"
        description="Monthly close periods and expense submission / review flow."
      />
      <ScopeBar />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            New period / expense
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Period (YYYY-MM)</Label>
            <Input className="h-8 text-xs" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </div>
          <ActionButton
            label={createPeriod.isPending ? "Saving…" : "Create period"}
            disabled={!period || !/^\d{4}-\d{2}$/.test(period)}
            onClick={() =>
              createPeriod.mutate({
                period,
                storeId: storeId ?? undefined,
                countryId: countryId ?? undefined,
              })
            }
          />
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Expense category</Label>
            <select
              className="h-8 text-xs border border-border rounded px-2 bg-background"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Amount (minor)</Label>
            <Input className="h-8 text-xs" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Supplier</Label>
            <Input className="h-8 text-xs" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Description</Label>
            <Input className="h-8 text-xs" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="lg:col-span-6">
            <ActionButton
              label={createExpense.isPending ? "Saving…" : "Create expense"}
              disabled={!storeId || !countryId || !amount}
              onClick={() =>
                createExpense.mutate({
                  storeId: storeId!,
                  countryId: countryId!,
                  category,
                  amount: Number(amount),
                  currency,
                  supplier: supplierName || undefined,
                  description: description || undefined,
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <DocTable
        loading={periods.isLoading}
        rows={periods.data ?? []}
        columns={[
          { key: "period", label: "Period" },
          {
            key: "storeId",
            label: "Store",
            render: (doc) => String(doc.storeId ?? "all").slice(-6),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "closedAt",
            label: "Closed",
            render: (doc) => docDate(doc, "closedAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Export"
              onClick={() => periodAction.mutate({ action: "export", id: docId(doc) })}
            />
            {doc.status === "open" ? (
              <ActionButton
                label="Close"
                onClick={() => periodAction.mutate({ action: "close", id: docId(doc) })}
              />
            ) : (
              <ActionButton
                label="Reopen"
                onClick={() => periodAction.mutate({ action: "reopen", id: docId(doc) })}
              />
            )}
          </div>
        )}
        empty="No accounting periods yet."
      />

      <DocTable
        loading={expenses.isLoading}
        rows={expenses.data ?? []}
        columns={[
          {
            key: "category",
            label: "Expense",
            render: (doc) => (
              <span>
                {String(doc.category ?? "—")}
                <span className="block text-muted-foreground text-[10px]">
                  {String(doc.description ?? doc.supplier ?? "—").slice(0, 40)}
                </span>
              </span>
            ),
          },
          {
            key: "amount",
            label: "Amount",
            render: (doc) => docMinorUnits(doc, "amount", String(doc.currency ?? currency)),
          },
          {
            key: "status",
            label: "Status",
            render: (doc) => <StatusPill value={doc.status} />,
          },
          {
            key: "submittedAt",
            label: "Submitted",
            render: (doc) => docDate(doc, "submittedAt"),
          },
        ]}
        actions={(doc) => (
          <div className="flex justify-end gap-1">
            <ActionButton
              label="Submit"
              onClick={() => expenseAction.mutate({ action: "submit", id: docId(doc) })}
            />
            <ActionButton
              label="Approve"
              onClick={() => expenseAction.mutate({ action: "approve", id: docId(doc) })}
            />
            <ActionButton
              label="Reject"
              onClick={() =>
                expenseAction.mutate({
                  action: "reject",
                  id: docId(doc),
                  rejectionReason,
                })
              }
            />
          </div>
        )}
        empty="No expenses recorded."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
            Rejection reason (used by the Reject button)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Input
            className="h-8 text-xs"
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
