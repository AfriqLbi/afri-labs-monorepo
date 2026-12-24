import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="max-w-6xl mx-auto px-4 py-10 grid gap-8 sm:grid-cols-3">
        <div>
          <p className="text-primary font-bold tracking-[0.3em]">LABI</p>
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mt-2">
            Contemporary African fashion
          </p>
        </div>
        <div className="space-y-1 text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          <Link className="block hover:text-primary" to="/shop">Shop</Link>
          <Link className="block hover:text-primary" to="/lookbook">Lookbook</Link>
          <Link className="block hover:text-primary" to="/custom-order">Custom orders</Link>
          <Link className="block hover:text-primary" to="/support">Support</Link>
        </div>
        <div className="space-y-1 text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
          <Link className="block hover:text-primary" to="/legal/privacy">Privacy</Link>
          <Link className="block hover:text-primary" to="/legal/terms">Terms</Link>
          <Link className="block hover:text-primary" to="/legal/cookies">Cookies</Link>
        </div>
      </div>
    </footer>
  );
}
