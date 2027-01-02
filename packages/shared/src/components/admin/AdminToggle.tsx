/**
 * AdminToggle — the shared admin boolean controls.
 *
 *   AdminSwitch   — Radix toggle rendered as a square-cornered track with a
 *                   thumb that sits LEFT when off and RIGHT when on.
 *   AdminCheckbox — Radix checkbox with square styling.
 *
 * Both are presentational and controlled: callers own the state and pass
 * `checked` plus an `onCheckedChange` setter.
 */
import type * as React from "react";
import { Toggle } from "../ui/toggle.tsx";
import { Checkbox } from "../ui/checkbox.tsx";
import { cn } from "../../lib/utils.ts";

const FONT_SANS = { fontFamily: "'Montserrat', sans-serif" } as const;

export function AdminSwitch({
  checked,
  onCheckedChange,
  label,
  hint,
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-4", className)}>
      {(label || hint) && (
        <div>
          {label && (
            <p className="text-xs text-foreground" style={FONT_SANS}>
              {label}
            </p>
          )}
          {hint && (
            <p className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>
              {hint}
            </p>
          )}
        </div>
      )}
      {/* Track: thumb LEFT = off, thumb RIGHT = on */}
      <Toggle
        pressed={checked}
        onPressedChange={onCheckedChange}
        disabled={disabled}
        role="switch"
        aria-checked={checked}
        aria-label={label ?? hint}
        className={cn(
          "relative w-11 h-6 rounded-none px-0 min-w-0 justify-start shrink-0",
          "bg-muted border border-border hover:bg-muted",
          "data-[state=on]:bg-primary data-[state=on]:border-primary",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "block w-5 h-5 rounded-none bg-white shadow transition-transform duration-200",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </Toggle>
    </div>
  );
}

export function AdminCheckbox({
  checked,
  onCheckedChange,
  label,
  hint,
  name,
  disabled,
  className,
  labelClassName,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: React.ReactNode;
  hint?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
  labelClassName?: string;
}) {
  const control = (
    <Checkbox
      checked={checked}
      onCheckedChange={(v) => onCheckedChange(v === true)}
      disabled={disabled}
      aria-label={typeof label === "string" ? label : name}
      className="rounded-none border-border data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
    />
  );

  if (label == null && hint == null) {
    return <div className={cn("flex items-center", className)}>{control}</div>;
  }

  return (
    <label className={cn("flex items-center gap-2 cursor-pointer select-none", className)}>
      {control}
      {typeof label === "string" ? (
        <span
          className={cn(
            "text-[10px] tracking-[0.1em] uppercase text-muted-foreground",
            labelClassName,
          )}
          style={FONT_SANS}
        >
          {label}
        </span>
      ) : (
        label
      )}
      {hint && (
        <span className="text-[10px] text-muted-foreground mt-0.5" style={FONT_SANS}>
          {hint}
        </span>
      )}
    </label>
  );
}
