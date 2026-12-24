import { useState } from "react";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import {
  useDeleteMeasurementProfile,
  useMeasurementProfiles,
  useUpsertMeasurementProfile,
} from "@labi/shared/hooks/use-api";
import { useStoreScope } from "@labi/shared/components/providers/scope";

const BASE_FIELDS = [
  { key: "bust", label: "Bust / chest" },
  { key: "waist", label: "Waist" },
  { key: "hips", label: "Hips" },
  { key: "shoulder", label: "Shoulder" },
  { key: "sleeve", label: "Sleeve" },
  { key: "inseam", label: "Inseam" },
];

/** Measurements — customer measurement profiles (measurement-profiles module). */
export default function MeasurementsPage() {
  const profiles = useMeasurementProfiles();
  const upsert = useUpsertMeasurementProfile();
  const remove = useDeleteMeasurementProfile();
  const { countryId } = useStoreScope();

  const [garmentType, setGarmentType] = useState("dress");
  const [garmentLabel, setGarmentLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Measurements
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            Your measurement profiles
          </h1>
        </div>

        <section className="space-y-3 border border-border p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Garment type</Label>
              <Input className="h-9 text-xs" value={garmentType} onChange={(e) => setGarmentType(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Label</Label>
              <Input className="h-9 text-xs" value={garmentLabel} onChange={(e) => setGarmentLabel(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {BASE_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1">
                <Label className="text-[10px] uppercase tracking-[0.15em]">
                  {field.label} (cm)
                </Label>
                <Input
                  className="h-9 text-xs"
                  value={values[field.key] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, [field.key]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Notes</Label>
            <Input className="h-9 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <Button
            className="h-9 text-[10px] uppercase tracking-[0.15em]"
            disabled={!countryId || upsert.isPending}
            onClick={() => {
              const fields = BASE_FIELDS.filter(
                (f) => values[f.key] && Number(values[f.key]) > 0,
              ).map((f) => ({
                key: f.key,
                label: f.label,
                value: Number(values[f.key]),
              }));
              if (fields.length === 0) {
                toast.error("Enter at least one measurement");
                return;
              }
              upsert.mutate({
                countryId: countryId!,
                garmentType,
                garmentLabel: garmentLabel || undefined,
                notes: notes || undefined,
                fields,
              });
              toast.success("Measurements saved");
            }}
          >
            Save profile
          </Button>
        </section>

        <section className="space-y-3">
          {(profiles.data ?? []).map((profile) => (
            <div key={String(profile._id)} className="border border-border p-4">
              <p className="text-xs">
                {String(profile.garmentLabel ?? profile.garmentType ?? "Profile")}
              </p>
              <p className="text-[10px] text-muted-foreground mt-1">
                {(profile.fields ?? [])
                  .map((f) => `${f.label}: ${f.value}cm`)
                  .join(" · ")}
              </p>
              <Button
                variant="outline"
                className="h-7 mt-2 text-[10px] uppercase tracking-[0.15em]"
                onClick={() => remove.mutate(String(profile._id))}
              >
                Delete
              </Button>
            </div>
          ))}
          {profiles.data?.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No saved profiles yet.
            </p>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
