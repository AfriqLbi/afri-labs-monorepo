/**
 * Admin Overview — dashboard KPI cards + revenue/orders charts + recent orders.
 * Uses real API data via useAdminMetrics / useAdminRevenueSeries / useAdminOrders.
 */
import { useState } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { TrendingUp, ShoppingBag, Package, AlertTriangle } from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import {
  useAdminMetrics,
  useAdminRevenueSeries,
  useAdminOrders,
  useAdminLowStock,
} from "@labi/shared/hooks/use-api.ts";
import { KpiGridSkeleton, Skeleton } from "@labi/shared/components/ui/skeleton.tsx";
import { formatPrice } from "@labi/shared/lib/products.ts";
import { useIsMobile } from "@labi/shared/hooks/use-mobile.ts";
import { PageHeader } from "./_components/PageHeader.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@labi/shared/components/ui/card.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@labi/shared/components/ui/table.tsx";
import { Badge } from "@labi/shared/components/ui/badge.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@labi/shared/components/ui/tabs.tsx";
import { Button } from "@labi/shared/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@labi/shared/components/ui/popover.tsx";
import { Calendar } from "@labi/shared/components/ui/calendar.tsx";
import type { ApiOrder } from "@labi/shared/lib/api.ts";
import type { DateRange } from "react-day-picker";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtDateRange(range: DateRange) {
  if (!range.from) return "Select range";
  if (!range.to)
    return range.from.toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return `${range.from.toLocaleDateString("en-NG", { day: "numeric", month: "short" })} – ${range.to.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`;
}

function DateRangeSelector() {
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

  const [dateRange, setDateRange] = useState<DateRange>({
    from: sixMonthsAgo,
    to: new Date(),
  });

  // Two calendars side by side overflow a phone viewport — render one there.
  const isMobile = useIsMobile();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="text-xs"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          {fmtDateRange(dateRange)}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <Calendar
          mode="range"
          selected={dateRange}
          onSelect={(range) => range && setDateRange(range)}
          numberOfMonths={isMobile ? 1 : 2}
        />
      </PopoverContent>
    </Popover>
  );
}

const STATUS_BADGE_VARIANT: Record<string, string> = {
  paid: "text-blue-400 border-blue-400/30",
  pending_payment: "text-yellow-400 border-yellow-400/30",
  fulfilled: "text-emerald-400 border-emerald-400/30",
  cancelled: "text-muted-foreground border-border",
  failed: "text-destructive border-destructive/30",
  in_production: "text-primary border-primary/30",
  confirmed: "text-blue-400 border-blue-400/30",
  delivered: "text-muted-foreground border-border",
};

