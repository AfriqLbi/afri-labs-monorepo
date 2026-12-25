import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Header from "../_components/Header.tsx";
import Footer from "../_components/Footer.tsx";
import { newsletters } from "@labi/shared/lib/api-v2";

/** Newsletter unsubscribe — public GET /unsubscribe?token=… */
export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("This link is missing its unsubscribe token.");
      return;
    }
    newsletters
      .unsubscribe(token)
      .then((res) => {
        setState("done");
        setMessage(
          (res as { message?: string })?.message ??
            "You have been unsubscribed from marketing emails.",
        );
      })
      .catch((err: unknown) => {
        setState("error");
        setMessage(
          err instanceof Error ? err.message : "Unsubscribe failed.",
        );
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-[65px] max-w-md mx-auto px-4 py-20 text-center space-y-3">
        <p
          className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          Email preferences
        </p>
        <h1
          className="text-3xl font-light"
          style={{ fontFamily: "'Cormorant Garamond', serif" }}
        >
          Unsubscribe
        </h1>
        <p className="text-xs text-muted-foreground">
          {state === "working" ? "Processing your request…" : message}
        </p>
      </main>
      <Footer />
    </div>
  );
}
