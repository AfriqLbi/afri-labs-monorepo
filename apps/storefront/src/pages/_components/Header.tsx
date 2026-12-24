import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, User } from "lucide-react";
import { useCart } from "@labi/shared/hooks/use-cart";
import { useAuth } from "@labi/shared/hooks/use-auth";
import CurrencySwitcher from "@/components/CurrencySwitcher.tsx";
import { Button } from "@labi/shared/components/ui/button";

const LINKS = [
  { label: "Shop", href: "/shop" },
  { label: "Lookbook", href: "/lookbook" },
  { label: "Custom Order", href: "/custom-order" },
  { label: "Support", href: "/support" },
];

export default function Header() {
  const { count, openCart } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="fixed top-0 inset-x-0 z-40 bg-background/95 border-b border-border">
      <div className="max-w-6xl mx-auto px-4 h-[65px] flex items-center justify-between gap-4">
        <Link to="/" className="text-primary font-bold tracking-[0.3em] text-lg">
          LABI
        </Link>

        <nav className="hidden md:flex gap-7">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-primary transition-colors"
              style={{ fontFamily: "'Montserrat', sans-serif" }}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <CurrencySwitcher />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Cart"
            onClick={openCart}
            className="relative"
          >
            <ShoppingBag size={16} />
            {count > 0 && (
              <span className="absolute -top-1 -right-1 bg-primary text-primary-foreground text-[9px] rounded-full px-1">
                {count}
              </span>
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Account"
            onClick={() =>
              navigate(isAuthenticated ? "/account" : "/auth/signin")
            }
          >
            <User size={16} />
          </Button>
        </div>
      </div>
    </header>
  );
}
