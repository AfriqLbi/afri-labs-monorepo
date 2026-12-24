import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@labi/shared/hooks/use-auth";
import { ApiError } from "@labi/shared/lib/api";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";

/** Customer registration — POST /auth/register then auto sign-in. */
export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(firstName, lastName, email, password);
      navigate("/account", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Registration failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-md mx-auto px-4 py-16">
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
          Create your account
        </h1>

        {error && <p className="text-xs text-destructive mt-4">{error}</p>}

        <form onSubmit={submit} className="space-y-4 mt-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">First name</Label>
              <Input required className="h-10 text-xs" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-[0.15em]">Last name</Label>
              <Input required className="h-10 text-xs" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Email</Label>
            <Input
              type="email"
              required
              className="h-10 text-xs"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">Password</Label>
            <Input
              type="password"
              required
              minLength={8}
              className="h-10 text-xs"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <Button
            type="submit"
            className="w-full h-11 text-[10px] uppercase tracking-[0.2em]"
            disabled={busy}
          >
            {busy ? "Creating…" : "Create account"}
          </Button>
        </form>

        <p className="text-[11px] text-muted-foreground mt-6">
          Already registered?{" "}
          <Link className="text-primary hover:underline" to="/auth/signin">
            Sign in
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
