import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Download,
  Lightbulb,
  RefreshCw,
  Search,
} from 'lucide-react';
import { adminFetch as fetch } from '../../lib/adminApi';
import { loadLegacyOverview } from './legacyOverview';
import { PERIOD_PRESETS, formatPtDate, resolvePeriod, type PeriodPreset } from './period';
import './analytics.css';

type Styles = Record<string, React.CSSProperties>;
type SectionId =
  | 'overview'
  | 'products'
  | 'sales'
  | 'users'
  | 'app'
  | 'events'
  | 'ads'
  | 'traffic'
  | 'conversion'
  | 'reports';

const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'products', label: 'Produtos' },
  { id: 'sales', label: 'Vendas' },
  { id: 'users', label: 'Utilizadores' },
  { id: 'app', label: 'Aplicativo' },
  { id: 'events', label: 'Eventos' },
  { id: 'ads', label: 'Anúncios' },
  { id: 'traffic', label: 'Tráfego' },
  { id: 'conversion', label: 'Conversão' },
  { id: 'reports', label: 'Relatórios' },
];

const CHART_COLORS = ['#0284c7', '#16a34a', '#d97706', '#0c4a6e', '#7c3aed', '#dc2626'];

const METRIC_LABELS: Record<string, string> = {
  registered_users: 'Utilizadores cadastrados',
  active_users: 'Utilizadores activos',
  new_users: 'Novos utilizadores',
  visits: 'Visitas',
  sessions: 'Sessões',
  app_opens: 'Aberturas do app',
  product_views: 'Visualizações de produtos',
  products_sold: 'Produtos vendidos',
  orders: 'Pedidos',
  revenue: 'Receita',
  ad_clicks: 'Cliques em anúncios',
  event_views: 'Eventos visualizados',
  conversion: 'Conversão',
};

function formatNumber(value: number, suffix?: string | null) {
  const formatted = Number(value || 0).toLocaleString('pt-PT');
  if (suffix === 'CFA') return `${formatted} CFA`;
  if (suffix === '%') return `${formatted}%`;
  return formatted;
}

function changeLabel(change: number | null | undefined) {
  if (change == null) return 'Sem período anterior comparável';
  const sign = change > 0 ? '+' : '';
  return `${sign}${change.toLocaleString('pt-PT')}% em relação ao período anterior`;
}

function ChartTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="gm-tooltip">
      <span style={{ opacity: 0.7 }}>{label}</span>
      {payload.map((item) => (
        <strong key={String(item.name)}>
          {Number(item.value ?? 0).toLocaleString('pt-PT')} {item.name}
        </strong>
      ))}
    </div>
  );
}

type ApiError = Error & { status?: number };

function apiError(status: number, message: string): ApiError {
  const error = new Error(message) as ApiError;
  error.status = status;
  return error;
}

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const body = await response.json().catch(() => null) as { success?: boolean; data?: T; message?: string } | null;
  if (!response.ok || !body?.success) {
    const fallback = response.status === 404
      ? 'A API de analytics ainda não está disponível no servidor.'
      : `Erro HTTP ${response.status}`;
    throw apiError(response.status, body?.message || fallback);
  }
  return body.data as T;
}

function eventLabel(name: string) {
  const map: Record<string, string> = {
    app_open: 'Abriu o app',
    session_start: 'Iniciou sessão',
    product_view: 'Visualizou produto',
    product_favorite: 'Adicionou aos favoritos',
    add_to_cart: 'Adicionou ao carrinho',
    checkout_start: 'Iniciou checkout',
    purchase: 'Realizou pedido',
    search: 'Pesquisou',
    search_no_results: 'Pesquisa sem resultados',
    ad_click: 'Clicou em anúncio',
    event_view: 'Visualizou evento',
    view_product: 'Visualizou produto',
    add_cart: 'Adicionou ao carrinho',
    add_favorite: 'Adicionou aos favoritos',
  };
  return map[name] || name;
}

