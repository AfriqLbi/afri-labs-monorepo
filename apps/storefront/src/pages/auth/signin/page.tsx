import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@labi/shared/hooks/use-auth";
import { ApiError } from "@labi/shared/lib/api";
import { Button } from "@labi/shared/components/ui/button";
import { Input } from "@labi/shared/components/ui/input";
import { Label } from "@labi/shared/components/ui/label";
import Header from "../../_components/Header.tsx";
import Footer from "../../_components/Footer.tsx";

/** Customer sign-in — backend-v2 POST /auth/login (customer namespace). */
export default function SignInPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = params.get("redirect") ?? "/account";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isLoading && isAuthenticated) {
    navigate(redirect, { replace: true });
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password, totp.trim() || undefined);
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Sign-in failed. Try again.",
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
          Sign in
        </h1>

        {error && (
          <p className="text-xs text-destructive mt-4">{error}</p>
        )}

        <form onSubmit={submit} className="space-y-4 mt-6">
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
              className="h-10 text-xs"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-[0.15em]">
              2FA code (optional)
            </Label>
            <Input
              className="h-10 text-xs"
              value={totp}
              onChange={(e) => setTotp(e.target.value)}
              autoComplete="one-time-code"
            />
          </div>
          <Button
            type="submit"
            className="w-full h-11 text-[10px] uppercase tracking-[0.2em]"
            disabled={busy}
          >
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="text-[11px] text-muted-foreground mt-6">
          New to Labi?{" "}
          <Link className="text-primary hover:underline" to="/auth/register">
            Create an account
          </Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