export default function AdminOverviewPage() {
  const navigate = useNavigate();
  const { data: metrics, isLoading: metricsLoading } = useAdminMetrics();
  const { data: series, isLoading: seriesLoading } = useAdminRevenueSeries(6);
  const { data: ordersData } = useAdminOrders({ limit: 5 });
  const { data: lowStock } = useAdminLowStock();

  const stats = metrics ?? {
    totalRevenue: 0,
    totalOrders: 0,
    avgOrderValue: 0,
    pendingOrders: 0,
    lowStockCount: 0,
  };

  const chartData = series ?? [];
  const recentOrders = ordersData?.items ?? [];

  const KPI = [
    {
      label: "Total Revenue",
      value: formatPrice(stats.totalRevenue),
      icon: <TrendingUp size={18} />,
      iconColor: "text-primary bg-primary/10",
      trend: "+12%",
      trendColor: "text-emerald-400",
    },
    {
      label: "Total Orders",
      value: String(stats.totalOrders),
      icon: <ShoppingBag size={18} />,
      iconColor: "text-blue-400 bg-blue-400/10",
      trend: "+8%",
      trendColor: "text-emerald-400",
    },
    {
      label: "Avg. Order Value",
      value: formatPrice(stats.avgOrderValue),
      icon: <Package size={18} />,
      iconColor: "text-emerald-400 bg-emerald-400/10",
      trend: "+3%",
      trendColor: "text-emerald-400",
    },
    {
      label: "Low Stock Items",
      value: String(metrics?.lowStockCount ?? lowStock?.length ?? "—"),
      icon: <AlertTriangle size={18} />,
      iconColor: "text-destructive bg-destructive/10",
      trend: "—",
      trendColor: "text-muted-foreground",
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <PageHeader title="Overview" description="Admin dashboard" action={<DateRangeSelector />} />

      <Tabs defaultValue="overview">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger
            value="overview"
            className="flex-1 sm:flex-none text-xs tracking-[0.15em] uppercase hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="quick-actions"
            className="flex-1 sm:flex-none text-xs tracking-[0.15em] uppercase hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:text-primary data-[state=active]:shadow-none"
            style={{ fontFamily: "'Montserrat', sans-serif" }}
          >
            Quick Actions
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6 space-y-6">
          {/* KPI cards */}
          {metricsLoading ? (
            <KpiGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {KPI.map((k) => (
                <Card key={k.label}>
                  <CardHeader className="flex flex-row items-start justify-between pb-2">
                    <CardTitle
                      className="text-xs text-muted-foreground font-normal tracking-[0.1em] uppercase"
                      style={{ fontFamily: "'Montserrat', sans-serif" }}
                    >
                      {k.label}
                    </CardTitle>
                    <div
                      className={`w-8 h-8 flex items-center justify-center rounded-sm ${k.iconColor}`}
                    >
                      {k.icon}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p
                      className="text-2xl font-semibold text-foreground"
                      style={{ fontFamily: "'Montserrat', sans-serif" }}
                    >
                      {k.value}
                    </p>
                    <Badge variant="outline" className={`mt-1 text-[9px] ${k.trendColor}`}>
                      {k.trend}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Revenue BarChart */}
            <Card>
              <CardHeader>
                <CardTitle
                  className="text-sm font-medium"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  Revenue — Last 6 Months
                </CardTitle>
              </CardHeader>
              <CardContent>
                {seriesLoading ? (
                  <div className="space-y-3 pt-2">
                    <div className="flex justify-between items-end gap-2 h-40">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton
                          key={i}
                          className="flex-1"
                          style={{ height: `${40 + ((i * 10) % 60)}%` }}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartData} barSize={28}>
                      <XAxis
                        dataKey="month"
                        tick={{
                          fill: "#888",
                          fontSize: 10,
                          fontFamily: "Montserrat, sans-serif",
                        }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#888", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) =>
                          v >= 1_000_000
                            ? `₦${(v / 1_000_000).toFixed(1)}M`
                            : v >= 1_000
                              ? `₦${(v / 1_000).toFixed(0)}k`
                              : `₦${v}`
                        }
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                        contentStyle={{
                          background: "#1a1a1a",
                          border: "1px solid #333",
                          fontFamily: "Montserrat, sans-serif",
                          fontSize: 11,
                        }}
                        formatter={(v) => [formatPrice(typeof v === "number" ? v : 0), "Revenue"]}
                      />
                      <Bar dataKey="revenue" radius={0}>
                        {chartData.map((_: unknown, i: number) => (
                          <Cell key={i} fill={i === chartData.length - 1 ? "#FED700" : "#52480D"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {/* Orders LineChart */}
            <Card>
              <CardHeader>
                <CardTitle
                  className="text-sm font-medium"
                  style={{ fontFamily: "'Montserrat', sans-serif" }}
                >
                  Orders — Last 6 Months
                </CardTitle>
              </CardHeader>
              <CardContent>
                {seriesLoading ? (
                  <div className="flex justify-between items-end gap-2 h-40">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton
                        key={i}
                        className="flex-1"
                        style={{ height: `${40 + ((i * 10) % 60)}%` }}
                      />
                    ))}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={chartData}>
                      <XAxis
                        dataKey="month"
                        tick={{
                          fill: "#888",
                          fontSize: 10,
                          fontFamily: "Montserrat, sans-serif",
                        }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#888", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "#1a1a1a",
                          border: "1px solid #333",
                          fontFamily: "Montserrat, sans-serif",
                          fontSize: 11,
                        }}
                        formatter={(v) => [v, "Orders"]}
                      />
                      <Line
                        type="monotone"
                        dataKey="orders"
                        stroke="#FED700"
                        strokeWidth={2}
                        dot={{ fill: "#FED700", r: 3 }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent orders Table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle
                className="text-sm font-medium"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                Recent Orders
              </CardTitle>
              <Link
                to="/orders"
                className="text-[10px] tracking-[0.15em] uppercase text-muted-foreground hover:text-primary transition-colors"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
              >
                View All →
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((o: ApiOrder) => (
                    <TableRow key={o._id}>
                      <TableCell
                        className="font-medium text-sm"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {o.orderNumber}
                      </TableCell>
                      <TableCell
                        className="text-xs text-muted-foreground"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {o.customerName ?? o.customerEmail}
                      </TableCell>
                      <TableCell
                        className="text-xs text-muted-foreground"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {fmtDate(o.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[9px] tracking-[0.1em] uppercase ${STATUS_BADGE_VARIANT[o.status] ?? ""}`}
                          style={{ fontFamily: "'Montserrat', sans-serif" }}
                        >
                          {o.status.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="text-right text-sm font-semibold text-primary"
                        style={{ fontFamily: "'Montserrat', sans-serif" }}
                      >
                        {formatPrice(o.total)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="quick-actions" className="mt-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "New Order", href: "/orders" },
              { label: "New Product", href: "/products" },
              { label: "Create Transfer", href: "/transfers" },
              { label: "View Reports", href: "/reports" },
            ].map((action) => (
              <Button
                key={action.label}
                variant="outline"
                className="h-20 text-xs tracking-[0.15em] uppercase hover:border-primary/60 hover:text-primary active:bg-primary/10 active:scale-[0.98] transition-all"
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                onClick={() => navigate(action.href)}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
