/**
 * DocTable — renders backend-v2 documents (loose Mongo docs) in a consistent
 * admin table. Columns map a key to a cell renderer; helpers below coerce the
 * common ObjectId / Date / minor-unit shapes the API returns.
 */

import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table.tsx";
import { Skeleton } from "../ui/skeleton.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";

export type AdminDoc = Record<string, unknown>;

export type DocColumn = {
  key: string;
  label: string;
  render?: (doc: AdminDoc) => ReactNode;
};

export function docId(doc: AdminDoc): string {
  return String(doc["_id"] ?? doc["id"] ?? "");
}

export function docText(doc: AdminDoc, key: string): string {
  const value = doc[key];
  if (value == null) return "—";
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return String(obj["name"] ?? obj["title"] ?? obj["code"] ?? docId(obj));
  }
  return String(value);
}

export function docDate(doc: AdminDoc, key: string): string {
  const value = doc[key];
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

export function docMinorUnits(
  doc: AdminDoc,
  key: string,
  currency = "NGN",
): string {
  const value = Number(doc[key] ?? 0);
  const symbol =
    currency === "USD"
      ? "$"
      : currency === "GBP"
        ? "£"
        : currency === "GHS"
          ? "₵"
          : currency === "KES"
            ? "KSh"
            : currency === "ZAR"
              ? "R"
              : "₦";
  return `${symbol}${(value / 100).toLocaleString("en-NG", {
    minimumFractionDigits: currency === "NGN" ? 0 : 2,
    maximumFractionDigits: currency === "NGN" ? 0 : 2,
  })}`;
}

export function StatusPill({ value }: { value: unknown }) {
  const text = String(value ?? "—");
  return (
    <Badge
      variant="outline"
      className="text-[10px] uppercase tracking-[0.1em] whitespace-nowrap"
    >
      {text.replace(/_/g, " ")}
    </Badge>
  );
}

export function ActionButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-7 text-[10px] uppercase tracking-[0.1em]"
      onClick={onClick}
      disabled={disabled}
    >
      {label}
    </Button>
  );
}

export function DocTable({
  columns,
  rows,
  loading,
  empty = "Nothing here yet.",
  actions,
}: {
  columns: DocColumn[];
  rows: AdminDoc[];
  loading?: boolean;
  empty?: string;
  actions?: (doc: AdminDoc) => ReactNode;
}) {
  return (
    <div className="border border-border rounded-md overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead
                key={col.key}
                className="text-[10px] uppercase tracking-[0.15em]"
              >
                {col.label}
              </TableHead>
            ))}
            {actions && (
              <TableHead className="text-right text-[10px] uppercase tracking-[0.15em]">
                Actions
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={columns.length + (actions ? 1 : 0)}>
                <div className="space-y-2 p-2">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-5 w-full" />
                  ))}
                </div>
              </TableCell>
            </TableRow>
          )}
          {!loading && rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length + (actions ? 1 : 0)}
                className="text-center text-muted-foreground text-xs py-8"
              >
                {empty}
              </TableCell>
            </TableRow>
          )}
          {!loading &&
            rows.map((row) => (
              <TableRow key={docId(row) || JSON.stringify(row).slice(0, 40)}>
                {columns.map((col) => (
                  <TableCell key={col.key} className="text-xs align-top">
                    {col.render ? col.render(row) : docText(row, col.key)}
                  </TableCell>
                ))}
                {actions && (
                  <TableCell className="text-right">{actions(row)}</TableCell>
                )}
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}
