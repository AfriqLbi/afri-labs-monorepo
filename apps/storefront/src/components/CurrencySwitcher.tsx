import { useCurrency } from "@labi/shared/components/providers/currency";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@labi/shared/components/ui/select";

/** Switcher limited to the currencies of enabled countries. */
export default function CurrencySwitcher() {
  const { activeCurrency, enabledCurrencies, setCurrency } = useCurrency();
  if (enabledCurrencies.length <= 1) return null;

  return (
    <Select value={activeCurrency} onValueChange={setCurrency}>
      <SelectTrigger
        className="h-7 w-[86px] text-[10px] border-border"
        aria-label="Currency"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {enabledCurrencies.map((code) => (
          <SelectItem key={code} value={code}>
            {code}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
