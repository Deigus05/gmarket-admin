import { adminFetch as fetch } from '../../lib/adminApi';

type DashboardData = {
  totalAcessos?: number;
  totalCliquesAnuncios?: number;
  totalPedidos?: number;
  pedidosAtivos?: number;
  onlineNow?: number;
};

type CustomerRow = {
  id?: string;
  created_at?: string;
};

type OrderRow = {
  id?: string;
  total?: number;
  status?: string;
  created_at?: string;
  customer_id?: string;
};

function inPeriod(value: string | undefined, from: string, to: string) {
  if (!value) return false;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return false;
  return time >= Date.parse(from) && time < Date.parse(to);
}

function metric(key: string, value: number, previousValue: number, suffix?: string) {
  const change = previousValue > 0 ? Math.round(((value - previousValue) / previousValue) * 1000) / 10 : null;
  return { key, value, previous: previousValue, change_pct: change, suffix: suffix || null };
}

async function readData<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(url);
    const body = await response.json().catch(() => null) as { success?: boolean; data?: T } | null;
    if (!response.ok || !body?.success) return fallback;
    return (body.data ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export async function loadLegacyOverview(apiBaseUrl: string, period: { from: string; to: string }) {
  const previousMs = Date.parse(period.to) - Date.parse(period.from);
  const previousTo = period.from;
  const previousFrom = new Date(Date.parse(period.from) - Math.max(previousMs, 60_000)).toISOString();

  const [dashboard, customers, orders] = await Promise.all([
    readData<DashboardData>(`${apiBaseUrl}/api/admin/dashboard`, {}),
    readData<CustomerRow[]>(`${apiBaseUrl}/api/admin/customers`, []),
    readData<OrderRow[]>(`${apiBaseUrl}/api/admin/orders`, []),
  ]);

  const validOrders = orders.filter((order) => order.status !== 'cancelled');
  const ordersNow = validOrders.filter((order) => inPeriod(order.created_at, period.from, period.to));
  const ordersPrev = validOrders.filter((order) => inPeriod(order.created_at, previousFrom, previousTo));
  const newUsers = customers.filter((row) => inPeriod(row.created_at, period.from, period.to));
  const newUsersPrev = customers.filter((row) => inPeriod(row.created_at, previousFrom, previousTo));
  const revenueNow = Math.round(ordersNow.reduce((sum, order) => sum + Number(order.total || 0), 0));
  const revenuePrev = Math.round(ordersPrev.reduce((sum, order) => sum + Number(order.total || 0), 0));
  const buyers = new Set(ordersNow.map((order) => String(order.customer_id || '')).filter(Boolean));
  const visits = Number(dashboard.totalAcessos || 0);
  const adClicks = Number(dashboard.totalCliquesAnuncios || 0);
  const conversion = visits > 0 ? Math.round((ordersNow.length / visits) * 10000) / 100 : 0;

  const buckets = new Map<string, { bucket: string; event_name: string; count: number }[]>();
  for (const order of ordersNow) {
    const day = (order.created_at || '').slice(0, 10);
    if (!day) continue;
    const current = buckets.get(day) || [];
    const purchase = current.find((row) => row.event_name === 'app_open') || { bucket: day, event_name: 'app_open', count: 0 };
    if (!current.includes(purchase)) current.push(purchase);
    purchase.count += 1;
    buckets.set(day, current);
  }

  const timeseries = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, rows]) => rows);

  const insights = [
    `${customers.length} utilizadores registados no total.`,
    `${ordersNow.length} pedidos neste período (${revenueNow.toLocaleString('pt-PT')} CFA).`,
    dashboard.onlineNow ? `${dashboard.onlineNow} dispositivos online agora.` : null,
    dashboard.pedidosAtivos ? `${dashboard.pedidosAtivos} pedidos activos.` : null,
  ].filter(Boolean).map((text) => ({ text: String(text) }));

  return {
    overview: {
      period,
      metrics: [
        metric('registered_users', customers.length, customers.length - newUsers.length),
        metric('active_users', buyers.size, 0),
        metric('new_users', newUsers.length, newUsersPrev.length),
        metric('visits', visits, 0),
        metric('sessions', visits, 0),
        metric('app_opens', visits, 0),
        metric('product_views', 0, 0),
        metric('products_sold', ordersNow.length, ordersPrev.length),
        metric('orders', ordersNow.length, ordersPrev.length),
        metric('revenue', revenueNow, revenuePrev, 'CFA'),
        metric('ad_clicks', adClicks, 0),
        metric('event_views', 0, 0),
        metric('conversion', conversion, 0, '%'),
      ],
    },
    timeseries,
    insights: {
      insights,
      alerts: [] as Array<{ text: string; severity: string }>,
    },
  };
}
