import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  BarChart2,
  Scissors,
  Cog,
  Coins,
  Tag,
  BookImage,
  LogOut,
  Truck,
  ShoppingCart,
  RotateCcw,
  ArrowRightLeft,
  ClipboardList,
  Globe,
  Store,
  FileBarChart,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Users,
  Ticket,
  Zap,
  Receipt,
  Building2,
  ShoppingBasket,
  Heart,
  Layers,
} from "lucide-react";
import { cn } from "@labi/shared/lib/utils.ts";
import { useAdminAuth } from "@labi/shared/hooks/use-auth.ts";
import { useRbac } from "@labi/shared/hooks/use-rbac.ts";
import { ScrollArea } from "@labi/shared/components/ui/scroll-area.tsx";
import { Separator } from "@labi/shared/components/ui/separator.tsx";
import { Button } from "@labi/shared/components/ui/button.tsx";
import { Avatar, AvatarFallback } from "@labi/shared/components/ui/avatar.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@labi/shared/components/ui/dropdown-menu.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@labi/shared/components/ui/tooltip.tsx";

type NavItem = { label: string; href: string; icon: React.ReactNode };
type NavGroup = { group: string; items: NavItem[] };

const STORAGE_KEY = "labi_admin_sidebar";

export default function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAdminAuth();
  const rbac = useRbac();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "collapsed";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "collapsed" : "expanded");
    } catch {
      // ignore
    }
  }, [collapsed]);

  const handleLogout = async () => {
    onNavigate?.();
    try {
      await logout();
    } catch {
      /* local session is cleared either way */
    }
    navigate("/login", { replace: true });
  };

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "A";

  // Build nav groups based on RBAC — keep the same group/item shape
  // but only include items the caller is permitted to see.
  const NAV_GROUPS: NavGroup[] = [
    {
      group: "Overview",
      items: [
        {
          label: "Dashboard",
          href: "/",
          icon: <LayoutDashboard size={15} />,
        },
      ],
    },
    ...(rbac.canManageOrders || rbac.canManageProduction
      ? [
          {
            group: "Operations",
            items: [
              ...(rbac.canManageOrders
                ? [
                    {
                      label: "Orders",
                      href: "/orders",
                      icon: <ShoppingBag size={15} />,
                    },
                    {
                      label: "Custom Orders",
                      href: "/custom-orders",
                      icon: <Scissors size={15} />,
                    },
                    {
                      label: "Returns",
                      href: "/returns",
                      icon: <RotateCcw size={15} />,
                    },
                  ]
                : []),
              ...(rbac.canManagePos
                ? [{ label: "POS", href: "/pos", icon: <ShoppingCart size={15} /> }]
                : []),
              ...(rbac.canManageProduction
                ? [
                    {
                      label: "Production",
                      href: "/production",
                      icon: <Cog size={15} />,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(rbac.canManageProducts || rbac.canManageInventory
      ? [
          {
            group: "Catalogue & Inventory",
            items: [
              ...(rbac.canManageProducts
                ? [
                    {
                      label: "Products",
                      href: "/products",
                      icon: <Package size={15} />,
                    },
                    {
                      label: "Master Products",
                      href: "/master-products",
                      icon: <Layers size={15} />,
                    },
                    {
                      label: "Categories",
                      href: "/categories",
                      icon: <Tag size={15} />,
                    },
                  ]
                : []),
              ...(rbac.canManageInventory
                ? [
                    {
                      label: "Transfers",
                      href: "/transfers",
                      icon: <ArrowRightLeft size={15} />,
                    },
                    {
                      label: "Stock Counts",
                      href: "/stock-counts",
                      icon: <ClipboardList size={15} />,
                    },
                    {
                      label: "Purchase Orders",
                      href: "/purchase-orders",
                      icon: <ShoppingBasket size={15} />,
                    },
                    {
                      label: "Suppliers",
                      href: "/suppliers",
                      icon: <Building2 size={15} />,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(rbac.canManageOrganisation || rbac.isRegionalManager
      ? [
          {
            group: "Organisation",
            items: [
              ...(rbac.canManageOrganisation
                ? [
                    {
                      label: "Countries",
                      href: "/organisation/countries",
                      icon: <Globe size={15} />,
                    },
                  ]
                : []),
              {
                label: "Stores",
                href: "/organisation/stores",
                icon: <Store size={15} />,
              },
              ...(rbac.canManageUsers
                ? [
                    {
                      label: "Users",
                      href: "/users",
                      icon: <Users size={15} />,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(rbac.canViewAnalytics || rbac.canManageFinance || rbac.canViewReports
      ? [
          {
            group: "Finance & Reports",
            items: [
              ...(rbac.canViewAnalytics
                ? [
                    {
                      label: "Analytics",
                      href: "/analytics",
                      icon: <BarChart2 size={15} />,
                    },
                  ]
                : []),
              ...(rbac.canManageFinance
                ? [
                    {
                      label: "Currency",
                      href: "/currency",
                      icon: <Coins size={15} />,
                    },
                    {
                      label: "Settlements",
                      href: "/settlements",
                      icon: <Receipt size={15} />,
                    },
                    {
                      label: "Expenses",
                      href: "/expenses",
                      icon: <Ticket size={15} />,
                    },
                    {
                      label: "Accounting",
                      href: "/accounting",
                      icon: <FileBarChart size={15} />,
                    },
                  ]
                : []),
              ...(rbac.canViewReports
                ? [
                    {
                      label: "Reports",
                      href: "/reports",
                      icon: <FileBarChart size={15} />,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(rbac.canManageLookbooks || rbac.canManageShipping || rbac.canManageCoupons
      ? [
          {
            group: "Content & Marketing",
            items: [
              ...(rbac.canManageLookbooks
                ? [
                    {
                      label: "Lookbook",
                      href: "/lookbook",
                      icon: <BookImage size={15} />,
                    },
                  ]
                : []),
              ...(rbac.canManageShipping
                ? [
                    {
                      label: "Shipping",
                      href: "/shipping",
                      icon: <Truck size={15} />,
                    },
                    {
                      label: "Coupons",
                      href: "/coupons",
                      icon: <Zap size={15} />,
                    },
                    {
                      label: "Sales Events",
                      href: "/sales-events",
                      icon: <Heart size={15} />,
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(rbac.isRegionalManager
      ? [
          {
            group: "Loyalty",
            items: [
              {
                label: "Loyalty",
                href: "/loyalty",
                icon: <Heart size={15} />,
              },
            ],
          },
        ]
      : []),
  ].filter((g) => g.items.length > 0);

  const sidebarWidth = collapsed ? "w-[52px]" : "w-[220px]";

  return (
    <aside
      className={cn(
        "shrink-0 border-r border-border bg-sidebar flex flex-col h-screen sticky top-0 transition-all duration-200",
        sidebarWidth,
      )}
    >
      {/* Brand */}
      <div className="px-3 pt-5 pb-4 border-b border-border flex items-center gap-2 overflow-hidden">
        {collapsed ? (
          <span
            className="text-primary font-bold text-lg mx-auto"
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            L
          </span>
        ) : (
          <div className="pl-2">
            <p
              className="text-xl font-bold tracking-[0.25em] text-primary"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              LABI
            </p>
            <p
              className="text-[9px] tracking-[0.25em] uppercase text-muted-foreground mt-0.5"
              style={{ fontFamily: "'Montserrat', sans-serif" }}
            >
              Admin Panel
            </p>
          </div>
        )}
      </div>

      {/* Nav */}
      <ScrollArea className="flex-1">
        <nav className={cn("py-3", collapsed ? "px-1" : "px-2")}>
          {NAV_GROUPS.map((group, groupIdx) => (
            <div key={group.group}>
              {groupIdx > 0 && <Separator className="my-2" />}

              {!collapsed && group.group !== "Overview" && (
                <p
                  className="px-3 mb-1 text-[8px] tracking-[0.25em] uppercase text-muted-foreground/60 font-semibold"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  {group.group}
                </p>
              )}

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  const btn = (
                    <Button
                      key={item.href}
                      variant="ghost"
                      asChild
                      className={cn(
                        "w-full h-9 text-[11px] tracking-[0.1em] uppercase transition-all",
                        collapsed ? "justify-center px-0" : "justify-start gap-3 px-3",
                        active
                          ? "bg-primary/10 text-primary border-l-2 border-primary rounded-none"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
                      )}
                      style={{ fontFamily: "'Montserrat', sans-serif" }}
                    >
                      <Link to={item.href} onClick={onNavigate}>
                        {item.icon}
                        {!collapsed && item.label}
                      </Link>
                    </Button>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger asChild>{btn}</TooltipTrigger>
                        <TooltipContent side="right">
                          <span style={{ fontFamily: "'Montserrat', sans-serif" }}>
                            {item.label}
                          </span>
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return btn;
                })}
              </div>
            </div>
          ))}
        </nav>
      </ScrollArea>

      {/* Collapse toggle */}
      <div className={cn("px-2 py-2 border-t border-border")}>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCollapsed((c) => !c)}
          className={cn(
            "w-full h-8 text-muted-foreground hover:text-foreground",
            collapsed ? "justify-center px-0" : "justify-end px-3",
          )}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </Button>
      </div>

      {/* Footer */}
      <div className="px-2 pb-3 border-t border-border pt-2">
        {collapsed ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="w-full h-9 justify-center px-0">
                <Avatar className="w-6 h-6">
                  <AvatarFallback className="text-[9px]">{userInitials}</AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="right" align="end">
              <DropdownMenuItem
                onClick={() => {
                  onNavigate?.();
                  window.open("https://www.labiafrica.com", "_blank");
                }}
              >
                <ArrowLeft size={12} className="mr-2" /> Back to Store
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-destructive focus:text-destructive"
              >
                <LogOut size={12} className="mr-2" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex items-center gap-2 px-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="p-0 h-auto hover:bg-transparent">
                  <Avatar className="w-7 h-7">
                    <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="end">
                <DropdownMenuItem
                  onClick={() => {
                    onNavigate?.();
                    window.open("https://www.labiafrica.com", "_blank");
                  }}
                >
                  <ArrowLeft size={12} className="mr-2" /> Back to Store
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut size={12} className="mr-2" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {user && (
              <div className="min-w-0 flex-1">
                <p
                  className="text-xs text-foreground truncate"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  {user.name}
                </p>
                <p
                  className="text-[9px] text-muted-foreground tracking-[0.1em] uppercase mt-0.5 truncate"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  {rbac.roles[0]?.replace(/_/g, " ") ?? user.role.replace("_", " ")}
                </p>
              </div>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={"ghost"}
                  size={"icon"}
                  aria-label={"Sign out"}
                  onClick={handleLogout}
                  className={"h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"}
                >
                  <LogOut size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side={"right"}>
                <span style={{ fontFamily: "'Montserrat', sans-serif" }}>Sign Out</span>
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </aside>
  );
}
