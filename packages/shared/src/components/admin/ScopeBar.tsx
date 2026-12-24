/**
 * ScopeBar — country / store switcher for backend-v2 admin screens.
 * Nearly every operations endpoint is scoped by storeId (+ countryId), so the
 * bar sits at the top of each page and persists its choice.
 */

import { useStoreScope } from "../providers/scope.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select.tsx";

export function ScopeBar({
  showStore = true,
}: {
  showStore?: boolean;
}) {
  const { countries, countryId, storeId, setCountryId, setStoreId, currency } =
    useStoreScope();

  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <div className="flex items-center gap-2">
        <span className="uppercase tracking-[0.15em] text-muted-foreground">
          Country
        </span>
        <Select value={countryId ?? ""} onValueChange={setCountryId}>
          <SelectTrigger className="w-[180px] h-8 text-xs">
            <SelectValue placeholder="Select country" />
          </SelectTrigger>
          <SelectContent>
            {countries.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name} ({c.currency})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {showStore && (
        <div className="flex items-center gap-2">
          <span className="uppercase tracking-[0.15em] text-muted-foreground">
            Store
          </span>
          <Select value={storeId ?? ""} onValueChange={setStoreId}>
            <SelectTrigger className="w-[200px] h-8 text-xs">
              <SelectValue placeholder="Select store" />
            </SelectTrigger>
            <SelectContent>
              {(countries.find((c) => c.id === countryId)?.stores ?? []).map(
                (s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
      )}
      {currency && (
        <span className="text-muted-foreground uppercase tracking-[0.15em]">
          {currency}
        </span>
      )}
    </div>
  );
}
