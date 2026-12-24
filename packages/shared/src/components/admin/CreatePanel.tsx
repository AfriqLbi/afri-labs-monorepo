/**
 * CreatePanel — field-driven creation form used by backend-v2 admin screens.
 * Keeps every module's "new record" UI identical and tiny: pages declare the
 * DTO fields, the panel collects values and hands them to the mutation.
 */

import { useState, type ReactNode } from "react";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { Label } from "../ui/label.tsx";
import { Textarea } from "../ui/textarea.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select.tsx";

export type CreateField = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "textarea" | "select";
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
};

export function CreatePanel({
  title,
  fields,
  submitLabel = "Create",
  onSubmit,
  extra,
}: {
  title: string;
  fields: CreateField[];
  submitLabel?: string;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (name: string, value: string) =>
    setValues((v) => ({ ...v, [name]: value }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(values);
      setValues({});
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          className="h-8 text-[10px] uppercase tracking-[0.15em]"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Close" : title}
        </Button>
        {extra}
      </div>
      {open && (
        <div className="border border-border rounded-md p-4 space-y-3 bg-card">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => (
              <div key={field.name} className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  {field.label}
                </Label>
                {field.type === "textarea" ? (
                  <Textarea
                    value={values[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) => set(field.name, e.target.value)}
                  />
                ) : field.type === "select" ? (
                  <Select
                    value={values[field.name] ?? ""}
                    onValueChange={(v) => set(field.name, v)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={field.placeholder ?? "Select"} />
                    </SelectTrigger>
                    <SelectContent>
                      {(field.options ?? []).map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
                    value={values[field.name] ?? ""}
                    placeholder={field.placeholder}
                    onChange={(e) => set(field.name, e.target.value)}
                    className="h-8 text-xs"
                  />
                )}
              </div>
            ))}
          </div>
          {error && (
            <p className="text-[11px] text-destructive">{error}</p>
          )}
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void submit()}
            className="h-8 text-[10px] uppercase tracking-[0.15em]"
          >
            {busy ? "Saving…" : submitLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
