import { useSizeChart } from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@labi/shared/components/ui/dialog";

/** Size guide backed by GET /size-charts/:countryId. */
export default function SizeGuideModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { countryId } = useStoreScope();
  const chart = useSizeChart(countryId);

  const doc = (chart.data ?? {}) as Record<string, unknown>;
  const rows = (doc["rows"] as Record<string, string>[] | undefined) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle
            className="text-sm uppercase tracking-[0.2em]"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Size Guide
          </DialogTitle>
        </DialogHeader>
        {chart.isLoading && <p className="text-xs">Loading…</p>}
        {chart.error && (
          <p className="text-xs text-muted-foreground">
            No size chart available for this country yet.
          </p>
        )}
        {rows.length > 0 && (
          <div className="text-xs space-y-1">
            {rows.map((row, i) => (
              <div
                key={i}
                className="flex justify-between border-b border-border py-1"
              >
                {Object.entries(row).map(([k, v]) => (
                  <span key={k}>
                    <span className="text-muted-foreground">{k}: </span>
                    {v}
                  </span>
                ))}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
