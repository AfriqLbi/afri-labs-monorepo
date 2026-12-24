import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import { useAuth } from "@labi/shared/hooks/use-auth";
import {
  useMarketingConsent,
  useUpdateProfile,
} from "@labi/shared/hooks/use-api";

/** Account hub — profile, marketing consent and links to loyalty/orders. */
export default function AccountPage() {
  const { user, logout } = useAuth();
  const updateProfile = useUpdateProfile();
  const consent = useMarketingConsent();

  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-2xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p
            className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Account
          </p>
          <h1
            className="text-3xl font-light mt-1"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            {user?.email ?? "Your account"}
          </h1>
        </div>

        <section className="space-y-3 border border-border p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Profile
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">First name</Label>
              <Input className="h-9 text-xs" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Last name</Label>
              <Input className="h-9 text-xs" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Current password</Label>
              <Input type="password" className="h-9 text-xs" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">New password</Label>
              <Input type="password" className="h-9 text-xs" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
          </div>
          <Button
            className="h-9 text-[10px] uppercase tracking-[0.15em]"
            disabled={updateProfile.isPending}
            onClick={() => {
              updateProfile.mutate({
                firstName: firstName || undefined,
                lastName: lastName || undefined,
                currentPassword: currentPassword || undefined,
                newPassword: newPassword || undefined,
              });
              toast.success("Profile updated");
            }}
          >
            Save profile
          </Button>
        </section>

        <section className="space-y-3 border border-border p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Email preferences
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="h-9 text-[10px] uppercase tracking-[0.15em]"
              disabled={consent.isPending}
              onClick={() => consent.mutate(true)}
            >
              Opt in
            </Button>
            <Button
              variant="outline"
              className="h-9 text-[10px] uppercase tracking-[0.15em]"
              disabled={consent.isPending}
              onClick={() => consent.mutate(false)}
            >
              Opt out
            </Button>
          </div>
        </section>

        <section className="flex flex-wrap gap-3">
          <Button asChild variant="outline" className="h-9 text-[10px] uppercase tracking-[0.15em]">
            <Link to="/loyalty">Loyalty & referrals</Link>
          </Button>
          <Button asChild variant="outline" className="h-9 text-[10px] uppercase tracking-[0.15em]">
            <Link to="/measurements">Measurements</Link>
          </Button>
          <Button asChild variant="outline" className="h-9 text-[10px] uppercase tracking-[0.15em]">
            <Link to="/support">Support</Link>
          </Button>
          <Button
            variant="outline"
            className="h-9 text-[10px] uppercase tracking-[0.15em]"
            onClick={() => void logout()}
          >
            Sign out
          </Button>
        </section>
      </main>
      <Footer />
    </div>
  );
}
