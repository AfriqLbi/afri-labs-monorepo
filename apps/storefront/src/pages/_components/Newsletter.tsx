import { useMarketingConsent } from "@labi/shared/hooks/use-api";
import { useAuth } from "@labi/shared/hooks/use-auth";
import { Button } from "@labi/shared/components/ui/button";

/**
 * Marketing opt-in backed by POST /notifications/consent. Guests are pointed to
 * sign-in first; the public unsubscribe page handles opt-outs by token.
 */
export default function Newsletter() {
  const { isAuthenticated } = useAuth();
  const consent = useMarketingConsent();

  return (
    <section className="border-t border-border">
      <div className="max-w-3xl mx-auto px-4 py-14 text-center">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Newsletter
        </p>
        <h2
          className="text-2xl font-light mt-2"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          Stay close to the craft
        </h2>
        {isAuthenticated ? (
          <Button
            className="mt-5 h-10 text-[10px] uppercase tracking-[0.2em]"
            disabled={consent.isPending}
            onClick={() => consent.mutate(true)}
          >
            {consent.isPending ? "Saving…" : "Opt in to emails"}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground mt-4">
            Sign in to manage your email preferences from your account page.
          </p>
        )}
      </div>
    </section>
  );
}