export default function AnalyticsPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Styles;
}) {
  const [section, setSection] = useState<SectionId>('overview');
  const [preset, setPreset] = useState<PeriodPreset>('last_30');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [applied, setApplied] = useState(() => resolvePeriod('last_30'));
  const [grain, setGrain] = useState<'day' | 'week' | 'month'>('day');
  const [productSort, setProductSort] = useState('views_desc');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [productDetail, setProductDetail] = useState<Record<string, unknown> | null>(null);
  const [userQuery, setUserQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<Record<string, unknown> | null>(null);
  const [selectedSeller, setSelectedSeller] = useState<string>('');

  const qs = useMemo(
    () => `from=${encodeURIComponent(applied.from)}&to=${encodeURIComponent(applied.to)}`,
    [applied.from, applied.to],
  );

  const applyPeriod = () => {
    setSelectedProduct(null);
    setSelectedUser(null);
    setApplied(resolvePeriod(preset, customFrom, customTo));
  };

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const base = `${apiBaseUrl}/api/admin/analytics`;
      if (section === 'overview') {
        try {
          const [overview, timeseries, insights] = await Promise.all([
            readJson(`${base}/overview?${qs}`),
            readJson(`${base}/timeseries?${qs}&events=app_open,product_view,ad_click&grain=${grain}`),
            readJson(`${base}/insights?${qs}`),
          ]);
          setData({ overview, timeseries, insights });
        } catch (error) {
          const status = error instanceof Error ? (error as ApiError).status : 0;
          if (status !== 404) throw error;
          setData(await loadLegacyOverview(apiBaseUrl, applied));
        }
      } else if (section === 'products') {
        const [products, timeseries] = await Promise.all([
          readJson(`${base}/products?${qs}&sort=${productSort}`),
          readJson(`${base}/timeseries?${qs}&events=product_view&grain=${grain}`),
        ]);
        setData({ products, timeseries });
      } else if (section === 'sales') {
        setData({ sales: await readJson(`${base}/sales?${qs}`) });
      } else if (section === 'users') {
        setData({ users: await readJson(`${base}/users?${qs}`) });
      } else if (section === 'app') {
        const [app, platforms, health, retention] = await Promise.all([
          readJson(`${base}/app?${qs}&grain=${grain}`),
          readJson(`${base}/platforms?${qs}`),
          readJson(`${base}/health?${qs}`),
          readJson(`${base}/retention?${qs}`),
        ]);
        setData({ app, platforms, health, retention });
      } else if (section === 'events') {
        setData({ events: await readJson(`${base}/events?${qs}`) });
      } else if (section === 'ads') {
        setData({ ads: await readJson(`${base}/ads?${qs}`) });
      } else if (section === 'traffic') {
        const [traffic, sources] = await Promise.all([
          readJson(`${base}/traffic?${qs}&grain=${grain}`),
          readJson(`${base}/timeseries?${qs}&events=product_view&grain=${grain}`),
        ]);
        setData({ traffic, sources });
      } else if (section === 'conversion') {
        const [funnel, searches, categories] = await Promise.all([
          readJson(`${base}/funnel?${qs}`),
          readJson(`${base}/searches?${qs}`),
          readJson(`${base}/categories?${qs}`),
        ]);
        setData({ funnel, searches, categories });
      } else {
        setData({
          products: await readJson(`${base}/products?${qs}&sort=views_desc`),
          sales: await readJson(`${base}/sales?${qs}`),
          users: await readJson(`${base}/users?${qs}`),
          ads: await readJson(`${base}/ads?${qs}`),
          events: await readJson(`${base}/events?${qs}`),
        });
      }
    } catch (error) {
      setData(null);
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao carregar analytics.');
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, applied, grain, productSort, qs, section]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedProduct) {
      setProductDetail(null);
      return;
    }
    void readJson(`${apiBaseUrl}/api/admin/analytics/products/${selectedProduct}?${qs}`)
      .then((detail) => setProductDetail(detail as Record<string, unknown>))
      .catch(() => setProductDetail(null));
  }, [apiBaseUrl, qs, selectedProduct]);

  useEffect(() => {
    if (!selectedUser) {
      setUserDetail(null);
      return;
    }
    void readJson(`${apiBaseUrl}/api/admin/analytics/users/${selectedUser}?${qs}`)
      .then((detail) => setUserDetail(detail as Record<string, unknown>))
      .catch(() => setUserDetail(null));
  }, [apiBaseUrl, qs, selectedUser]);

  const exportUrl = (type: string) => `${apiBaseUrl}/api/admin/analytics/export?${qs}&type=${type}`;

  const overview = data?.overview as {
    metrics?: Array<{ key: string; value: number; change_pct: number | null; suffix?: string | null }>;
  } | undefined;
  const timeseries = (data?.timeseries || []) as Array<{ bucket: string; event_name: string; count: number }>;
  const insights = data?.insights as { insights?: Array<{ text: string }>; alerts?: Array<{ text: string; severity: string }> } | undefined;
  const productsBundle = data?.products as {
    products?: Array<Record<string, unknown>>;
    low_conversion?: Array<Record<string, unknown>>;
  } | undefined;
  const sales = data?.sales as Record<string, unknown> | undefined;
  const users = data?.users as { users?: Array<Record<string, unknown>> } | undefined;
  const events = data?.events as { events?: Array<Record<string, unknown>> } | undefined;
  const ads = data?.ads as { ads?: Array<Record<string, unknown>>; by_ctr?: Array<Record<string, unknown>> } | undefined;
  const traffic = (data?.traffic || data?.app) as Record<string, unknown> | undefined;
  const platforms = data?.platforms as { platforms?: Array<Record<string, unknown>> } | undefined;
  const health = data?.health as { errors?: Array<Record<string, unknown>> } | undefined;
  const retention = data?.retention as Record<string, unknown> | undefined;
  const funnel = data?.funnel as { steps?: Array<Record<string, unknown>> } | undefined;
  const searches = data?.searches as { terms?: Array<Record<string, unknown>>; no_results?: Array<Record<string, unknown>> } | undefined;
  const categories = (data?.categories || []) as Array<Record<string, unknown>>;
  const sellers = ((sales?.by_seller || []) as Array<Record<string, unknown>>);

  const chartData = useMemo(() => {
    const byBucket = new Map<string, Record<string, number | string>>();
    for (const row of timeseries) {
      const key = formatPtDate(row.bucket);
      const current = byBucket.get(key) || { name: key };
      current[row.event_name] = Number(row.count || 0);
      byBucket.set(key, current);
    }
    if (Array.isArray(traffic?.timeseries)) {
      for (const row of traffic.timeseries as Array<{ bucket: string; event_name: string; count: number }>) {
        const key = formatPtDate(row.bucket);
        const current = byBucket.get(key) || { name: key };
        current[row.event_name] = Number(row.count || 0);
        byBucket.set(key, current);
      }
    }
    return [...byBucket.values()];
  }, [timeseries, traffic]);

  return (
    <div className="gm-page-screen gm-analytics" style={{ animation: 'fadeIn 0.2s' }}>
      <header className="gm-page-header gm-native-header" style={styles.topHeader}>
        <div>
          <p style={styles.headerEyebrow}>Inteligência GMarket</p>
          <h1 style={styles.headerTitle}>Analytics</h1>
          <p style={styles.headerSubtitle}>Métricas reais do período {applied.label}</p>
        </div>
        <button className="gm-refresh-btn" style={styles.refreshButton} onClick={() => void load()} disabled={loading}>
          <RefreshCw size={16} /> {loading ? 'A carregar...' : 'Atualizar'}
        </button>
      </header>

      <section className="gm-analytics-period">
        <div className="gm-analytics-period-row">
          <Calendar size={16} />
          <span>Período</span>
          <select
            value={preset}
            onChange={(event) => setPreset(event.target.value as PeriodPreset)}
          >
            {PERIOD_PRESETS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
          {preset === 'custom' ? (
            <>
              <input
                placeholder="DD/MM/AAAA"
                value={customFrom}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
              <span>→</span>
              <input
                placeholder="DD/MM/AAAA"
                value={customTo}
                onChange={(event) => setCustomTo(event.target.value)}
              />
            </>
          ) : null}
          <button type="button" onClick={applyPeriod}>Aplicar</button>
          <span className="gm-analytics-period-label">{applied.label}</span>
        </div>
      </section>

      <nav className="gm-analytics-pills">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={section === item.id ? 'is-active' : ''}
            onClick={() => {
              setSelectedProduct(null);
              setSelectedUser(null);
              setSection(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {errorMsg ? <p className="gm-analytics-error">{errorMsg}</p> : null}

      {section === 'overview' && overview?.metrics ? (
        <>
          <section className="gm-analytics-cards">
            {overview.metrics.map((metric) => (
              <article key={metric.key} className="gm-metric-card" style={styles.metricCard}>
                <span style={styles.cardLabel}>{METRIC_LABELS[metric.key] || metric.key}</span>
                <h3 style={styles.cardValue}>{formatNumber(metric.value, metric.suffix)}</h3>
                <p style={{ ...styles.cardTrend, color: (metric.change_pct || 0) >= 0 ? '#059669' : '#dc2626' }}>
                  {changeLabel(metric.change_pct)}
                </p>
              </article>
            ))}
          </section>
          <section className="gm-charts-grid" style={styles.chartsGrid}>
            <div style={styles.chartBox}>
              <div style={styles.chartHeader}>
                <div>
                  <h4 style={styles.chartTitle}>Actividade no período</h4>
                  <p style={styles.chartSubtitle}>Aberturas, visualizações e cliques</p>
                </div>
                <GrainSwitch grain={grain} onChange={setGrain} />
              </div>
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="app_open" name="Aberturas" stroke="#0284c7" fill="#0284c733" strokeWidth={2} />
                    <Area type="monotone" dataKey="product_view" name="Visualizações" stroke="#16a34a" fill="#16a34a22" strokeWidth={2} />
                    <Area type="monotone" dataKey="ad_click" name="Cliques" stroke="#d97706" fill="#d9770622" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div style={styles.chartBox}>
              <h4 style={styles.chartTitle}>Insights</h4>
              <ul className="gm-analytics-list">
                {(insights?.insights || []).length ? insights?.insights?.map((item) => (
                  <li key={item.text}><Lightbulb size={14} /> {item.text}</li>
                )) : <li>Ainda não há insights suficientes neste período.</li>}
              </ul>
              <h4 style={{ ...styles.chartTitle, marginTop: 18 }}>Alertas</h4>
              <ul className="gm-analytics-list">
                {(insights?.alerts || []).length ? insights?.alerts?.map((item) => (
                  <li key={item.text}><AlertTriangle size={14} /> {item.text}</li>
                )) : <li>Sem alertas para este período.</li>}
              </ul>
            </div>
          </section>
        </>
      ) : null}

      {section === 'products' ? (
        <ProductsSection
          styles={styles}
          sort={productSort}
          onSort={setProductSort}
          grain={grain}
          onGrain={setGrain}
          products={productsBundle?.products || []}
          lowConversion={productsBundle?.low_conversion || []}
          selectedId={selectedProduct}
          detail={productDetail}
          onSelect={setSelectedProduct}
          chartData={chartData}
        />
      ) : null}

      {section === 'sales' ? (
        <div>
          <section className="gm-analytics-cards">
            <MetricMini styles={styles} label="Receita no período" value={formatNumber(Number(sales?.revenue || 0), 'CFA')} hint={changeLabel(Number(sales?.revenue_change_pct))} />
            <MetricMini styles={styles} label="Pedidos" value={formatNumber(Number(sales?.orders || 0))} hint={changeLabel(Number(sales?.orders_change_pct))} />
            <MetricMini styles={styles} label="Ticket médio" value={formatNumber(Number(sales?.avg_ticket || 0), 'CFA')} hint={changeLabel(Number(sales?.avg_ticket_change_pct))} />
            <MetricMini styles={styles} label="Produtos vendidos" value={formatNumber(Number(sales?.products_sold || 0))} />
          </section>
          <div className="gm-charts-grid" style={styles.chartsGrid}>
            <TableBox styles={styles} title="Receita por categoria" columns={['Categoria', 'Visualizações', 'Vendas', 'Receita', 'Conversão']} rows={(sales?.by_category as Array<Record<string, unknown>> || []).map((row) => [String(row.category), formatNumber(Number(row.views)), formatNumber(Number(row.units)), formatNumber(Number(row.revenue), 'CFA'), `${row.conversion}%`])} />
            <TableBox
              styles={styles}
              title="Receita por vendedor"
              columns={['Vendedor', 'Visualizações', 'Vendas', 'Receita', 'Conversão']}
              rows={sellers.map((row) => [String(row.seller), formatNumber(Number(row.views)), formatNumber(Number(row.units)), formatNumber(Number(row.revenue), 'CFA'), `${row.conversion}%`])}
              onRowClick={(index) => setSelectedSeller(String(sellers[index]?.seller_id || ''))}
            />
          </div>
          {selectedSeller ? (
            <SellerDetail seller={sellers.find((row) => String(row.seller_id) === selectedSeller)} styles={styles} />
          ) : null}
        </div>
      ) : null}

      {section === 'users' ? (
        <div>
          <div className="gm-analytics-search">
            <Search size={16} />
            <input
              value={userQuery}
              placeholder="Pesquisar utilizador por nome ou ID interno"
              onChange={(event) => setUserQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && userQuery.trim()) {
                  void readJson<{ users?: Array<{ id: string }> }>(`${apiBaseUrl}/api/admin/analytics/users?q=${encodeURIComponent(userQuery.trim())}`)
                    .then((result) => {
                      const first = result.users?.[0];
                      if (first?.id) setSelectedUser(first.id);
                    })
                    .catch(() => undefined);
                }
              }}
            />
          </div>
          <TableBox
            styles={styles}
            title="Utilizadores mais activos"
            columns={['Utilizador', 'Sessões', 'Aberturas', 'Produtos vistos', 'Pedidos', 'Compras']}
            rows={(users?.users || []).map((row) => [String(row.display_name), formatNumber(Number(row.sessions)), formatNumber(Number(row.opens)), formatNumber(Number(row.product_views)), formatNumber(Number(row.orders)), formatNumber(Number(row.spent), 'CFA')])}
            onRowClick={(index) => setSelectedUser(String((users?.users || [])[index]?.user_id || ''))}
          />
          {userDetail ? (
            <article style={styles.chartBox}>
              <h4 style={styles.chartTitle}>Analytics do utilizador</h4>
              <p style={styles.chartSubtitle}>ID interno: {String(userDetail.user_id)}</p>
              <div className="gm-analytics-cards">
                <MetricMini styles={styles} label="Sessões" value={formatNumber(Number(userDetail.sessions))} />
                <MetricMini styles={styles} label="Aberturas" value={formatNumber(Number(userDetail.app_opens))} />
                <MetricMini styles={styles} label="Produtos vistos" value={formatNumber(Number(userDetail.product_views))} />
                <MetricMini styles={styles} label="Favoritos" value={formatNumber(Number(userDetail.favorites))} />
                <MetricMini styles={styles} label="Carrinho" value={formatNumber(Number(userDetail.add_to_cart))} />
                <MetricMini styles={styles} label="Pedidos" value={formatNumber(Number(userDetail.orders))} />
                <MetricMini styles={styles} label="Total comprado" value={formatNumber(Number(userDetail.total_spent), 'CFA')} />
                <MetricMini styles={styles} label="Eventos vistos" value={formatNumber(Number(userDetail.event_views))} />
                <MetricMini styles={styles} label="Anúncios clicados" value={formatNumber(Number(userDetail.ad_clicks))} />
              </div>
              <p style={styles.chartSubtitle}>Primeira actividade: {formatPtDate(String(userDetail.first_activity || ''))} · Última: {formatPtDate(String(userDetail.last_activity || ''))}</p>
              <h4 style={styles.chartTitle}>Actividade recente</h4>
              <ul className="gm-analytics-list">
                {((userDetail.recent_activity as Array<Record<string, unknown>>) || []).map((item, index) => (
                  <li key={`${item.at}-${index}`}>
                    {formatPtDate(String(item.at))} — {eventLabel(String(item.event_name))}
                    {item.product_title ? ` ${item.product_title}` : ''}
                    {item.search_term ? ` “${item.search_term}”` : ''}
                  </li>
                ))}
              </ul>
            </article>
          ) : null}
        </div>
      ) : null}

      {section === 'app' ? (
        <div>
          <section className="gm-analytics-cards">
            <MetricMini styles={styles} label="Aberturas" value={formatNumber(Number(traffic?.app_opens))} />
            <MetricMini styles={styles} label="Utilizadores únicos" value={formatNumber(Number(traffic?.unique_visitors))} />
            <MetricMini styles={styles} label="Sessões" value={formatNumber(Number(traffic?.sessions))} />
            <MetricMini styles={styles} label="Média por utilizador" value={String(traffic?.avg_sessions_per_user || 0)} />
            <MetricMini styles={styles} label="Duração média" value={`${Math.round(Number(traffic?.avg_session_duration_ms || 0) / 60000)} min`} />
          </section>
          <div className="gm-charts-grid" style={styles.chartsGrid}>
            <div style={styles.chartBox}>
              <div style={styles.chartHeader}>
                <h4 style={styles.chartTitle}>Aberturas por dia</h4>
                <GrainSwitch grain={grain} onChange={setGrain} />
              </div>
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="app_open" name="Aberturas" stroke="#0284c7" fill="#0284c733" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <TableBox
              styles={styles}
              title="Dispositivos / plataformas"
              columns={['Plataforma', 'Versão', 'SO', 'Aberturas', 'Utilizadores']}
              rows={(platforms?.platforms || []).map((row) => [String(row.platform), String(row.app_version || '—'), String(row.os_version || '—'), formatNumber(Number(row.opens)), formatNumber(Number(row.unique_users))])}
            />
          </div>
          <div className="gm-charts-grid" style={styles.chartsGrid}>
            <article style={styles.chartBox}>
              <h4 style={styles.chartTitle}>Retenção</h4>
              <p>Novos: {formatNumber(Number(retention?.new_users))}</p>
              <p>Recorrentes: {formatNumber(Number(retention?.returning_users))}</p>
              <p>Frequência média: {String(retention?.avg_frequency || 0)}</p>
              <p>D1: {retention?.d1 == null ? '—' : `${retention.d1}%`} · D7: {retention?.d7 == null ? '—' : `${retention.d7}%`} · D30: {retention?.d30 == null ? '—' : `${retention.d30}%`}</p>
            </article>
            <TableBox
              styles={styles}
              title="Saúde do aplicativo"
              columns={['Tipo', 'Origem', 'Ocorrências', 'Último']}
              rows={(health?.errors || []).length
                ? (health?.errors || []).map((row) => [String(row.type), String(row.source), formatNumber(Number(row.count)), formatPtDate(String(row.last_seen))])
                : [['Sem erros registados neste período', '—', '0', '—']]}
            />
          </div>
        </div>
      ) : null}

      {section === 'events' ? (
        <TableBox
          styles={styles}
          title="Eventos mais visualizados"
          columns={['Evento', 'Visualizações', 'Cliques', 'Utilizadores', 'Bilhetes', 'Receita']}
          rows={(events?.events || []).map((row) => [String(row.title), formatNumber(Number(row.views)), formatNumber(Number(row.clicks)), formatNumber(Number(row.unique_users)), formatNumber(Number(row.tickets)), formatNumber(Number(row.revenue), 'CFA')])}
        />
      ) : null}

      {section === 'ads' ? (
        <div className="gm-charts-grid" style={styles.chartsGrid}>
          <TableBox
            styles={styles}
            title="Anúncios mais clicados"
            columns={['Anúncio', 'Posição', 'Impressões', 'Cliques', 'CTR']}
            rows={(ads?.ads || []).map((row) => [String(row.title), String(row.slot || '—'), formatNumber(Number(row.impressions)), formatNumber(Number(row.clicks)), `${row.ctr}%`])}
          />
          <TableBox
            styles={styles}
            title="Melhor desempenho (CTR)"
            columns={['Anúncio', 'Impressões', 'Cliques', 'CTR']}
            rows={(ads?.by_ctr || []).map((row) => [String(row.title), formatNumber(Number(row.impressions)), formatNumber(Number(row.clicks)), `${row.ctr}%`])}
          />
        </div>
      ) : null}

      {section === 'traffic' ? (
        <div>
          <section className="gm-analytics-cards">
            <MetricMini styles={styles} label="Visitas no período" value={formatNumber(Number(traffic?.visits_period))} />
            <MetricMini styles={styles} label="Visitantes únicos" value={formatNumber(Number(traffic?.unique_visitors))} />
            <MetricMini styles={styles} label="Sessões" value={formatNumber(Number(traffic?.sessions))} />
            <MetricMini styles={styles} label="Média de sessões / utilizador" value={String(traffic?.avg_sessions_per_user || 0)} />
          </section>
          <div style={styles.chartBox}>
            <div style={styles.chartHeader}>
              <h4 style={styles.chartTitle}>Visitas por dia</h4>
              <GrainSwitch grain={grain} onChange={setGrain} />
            </div>
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="app_open" name="Visitas" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={String(entry.name)} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}

      {section === 'conversion' ? (
        <div className="gm-charts-grid" style={styles.chartsGrid}>
          <article style={styles.chartBox}>
            <h4 style={styles.chartTitle}>Funil de conversão</h4>
            <ul className="gm-analytics-funnel">
              {(funnel?.steps || []).map((step) => (
                <li key={String(step.key)}>
                  <strong>{String(step.label)}</strong>
                  <span>{formatNumber(Number(step.value))}</span>
                  <small>{String(step.pct_of_previous)}% da etapa anterior · {String(step.pct_of_first)}% do topo</small>
                </li>
              ))}
            </ul>
          </article>
          <TableBox
            styles={styles}
            title="Termos mais pesquisados"
            columns={['Termo', 'Pesquisas', 'Sem resultados', 'Utilizadores']}
            rows={(searches?.terms || []).map((row) => [String(row.term), formatNumber(Number(row.searches)), formatNumber(Number(row.no_results)), formatNumber(Number(row.unique_users))])}
          />
          <TableBox
            styles={styles}
            title="Pesquisas sem resultados"
            columns={['Termo', 'Pesquisas']}
            rows={(searches?.no_results || []).map((row) => [String(row.term), formatNumber(Number(row.no_results || row.searches))])}
          />
          <TableBox
            styles={styles}
            title="Categorias"
            columns={['Categoria', 'Visualizações', 'Vendidos', 'Receita', 'Conversão']}
            rows={categories.map((row) => [String(row.category), formatNumber(Number(row.views)), formatNumber(Number(row.units)), formatNumber(Number(row.revenue), 'CFA'), `${row.conversion}%`])}
          />
        </div>
      ) : null}

      {section === 'reports' ? (
        <article style={styles.chartBox}>
          <h4 style={styles.chartTitle}>Exportar relatório</h4>
          <p style={styles.chartSubtitle}>CSV do período {applied.label}. Requer sessão de administrador.</p>
          <div className="gm-analytics-export">
            {[
              ['products', 'Produtos / visualizações'],
              ['sales', 'Vendas'],
              ['users', 'Utilizadores'],
              ['ads', 'Anúncios'],
              ['events', 'Eventos'],
              ['searches', 'Pesquisas'],
            ].map(([type, label]) => (
              <button
                key={type}
                type="button"
                className="gm-analytics-export-btn"
                onClick={() => {
                  void (async () => {
                    const response = await fetch(exportUrl(type));
                    if (!response.ok) throw new Error('Falha ao exportar');
                    const blob = await response.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `gmarket-analytics-${type}.csv`;
                    link.click();
                    URL.revokeObjectURL(url);
                  })().catch((error) => setErrorMsg(error instanceof Error ? error.message : 'Falha ao exportar'));
                }}
              >
                <Download size={16} /> {label}
              </button>
            ))}
          </div>
        </article>
      ) : null}
    </div>
  );
}

function GrainSwitch({ grain, onChange }: { grain: 'day' | 'week' | 'month'; onChange: (value: 'day' | 'week' | 'month') => void }) {
  return (
    <div className="gm-analytics-grain">
      {(['day', 'week', 'month'] as const).map((item) => (
        <button key={item} type="button" className={grain === item ? 'is-active' : ''} onClick={() => onChange(item)}>
          {item === 'day' ? 'Dia' : item === 'week' ? 'Semana' : 'Mês'}
        </button>
      ))}
    </div>
  );
}

function MetricMini({ styles, label, value, hint }: { styles: Styles; label: string; value: string; hint?: string }) {
  return (
    <article className="gm-metric-card" style={styles.metricCard}>
      <span style={styles.cardLabel}>{label}</span>
      <h3 style={styles.cardValue}>{value}</h3>
      {hint ? <p style={styles.cardTrend}>{hint}</p> : null}
    </article>
  );
}

function TableBox({
  styles,
  title,
  columns,
  rows,
  onRowClick,
}: {
  styles: Styles;
  title: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  onRowClick?: (index: number) => void;
}) {
  return (
    <article style={styles.chartBox}>
      <h4 style={styles.chartTitle}>{title}</h4>
      <div className="gm-analytics-table-wrap">
        <table style={styles.adminTable}>
          <thead>
            <tr>{columns.map((col) => <th key={col}>{col}</th>)}</tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row, index) => (
              <tr key={`${row[0]}-${index}`} onClick={onRowClick ? () => onRowClick(index) : undefined} style={onRowClick ? { cursor: 'pointer' } : undefined}>
                {row.map((cell, cellIndex) => <td key={`${index}-${cellIndex}`}>{cell}</td>)}
              </tr>
            )) : (
              <tr><td colSpan={columns.length}>Sem dados neste período.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
}

function ProductsSection({
  styles,
  sort,
  onSort,
  grain,
  onGrain,
  products,
  lowConversion,
  selectedId,
  detail,
  onSelect,
  chartData,
}: {
  styles: Styles;
  sort: string;
  onSort: (value: string) => void;
  grain: 'day' | 'week' | 'month';
  onGrain: (value: 'day' | 'week' | 'month') => void;
  products: Array<Record<string, unknown>>;
  lowConversion: Array<Record<string, unknown>>;
  selectedId: string | null;
  detail: Record<string, unknown> | null;
  onSelect: (id: string) => void;
  chartData: Array<Record<string, number | string>>;
}) {
  return (
    <div>
      <div className="gm-analytics-toolbar">
        <select value={sort} onChange={(event) => onSort(event.target.value)}>
          <option value="views_desc">Mais visualizados</option>
          <option value="views_asc">Menos visualizados</option>
          <option value="recent">Mais recentes</option>
          <option value="growth">Maior crescimento</option>
          <option value="sold_desc">Mais vendidos</option>
          <option value="revenue_desc">Maior receita</option>
          <option value="conversion_desc">Maior conversão</option>
        </select>
        <GrainSwitch grain={grain} onChange={onGrain} />
      </div>
      <div style={styles.chartBox}>
        <h4 style={styles.chartTitle}>Visualizações de produtos</h4>
        <div style={{ width: '100%', height: 240 }}>
          <ResponsiveContainer>
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="product_view" name="Visualizações" stroke="#0284c7" fill="#0284c733" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <TableBox
        styles={styles}
        title="Ranking de produtos"
        columns={['Produto', 'Visualizações', 'Utilizadores únicos', 'Vendas', 'Unidades', 'Receita', 'Conversão', 'Última visualização']}
        rows={products.map((row, index) => [
          `${index + 1}. ${row.title}`,
          formatNumber(Number(row.views)),
          formatNumber(Number(row.unique_users)),
          formatNumber(Number(row.orders)),
          formatNumber(Number(row.units)),
          formatNumber(Number(row.revenue), 'CFA'),
          `${row.conversion}%`,
          row.last_viewed_at ? formatPtDate(String(row.last_viewed_at)) : '—',
        ])}
        onRowClick={(index) => onSelect(String(products[index]?.product_id || ''))}
      />
      <TableBox
        styles={styles}
        title="Alta procura e baixa conversão"
        columns={['Produto', 'Visualizações', 'Compras', 'Conversão']}
        rows={lowConversion.map((row) => [String(row.title), formatNumber(Number(row.views)), formatNumber(Number(row.orders)), `${row.conversion}%`])}
        onRowClick={(index) => onSelect(String(lowConversion[index]?.product_id || ''))}
      />
      {detail && selectedId ? (
        <article style={styles.chartBox}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BarChart3 size={18} />
            <h4 style={styles.chartTitle}>Analytics do produto — {String(detail.title)}</h4>
          </div>
          <div className="gm-analytics-cards">
            <MetricMini styles={styles} label="Visualizações" value={formatNumber(Number(detail.views))} />
            <MetricMini styles={styles} label="Utilizadores únicos" value={formatNumber(Number(detail.unique_users))} />
            <MetricMini styles={styles} label="Favoritos" value={formatNumber(Number(detail.favorites))} />
            <MetricMini styles={styles} label="Carrinho" value={formatNumber(Number((detail.funnel as Record<string, unknown> | undefined)?.add_to_cart))} />
            <MetricMini styles={styles} label="Compras" value={formatNumber(Number(detail.orders))} />
            <MetricMini styles={styles} label="Receita" value={formatNumber(Number(detail.revenue), 'CFA')} />
            <MetricMini styles={styles} label="Conversão" value={`${detail.conversion}%`} />
            <MetricMini styles={styles} label="Partilhas" value={formatNumber(Number(detail.shares))} />
          </div>
          <p style={styles.chartSubtitle}>
            Funil: Visualização ({formatNumber(Number((detail.funnel as Record<string, unknown>)?.views))})
            → Carrinho ({String((detail.funnel as Record<string, unknown>)?.view_to_cart)}%)
            → Checkout ({String((detail.funnel as Record<string, unknown>)?.cart_to_checkout)}%)
            → Compra ({String((detail.funnel as Record<string, unknown>)?.checkout_to_purchase)}%)
          </p>
          {detail.peak_day ? (
            <p style={styles.chartSubtitle}>Período de maior interesse: {formatPtDate(String((detail.peak_day as { bucket?: string }).bucket || ''))}</p>
          ) : null}
          <TableBox
            styles={styles}
            title="Origem dos acessos"
            columns={['Origem', 'Visualizações']}
            rows={((detail.sources as Array<Record<string, unknown>>) || []).map((row) => [String(row.source), formatNumber(Number(row.views))])}
          />
        </article>
      ) : null}
    </div>
  );
}

function SellerDetail({ seller, styles }: { seller?: Record<string, unknown>; styles: Styles }) {
  if (!seller) return null;
  return (
    <article style={styles.chartBox}>
      <h4 style={styles.chartTitle}>Desempenho do vendedor — {String(seller.seller)}</h4>
      <p>{formatNumber(Number(seller.views))} visualizações · {formatNumber(Number(seller.units))} vendas · {formatNumber(Number(seller.revenue), 'CFA')} · {String(seller.conversion)}% conversão</p>
      <TableBox
        styles={styles}
        title="Mais visualizados"
        columns={['Produto', 'Visualizações']}
        rows={((seller.top_viewed as Array<Record<string, unknown>>) || []).map((row) => [String(row.title), formatNumber(Number(row.views))])}
      />
      <TableBox
        styles={styles}
        title="Mais vendidos"
        columns={['Produto', 'Unidades']}
        rows={((seller.top_sold as Array<Record<string, unknown>>) || []).map((row) => [String(row.title), formatNumber(Number(row.units))])}
      />
    </article>
  );
}
