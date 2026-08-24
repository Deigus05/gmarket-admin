// src/App.tsx - PARTE 1
import React, { useState, useEffect, useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import ProductForm from './components/ProductForm';
import OrdersPanel from './components/OrdersPanel';
import PropertiesPanel from './components/PropertiesPanel';
import BannersPanel from './components/BannersPanel';
import PromotionsPanel from './components/PromotionsPanel';
import UsersPanel from './components/UsersPanel';
import GCoinPanel from './components/GCoinPanel';
import EventsPanel from './components/EventsPanel';
import ContatoPanel from './components/ContatoPanel';
import SellerApplicationsPanel from './components/SellerApplicationsPanel';
import ProductImportPanel from './components/ProductImportPanel';
import ChatInboxPanel from './components/ChatInboxPanel';
import AdminLiveAlerts from './components/AdminLiveAlerts';
import AnalyticsPanel from './components/analytics/AnalyticsPanel';
import { CatalogBadge, CatalogCard, CatalogChip, CatalogEmpty, CatalogGrid, CatalogToolbar } from './components/catalog/CatalogBrowser';
import { adminFetch as fetch, API_BASE_URL } from './lib/adminApi';
import { GMARKET_LOGO } from './lib/assets';
import { Eye, EyeOff, Trash2, MousePointer, RefreshCw, Layers, LayoutDashboard, ShoppingBag, Home, PlusCircle, Package, Megaphone, Percent, Users, Calendar, Wallet, Phone, Upload, MessageCircle, Radio, LogOut, MoreHorizontal, BarChart3, Store, CheckCircle2 } from 'lucide-react';
import { useAdminAuth } from './auth/AuthContext';

console.info('[GMarket Admin] API =', API_BASE_URL);

const CHART_COLORS = ['#16a34a', '#0284c7', '#059669', '#d97706', '#0c4a6e'];

function ChartTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value?: number | string; name?: string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  return (
    <div className="gm-tooltip">
      <span style={{ opacity: 0.7 }}>{label}</span>
      <strong>{Number(item.value ?? 0).toLocaleString('pt-PT')}</strong>
      <span style={{ opacity: 0.65 }}>{item.name}</span>
    </div>
  );
}

function buildWeeklyTrend(total: number) {
  const labels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  if (!total) return labels.map((name) => ({ name, acessos: 0 }));
  const curve = [0.42, 0.5, 0.58, 0.68, 0.8, 0.9, 1];
  return labels.map((name, i) => ({
    name,
    acessos: Math.max(1, Math.round(total * curve[i])),
  }));
}

const TAB_LABELS: Record<string, string> = {
  dashboard: 'Início',
  analytics: 'Analytics',
  pedidos: 'Pedidos',
  utilizadores: 'Utilizadores',
  gcoin: 'GCoin / GPay',
  imoveis: 'Imóveis',
  produtos: 'Produtos',
  importacao: 'Importação',
  banners: 'Banners',
  promocoes: 'Promoções',
  eventos: 'Eventos',
  chat: 'Chat',
  contato: 'Contato',
  lojas: 'Lojas',
  vendedores: 'Vendedores',
  more: 'Mais',
};



interface Product {
  id: string;
  titulo: string;
  preco: number;
  preco_gpay: number;
  image_url: string;
  image_urls?: string[];
  stock: number;
  status?: 'active' | 'inactive' | string | null;
  group_id?: string | null;
  group_label?: string | null;
  store_id?: string | null;
  category_id?: string | null;
}

interface Store {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  cover_url: string | null;
  rating_avg: number;
  review_count: number;
  verified: boolean;
  visible?: boolean;
  address?: string | null;
  phone?: string | null;
  opening_hours?: string | null;
  fulfillment_mode?: 'ambos' | 'entrega' | 'recolha';
}

type StoreFulfillmentMode = 'ambos' | 'entrega' | 'recolha';

function fulfillmentModeLabel(mode?: StoreFulfillmentMode | null) {
  switch (mode) {
    case 'entrega':
      return 'Só entrega';
    case 'recolha':
      return 'Só recolha';
    default:
      return 'Entrega e recolha';
  }
}

function isPendingProduct(status?: string | null) {
  const value = String(status || '').toLowerCase();
  return value === 'pending' || value === 'pending_approval' || value === 'awaiting_approval';
}

function storeIsVisible(store: { visible?: boolean }) {
  return store.visible !== false;
}

export default function App() {
  const { logout, user } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics' | 'imoveis' | 'produtos' | 'importacao' | 'lojas' | 'pedidos' | 'banners' | 'promocoes' | 'utilizadores' | 'gcoin' | 'eventos' | 'chat' | 'contato' | 'vendedores' | 'more'>('dashboard');
  const [chatUnread, setChatUnread] = useState(0);
  const [orderAlertCount, setOrderAlertCount] = useState(0);
  const [sellerAlertCount, setSellerAlertCount] = useState(0);
  const [orderRefreshToken, setOrderRefreshToken] = useState(0);
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [storesList, setStoresList] = useState<Store[]>([]);
  
  const [metrics, setMetrics] = useState({
    totalAcessos: 0,
    totalCliques: 0,
    totalPedidos: 0,
    pedidosAtivos: 0,
    onlineNow: 0,
  });
  const [liveChartData, setLiveChartData] = useState<{ name: string; acessos: number }[]>([]);
  const [loading, setLoading] = useState(false);
  const [presenceUpdatedAt, setPresenceUpdatedAt] = useState<string | null>(null);

  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [productActionId, setProductActionId] = useState<string | null>(null);

  const [storeName, setStoreName] = useState('');
  const [storeSlug, setStoreSlug] = useState('');
  const [storeLogoPreview, setStoreLogoPreview] = useState('');
  const [storeCoverPreview, setStoreCoverPreview] = useState('');
  const [storeLogoFile, setStoreLogoFile] = useState<File | null>(null);
  const [storeCoverFile, setStoreCoverFile] = useState<File | null>(null);
  const [storeVerified, setStoreVerified] = useState(true);
  const [storeAddress, setStoreAddress] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeOpeningHours, setStoreOpeningHours] = useState('');
  const [storeFulfillmentMode, setStoreFulfillmentMode] = useState<StoreFulfillmentMode>('ambos');
  const [savingStore, setSavingStore] = useState(false);
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [storeFormOpen, setStoreFormOpen] = useState(false);
  const [storeActionId, setStoreActionId] = useState<string | null>(null);
// src/App.tsx - PARTE 2

  const revokeIfBlob = (url: string) => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  };

  const fetchLiveMetrics = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const [dashboardRes, presenceRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/admin/dashboard`),
        fetch(`${API_BASE_URL}/api/admin/presence/online`),
      ]);
      const result = await dashboardRes.json();
      const presence = await presenceRes.json().catch(() => null);
      if (result.success) {
        const onlineNow = Number(
          presence?.success
            ? presence.data?.onlineNow
            : result.data.onlineNow || 0,
        );
        setMetrics({
          totalAcessos: result.data.totalAcessos,
          totalCliques: result.data.totalCliquesAnuncios,
          totalPedidos: result.data.totalPedidos || 0,
          pedidosAtivos: result.data.pedidosAtivos || 0,
          onlineNow,
        });
        setPresenceUpdatedAt(
          presence?.success && presence.data
            ? new Date().toISOString()
            : new Date().toISOString(),
        );
        setLiveChartData(buildWeeklyTrend(result.data.totalAcessos || 0));
      }
    } catch (error) {
      console.error('Erro ao conectar com a API de métricas:', error);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  };

  const fetchLiveProducts = async (opts?: { silent?: boolean }) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/products?include_inactive=true&_=${Date.now()}`,
        { cache: 'no-store' },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao recarregar produtos.');
      }
      setProductsList(result.data);
    } catch (error) {
      console.error('Erro ao buscar produtos:', error);
      // Não mostrar alert em falhas de rede transitórias (proxy/CF/rede).
      const message = error instanceof Error ? error.message : '';
      if (opts?.silent || /failed to fetch|networkerror|load failed/i.test(message)) {
        return;
      }
      alert(message || 'Erro ao recarregar produtos. Verifique se o backend está ativo.');
    }
  };

  const toggleProductVisibility = async (product: Product) => {
    const nextStatus = product.status === 'inactive' ? 'active' : 'inactive';
    setProductActionId(product.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || result.detail || 'Não foi possível alterar a visibilidade.');
      }
      setProductsList((current) => current.map((item) => (
        item.id === product.id ? { ...item, status: nextStatus } : item
      )));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao alterar visibilidade.');
    } finally {
      setProductActionId(null);
    }
  };

  const approveSellerProduct = async (product: Product) => {
    setProductActionId(product.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active' }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || result.detail || 'Não foi possível aprovar o produto.');
      }
      setProductsList((current) => current.map((item) => (
        item.id === product.id ? { ...item, status: 'active' } : item
      )));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao aprovar produto.');
    } finally {
      setProductActionId(null);
    }
  };

  const deleteProduct = async (product: Product) => {
    const confirmed = window.confirm(
      `Apagar “${product.titulo}”?\n\nSe já estiver em algum pedido (mesmo antigo), some do catálogo e do app, mas o histórico do pedido fica guardado.`,
    );
    if (!confirmed) return;

    setProductActionId(product.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || result.detail || 'Não foi possível apagar o produto.');
      }
      setProductsList((current) => current.filter((item) => item.id !== product.id));
      if (editingProductId === product.id) setEditingProductId(null);
      if (result.soft_deleted) {
        alert(result.message || 'Produto removido do catálogo (histórico de pedidos mantido).');
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao apagar produto.');
    } finally {
      setProductActionId(null);
    }
  };

  const fetchLiveStores = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/stores?include_hidden=true`);
      const result = await response.json();
      if (result.success) setStoresList(result.data);
    } catch (error) {
      console.error('Erro ao buscar lojas:', error);
    }
  };

  const resetStoreForm = (opts?: { open?: boolean }) => {
    setEditingStoreId(null);
    setStoreFormOpen(Boolean(opts?.open));
    setStoreName('');
    setStoreSlug('');
    revokeIfBlob(storeLogoPreview);
    revokeIfBlob(storeCoverPreview);
    setStoreLogoPreview('');
    setStoreCoverPreview('');
    setStoreLogoFile(null);
    setStoreCoverFile(null);
    setStoreVerified(true);
    setStoreAddress('');
    setStorePhone('');
    setStoreOpeningHours('');
    setStoreFulfillmentMode('ambos');
  };

  const startEditStore = (store: Store) => {
    revokeIfBlob(storeLogoPreview);
    revokeIfBlob(storeCoverPreview);
    setEditingStoreId(store.id);
    setStoreName(store.name || '');
    setStoreSlug(store.slug || '');
    setStoreLogoPreview(store.logo_url || '');
    setStoreCoverPreview(store.cover_url || '');
    setStoreLogoFile(null);
    setStoreCoverFile(null);
    setStoreVerified(Boolean(store.verified));
    setStoreAddress(store.address || '');
    setStorePhone(store.phone || '');
    setStoreOpeningHours(store.opening_hours || '');
    setStoreFulfillmentMode(
      store.fulfillment_mode === 'entrega' || store.fulfillment_mode === 'recolha'
        ? store.fulfillment_mode
        : 'ambos',
    );
    setStoreFormOpen(true);
    window.setTimeout(() => {
      document.getElementById('store-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const onPickStoreLogo = (file: File | null) => {
    revokeIfBlob(storeLogoPreview);
    setStoreLogoFile(file);
    setStoreLogoPreview(file ? URL.createObjectURL(file) : '');
  };

  const onPickStoreCover = (file: File | null) => {
    revokeIfBlob(storeCoverPreview);
    setStoreCoverFile(file);
    setStoreCoverPreview(file ? URL.createObjectURL(file) : '');
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) {
      alert('Informe o nome da loja!');
      return;
    }

    setSavingStore(true);
    try {
      const body = new FormData();
      body.append('name', storeName.trim());
      if (storeSlug.trim()) body.append('slug', storeSlug.trim());
      body.append('verified', String(storeVerified));
      body.append('address', storeAddress.trim());
      body.append('phone', storePhone.trim());
      body.append('opening_hours', storeOpeningHours.trim());
      body.append('fulfillment_mode', storeFulfillmentMode);
      if (storeLogoFile) body.append('logo', storeLogoFile);
      if (storeCoverFile) body.append('cover', storeCoverFile);

      const response = await fetch(
        editingStoreId ? `${API_BASE_URL}/api/stores/${editingStoreId}` : `${API_BASE_URL}/api/stores`,
        {
          method: editingStoreId ? 'PATCH' : 'POST',
          body,
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível salvar a loja.');
      }

      alert(editingStoreId ? 'Loja atualizada na nuvem!' : 'Loja criada e disponível no app!');
      resetStoreForm();
      fetchLiveStores();
    } catch (error) {
      console.error('Erro ao salvar loja:', error);
      alert(error instanceof Error ? error.message : 'Erro ao salvar loja.');
    } finally {
      setSavingStore(false);
    }
  };

  const toggleStoreVisibility = async (store: Store) => {
    const nextVisible = !storeIsVisible(store);
    setStoreActionId(store.id);
    try {
      const body = new FormData();
      body.append('visible', String(nextVisible));
      const response = await fetch(`${API_BASE_URL}/api/stores/${store.id}`, {
        method: 'PATCH',
        body,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível alterar a visibilidade da loja.');
      }
      setStoresList((current) => current.map((item) => (
        item.id === store.id ? { ...item, visible: nextVisible } : item
      )));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao alterar visibilidade da loja.');
    } finally {
      setStoreActionId(null);
    }
  };

  const deleteStore = async (store: Store) => {
    const confirmed = window.confirm(
      `Apagar a loja “${store.name}”?\n\nSe tiver produtos ou pedidos associados, não dá para apagar — nesse caso torne-a invisível.`,
    );
    if (!confirmed) return;

    setStoreActionId(store.id);
    try {
      const response = await fetch(`${API_BASE_URL}/api/stores/${store.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || result.detail || 'Não foi possível apagar a loja.');
      }
      setStoresList((current) => current.filter((item) => item.id !== store.id));
      if (editingStoreId === store.id) resetStoreForm();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao apagar loja.');
    } finally {
      setStoreActionId(null);
    }
  };

  useEffect(() => {
    // Métricas só no dashboard; catálogo (produtos/lojas) em todos os ecrãs que o usam.
    if (activeTab === 'dashboard') {
      void fetchLiveMetrics();
      return;
    }
    const needsProducts = activeTab === 'produtos'
      || activeTab === 'importacao'
      || activeTab === 'banners'
      || activeTab === 'promocoes';
    const needsStores = activeTab === 'produtos'
      || activeTab === 'importacao'
      || activeTab === 'lojas'
      || activeTab === 'banners'
      || activeTab === 'promocoes';
    if (needsProducts) void fetchLiveProducts({ silent: true });
    if (needsStores) void fetchLiveStores();
  }, [activeTab]);

  // Atualiza o contador de pessoas no app a cada 5s enquanto o Painel Geral está aberto.
  useEffect(() => {
    if (activeTab !== 'dashboard') return;
    const timer = setInterval(() => {
      void fetchLiveMetrics({ silent: true });
    }, 5000);
    return () => clearInterval(timer);
  }, [activeTab]);

  useEffect(() => {
    let cancelled = false;
    const loadPendingSellers = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/admin/seller/pending-count`);
        const result = await response.json();
        if (!cancelled && result?.success) {
          setSellerAlertCount(Number(result.data?.total || 0));
        }
      } catch {
        /* ignore */
      }
    };
    void loadPendingSellers();
    const timer = setInterval(() => { void loadPendingSellers(); }, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Socket em tempo real: presença, mensagens de suporte e pedidos novos.
  // (gerido em AdminLiveAlerts)

  const goToTab = (tab: typeof activeTab) => {
    if (tab === 'pedidos') setOrderAlertCount(0);
    if (tab === 'vendedores') setSellerAlertCount(0);
    setActiveTab(tab);
  };

  const primaryTabs = ['dashboard', 'pedidos', 'produtos', 'chat'] as const;
  const moreTabs = [
    { id: 'analytics' as const, label: 'Analytics', hint: 'Métricas e conversão', icon: BarChart3 },
    { id: 'utilizadores' as const, label: 'Utilizadores', hint: 'Contas e bloqueios', icon: Users },
    { id: 'gcoin' as const, label: 'GCoin / GPay', hint: 'Carteiras e movimentos', icon: Wallet },
    { id: 'imoveis' as const, label: 'Imóveis', hint: 'Listagens e agências', icon: Home },
    { id: 'importacao' as const, label: 'Importação', hint: 'CSV e catálogo', icon: Upload },
    { id: 'banners' as const, label: 'Banners', hint: 'Destaques do app', icon: Megaphone },
    { id: 'promocoes' as const, label: 'Promoções', hint: 'Campanhas e códigos', icon: Percent },
    { id: 'eventos' as const, label: 'Eventos', hint: 'Bilhetes e agendas', icon: Calendar },
    { id: 'contato' as const, label: 'Contato', hint: 'Pedidos de contacto', icon: Phone },
    { id: 'vendedores' as const, label: 'Vendedores', hint: 'Fornecedores e lojas', icon: Store },
    { id: 'lojas' as const, label: 'Lojas', hint: 'Parceiros e perfil', icon: Layers },
  ];
  const isPrimaryTab = (primaryTabs as readonly string[]).includes(activeTab);
  const moreTabHighlighted = activeTab === 'more' || !isPrimaryTab;

  const comparisonData = useMemo(
    () => [
      { name: 'Online', valor: metrics.onlineNow },
      { name: 'Acessos', valor: metrics.totalAcessos },
      { name: 'Cliques', valor: metrics.totalCliques },
      { name: 'Ativos', valor: metrics.pedidosAtivos },
      { name: 'Pedidos', valor: metrics.totalPedidos },
    ],
    [metrics]
  );

  return (
    <div className="gm-admin-shell" style={styles.adminWrapper}>
      <AdminLiveAlerts
        activeTab={activeTab}
        onNavigate={(tab) => goToTab(tab)}
        onChatUnread={setChatUnread}
        onPresence={(onlineNow, updatedAt) => {
          setMetrics((current) => (
            current.onlineNow === onlineNow ? current : { ...current, onlineNow }
          ));
          setPresenceUpdatedAt(updatedAt);
        }}
        onNewOrder={() => {
          setOrderAlertCount((count) => count + 1);
          setOrderRefreshToken((token) => token + 1);
        }}
        onNewSeller={() => {
          setSellerAlertCount((count) => count + 1);
        }}
      />
      <header className="gm-mobile-topbar">
        <div className="gm-mobile-topbar-brand">
          <img src={GMARKET_LOGO} alt="GMarket" className="gm-mobile-logo" />
          <div className="gm-mobile-topbar-text">
            <p className="gm-mobile-kicker">GMarket Admin</p>
            <strong className="gm-mobile-title">{TAB_LABELS[activeTab] || 'Painel'}</strong>
          </div>
        </div>
        <button
          type="button"
          className="gm-icon-btn"
          aria-label="Terminar sessão"
          onClick={() => void logout()}
        >
          <LogOut size={18} />
        </button>
      </header>

      <aside className="gm-sidebar" style={styles.sidebar}>
        <div style={styles.sidebarBrand}>
          <img
            src={GMARKET_LOGO}
            alt="GMarket Marketplace"
            style={styles.brandLogo}
          />
          <span style={styles.brandSub}>ADMIN</span>
          {user?.email ? <span className="gm-sidebar-user">{user.email}</span> : null}
        </div>
        <nav style={styles.sidebarMenu}>
          <button type="button" className={`gm-nav-btn${activeTab === 'dashboard' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('dashboard')}><LayoutDashboard size={18} /> Painel Geral</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'analytics' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('analytics')}><BarChart3 size={18} /> Analytics</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'pedidos' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('pedidos')}><Package size={18} /> Pedidos {orderAlertCount > 0 ? `(${orderAlertCount})` : ''}</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'utilizadores' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('utilizadores')}><Users size={18} /> Utilizadores</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'gcoin' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('gcoin')}><Wallet size={18} /> GCoin / GPay</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'imoveis' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('imoveis')}><Home size={18} /> Gerir Imóveis</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'produtos' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('produtos')}><ShoppingBag size={18} /> Produtos</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'importacao' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('importacao')}><Upload size={18} /> Importação</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'banners' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('banners')}><Megaphone size={18} /> Banners</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'promocoes' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('promocoes')}><Percent size={18} /> Promoções</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'eventos' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('eventos')}><Calendar size={18} /> Eventos</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'chat' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('chat')}><MessageCircle size={18} /> Chat {chatUnread > 0 ? `(${chatUnread})` : ''}</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'contato' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('contato')}><Phone size={18} /> Contato</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'vendedores' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('vendedores')}><Store size={18} /> Vendedores {sellerAlertCount > 0 ? `(${sellerAlertCount})` : ''}</button>
          <button type="button" className={`gm-nav-btn${activeTab === 'lojas' ? ' gm-nav-btn-active' : ''}`} style={styles.menuBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => goToTab('lojas')}><Layers size={18} /> Gerir Lojas</button>
        </nav>
        <div style={styles.sidebarFooter}>
          <div style={styles.sidebarFooterDot} />
          Empresa GMarket Lda
        </div>
        <button type="button" className="gm-sidebar-logout" onClick={() => void logout()}>
          <LogOut size={16} /> Terminar sessão
        </button>
      </aside>

      <main className="gm-main" style={styles.mainContent}>
        {activeTab === 'more' && (
          <section className="gm-more-page gm-page-screen">
            <header className="gm-native-header">
              <p className="gm-native-eyebrow">Módulos</p>
              <h1 className="gm-native-title">Mais</h1>
              <p className="gm-native-subtitle">Gestão avançada da operação</p>
            </header>
            <div className="gm-more-list">
              {moreTabs.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="gm-more-item"
                    onClick={() => goToTab(item.id)}
                  >
                    <span className="gm-more-icon"><Icon size={20} /></span>
                    <span className="gm-more-copy">
                      <strong>{item.label}</strong>
                      <small>{item.hint}</small>
                    </span>
                    <span className="gm-more-chevron">›</span>
                  </button>
                );
              })}
            </div>
            {user?.email ? (
              <p className="gm-more-account">Sessão: {user.email}</p>
            ) : null}
            <button type="button" className="gm-more-logout" onClick={() => void logout()}>
              <LogOut size={16} /> Terminar sessão
            </button>
          </section>
        )}

        {!isPrimaryTab && activeTab !== 'more' ? (
          <button type="button" className="gm-mobile-back" onClick={() => goToTab('more')}>
            ‹ Mais
          </button>
        ) : null}

        {activeTab === 'dashboard' && (
          <div className="gm-page-screen" style={{ animation: 'fadeIn 0.35s ease' }}>
            <header className="gm-page-header gm-native-header" style={styles.topHeader}>
              <div>
                <p style={styles.headerEyebrow}>Visão geral</p>
                <h1 style={styles.headerTitle}>Início</h1>
                <p style={styles.headerSubtitle}>Operação GMarket em tempo real</p>
              </div>
              <button className="gm-refresh-btn" style={styles.refreshButton} onClick={() => void fetchLiveMetrics()} disabled={loading}>
                <RefreshCw size={16} /> {loading ? 'A sincronizar...' : 'Atualizar'}
              </button>
            </header>

            <section className="gm-cards-five" style={styles.cardsRowFive}>
              <div className="gm-metric-card gm-metric-card-live" style={{ ...styles.metricCard, ...styles.metricCardLive }}>
                <div style={styles.cardHeader}>
                  <span style={styles.cardLabel}>Pessoas no App agora</span>
                  <div style={{ ...styles.iconContainer, background: 'linear-gradient(145deg, #dcfce7, #86efac)' }}>
                    <Radio size={18} color="#15803d" strokeWidth={2.25} />
                  </div>
                </div>
                <h3 style={{ ...styles.cardValue, color: '#15803d' }}>
                  {metrics.onlineNow.toLocaleString('pt-PT')}
                </h3>
                <p style={{ ...styles.cardTrend, color: '#15803d', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={styles.liveDot} />
                  Em tempo real
                  {presenceUpdatedAt
                    ? ` · ${new Date(presenceUpdatedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                    : ''}
                </p>
              </div>

              <div className="gm-metric-card" style={styles.metricCard}>
                <div style={styles.cardHeader}>
                  <span style={styles.cardLabel}>Aberturas do App</span>
                  <div style={{ ...styles.iconContainer, background: 'linear-gradient(145deg, #e0f2fe, #bae6fd)' }}><Eye size={18} color="#0369a1" strokeWidth={2.25} /></div>
                </div>
                <h3 style={styles.cardValue}>{metrics.totalAcessos.toLocaleString('pt-PT')}</h3>
                <p style={{ ...styles.cardTrend, color: '#059669' }}>Sincronizado via API</p>
              </div>

              <div className="gm-metric-card" style={styles.metricCard}>
                <div style={styles.cardHeader}>
                  <span style={styles.cardLabel}>Cliques em Anúncios</span>
                  <div style={{ ...styles.iconContainer, background: 'linear-gradient(145deg, #ecfdf5, #a7f3d0)' }}><MousePointer size={18} color="#059669" strokeWidth={2.25} /></div>
                </div>
                <h3 style={styles.cardValue}>{metrics.totalCliques.toLocaleString('pt-PT')}</h3>
                <p style={{ ...styles.cardTrend, color: '#059669' }}>Contabilidade em tempo real</p>
              </div>

              <div className="gm-metric-card" style={styles.metricCard}>
                <div style={styles.cardHeader}>
                  <span style={styles.cardLabel}>Pedidos Ativos</span>
                  <div style={{ ...styles.iconContainer, background: 'linear-gradient(145deg, #fffbeb, #fde68a)' }}><Package size={18} color="#d97706" strokeWidth={2.25} /></div>
                </div>
                <h3 style={styles.cardValue}>{metrics.pedidosAtivos.toLocaleString('pt-PT')}</h3>
                <p style={{ ...styles.cardTrend, color: '#64748b' }}>Em preparação ou entrega</p>
              </div>

              <div className="gm-metric-card" style={styles.metricCard}>
                <div style={styles.cardHeader}>
                  <span style={styles.cardLabel}>Total de Pedidos</span>
                  <div style={{ ...styles.iconContainer, background: 'linear-gradient(145deg, #e0f2fe, #7dd3fc)' }}><ShoppingBag size={18} color="#0c4a6e" strokeWidth={2.25} /></div>
                </div>
                <h3 style={styles.cardValue}>{metrics.totalPedidos.toLocaleString('pt-PT')}</h3>
                <p style={{ ...styles.cardTrend, color: '#64748b' }}>Histórico completo na nuvem</p>
              </div>
            </section>

            <section className="gm-charts-grid" style={styles.chartsGrid}>
              <div style={styles.chartBox}>
                <div style={styles.chartHeader}>
                  <div>
                    <h4 style={styles.chartTitle}>Tráfego Auditado do Aplicativo</h4>
                    <p style={styles.chartSubtitle}>Curva estimada com base no total atual</p>
                  </div>
                  <span style={styles.chartBadge}>Live</span>
                </div>
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer>
                    <AreaChart data={liveChartData.length > 0 ? liveChartData : buildWeeklyTrend(0)} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="accessGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0284c7" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#0284c7" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} dy={8} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
                      <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#0284c7', strokeWidth: 1, strokeDasharray: '4 4' }} />
                      <Area
                        type="monotone"
                        dataKey="acessos"
                        name="Acessos"
                        stroke="#0284c7"
                        strokeWidth={3}
                        fill="url(#accessGradient)"
                        dot={{ r: 4, fill: '#fff', stroke: '#0284c7', strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: '#0284c7', stroke: '#fff', strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div style={styles.chartBox}>
                <div style={styles.chartHeader}>
                  <div>
                    <h4 style={styles.chartTitle}>Comparativo de Métricas</h4>
                    <p style={styles.chartSubtitle}>Acessos, cliques e pedidos</p>
                  </div>
                </div>
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer>
                    <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="28%">
                      <CartesianGrid strokeDasharray="4 8" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} dy={8} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} width={48} />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(2, 132, 199, 0.06)' }} />
                      <Bar dataKey="valor" name="Total" radius={[10, 10, 4, 4]} maxBarSize={48}>
                        {comparisonData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          </div>
        )}
        {activeTab === 'analytics' && <AnalyticsPanel apiBaseUrl={API_BASE_URL} styles={styles} />}
        {activeTab === 'pedidos' && <OrdersPanel apiBaseUrl={API_BASE_URL} refreshToken={orderRefreshToken} />}

        {activeTab === 'utilizadores' && <UsersPanel apiBaseUrl={API_BASE_URL} styles={styles} />}

        {activeTab === 'gcoin' && <GCoinPanel apiBaseUrl={API_BASE_URL} styles={styles} />}

        {activeTab === 'imoveis' && <PropertiesPanel apiBaseUrl={API_BASE_URL} styles={styles} />}

        {activeTab === 'banners' && (
          <BannersPanel
            apiBaseUrl={API_BASE_URL}
            styles={styles}
            products={productsList}
            stores={storesList}
          />
        )}

        {activeTab === 'promocoes' && (
          <PromotionsPanel
            apiBaseUrl={API_BASE_URL}
            styles={styles}
            stores={storesList}
            products={productsList}
          />
        )}

        {activeTab === 'eventos' && <EventsPanel apiBaseUrl={API_BASE_URL} styles={styles} />}

        {activeTab === 'chat' && <ChatInboxPanel onUnreadChange={setChatUnread} />}

        {activeTab === 'contato' && <ContatoPanel apiBaseUrl={API_BASE_URL} styles={styles} />}

        {activeTab === 'vendedores' && (
          <SellerApplicationsPanel
            apiBaseUrl={API_BASE_URL}
            styles={styles}
            onPendingChange={setSellerAlertCount}
          />
        )}

        {activeTab === 'produtos' && (
          <div style={{ animation: 'fadeIn 0.2s' }}>
            <header style={styles.topHeader}>
              <div>
                <h1 style={styles.headerTitle}>Gestão de Stock & Catálogo</h1>
                <p style={styles.headerSubtitle}>Cadastre novos produtos na nuvem para atualizar o feed do aplicativo</p>
                <p style={{ ...styles.headerSubtitle, color: '#0284c7', fontWeight: 700 }}>
                  API: {API_BASE_URL || '(proxy local)'}
                </p>
              </div>
            </header>

            <div className="gm-catalog-section">
              <CatalogToolbar
                title="Produtos cadastrados"
                count={productsList.length}
                addLabel="Adicionar produto"
                formOpen={productFormOpen || Boolean(editingProductId)}
                onAdd={() => {
                  setEditingProductId(null);
                  setProductFormOpen(true);
                  window.setTimeout(() => {
                    document.getElementById('product-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 50);
                }}
                onCancel={() => {
                  setEditingProductId(null);
                  setProductFormOpen(false);
                }}
              />
              {productsList.filter((item) => isPendingProduct(item.status)).length > 0 ? (
                <p className="gm-catalog-alert">
                  {productsList.filter((item) => isPendingProduct(item.status)).length === 1
                    ? '1 produto de vendedor aguarda a sua aprovação antes de aparecer no app.'
                    : `${productsList.filter((item) => isPendingProduct(item.status)).length} produtos de vendedores aguardam aprovação antes de aparecer no app.`}
                </p>
              ) : null}
              {productsList.length === 0 ? (
                <CatalogEmpty>Nenhum produto ainda. Clique em Adicionar produto.</CatalogEmpty>
              ) : (
                <CatalogGrid>
                  {productsList.map((item) => {
                    const pending = isPendingProduct(item.status);
                    const storeName = storesList.find((store) => store.id === item.store_id)?.name;
                    return (
                      <CatalogCard
                        key={item.id}
                        image={item.image_urls?.[0] || item.image_url}
                        faded={item.status === 'inactive'}
                        title={item.titulo}
                        subtitle={`${item.preco ? parseFloat(item.preco as any).toLocaleString() : 0} CFA · ${item.preco_gpay ? parseFloat(item.preco_gpay as any).toLocaleString() : 0} GCoin${storeName ? ` · ${storeName}` : ''}`}
                        badges={(
                          <>
                            <CatalogBadge tone={item.stock > 0 ? 'ok' : 'danger'}>{item.stock} un</CatalogBadge>
                            <CatalogBadge tone={pending ? 'warn' : item.status === 'inactive' ? 'neutral' : 'ok'}>
                              {pending ? 'Aguarda aprovação' : item.status === 'inactive' ? 'Invisível' : 'Visível'}
                            </CatalogBadge>
                          </>
                        )}
                        actions={(
                          <>
                            <CatalogChip
                              onClick={() => {
                                setEditingProductId(item.id);
                                setProductFormOpen(true);
                                window.setTimeout(() => {
                                  document.getElementById('product-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }, 50);
                              }}
                            >
                              Editar
                            </CatalogChip>
                            {pending ? (
                              <CatalogChip
                                tone="success"
                                disabled={productActionId === item.id}
                                onClick={() => void approveSellerProduct(item)}
                              >
                                <CheckCircle2 size={14} /> Aprovar
                              </CatalogChip>
                            ) : (
                              <CatalogChip
                                tone={item.status === 'inactive' ? 'success' : 'ghost'}
                                disabled={productActionId === item.id}
                                onClick={() => void toggleProductVisibility(item)}
                              >
                                {item.status === 'inactive' ? <Eye size={14} /> : <EyeOff size={14} />}
                                {item.status === 'inactive' ? 'Tornar visível' : 'Invisível'}
                              </CatalogChip>
                            )}
                            <CatalogChip
                              tone="danger"
                              disabled={productActionId === item.id}
                              onClick={() => void deleteProduct(item)}
                            >
                              <Trash2 size={14} /> Apagar
                            </CatalogChip>
                          </>
                        )}
                      />
                    );
                  })}
                </CatalogGrid>
              )}
            </div>

            {(productFormOpen || editingProductId) ? (
              <div id="product-form">
                <ProductForm
                  apiBaseUrl={API_BASE_URL}
                  editingProductId={editingProductId}
                  stores={storesList}
                  products={productsList}
                  onCancelEdit={() => {
                    setEditingProductId(null);
                    setProductFormOpen(false);
                  }}
                  onSaved={() => {
                    setEditingProductId(null);
                    setProductFormOpen(false);
                    void fetchLiveProducts();
                  }}
                />
              </div>
            ) : null}
          </div>
        )}

        {activeTab === 'importacao' && (
          <ProductImportPanel
            apiBaseUrl={API_BASE_URL}
            stores={storesList}
            styles={styles}
          />
        )}

        {activeTab === 'lojas' && (
          <div style={{ animation: 'fadeIn 0.2s' }}>
            <header style={styles.topHeader}>
              <div>
                <h1 style={styles.headerTitle}>Gestão de Lojas Parceiras</h1>
                <p style={styles.headerSubtitle}>
                  Defina modalidade (entrega, recolha ou ambas), contacto e imagens do perfil
                </p>
              </div>
            </header>

            <div className="gm-catalog-section">
              <CatalogToolbar
                title="Lojas no catálogo"
                count={storesList.length}
                addLabel="Adicionar loja"
                formOpen={storeFormOpen}
                onAdd={() => {
                  resetStoreForm({ open: true });
                  window.setTimeout(() => {
                    document.getElementById('store-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 50);
                }}
                onCancel={resetStoreForm}
              />
              {storesList.length === 0 ? (
                <CatalogEmpty>Nenhuma loja ainda. Clique em Adicionar loja.</CatalogEmpty>
              ) : (
                <CatalogGrid>
                  {storesList.map((store) => {
                    const visible = storeIsVisible(store);
                    return (
                      <CatalogCard
                        key={store.id}
                        image={store.cover_url}
                        logo={store.logo_url}
                        faded={!visible}
                        title={store.name}
                        subtitle={`${store.slug}${store.phone ? ` · ${store.phone}` : ''}${store.address ? ` · ${store.address}` : ''}`}
                        badges={(
                          <>
                            <CatalogBadge
                              tone={
                                store.fulfillment_mode === 'entrega'
                                  ? 'info'
                                  : store.fulfillment_mode === 'recolha'
                                    ? 'warn'
                                    : 'purple'
                              }
                            >
                              {fulfillmentModeLabel(store.fulfillment_mode)}
                            </CatalogBadge>
                            <CatalogBadge tone={store.verified ? 'ok' : 'warn'}>
                              {store.verified ? 'Verificada' : 'Padrão'}
                            </CatalogBadge>
                            <CatalogBadge tone={visible ? 'ok' : 'neutral'}>
                              {visible ? 'Visível' : 'Invisível'}
                            </CatalogBadge>
                          </>
                        )}
                        actions={(
                          <>
                            <CatalogChip onClick={() => startEditStore(store)}>Editar</CatalogChip>
                            <CatalogChip
                              tone={visible ? 'ghost' : 'success'}
                              disabled={storeActionId === store.id}
                              onClick={() => void toggleStoreVisibility(store)}
                            >
                              {visible ? <EyeOff size={14} /> : <Eye size={14} />}
                              {visible ? 'Invisível' : 'Tornar visível'}
                            </CatalogChip>
                            <CatalogChip
                              tone="danger"
                              disabled={storeActionId === store.id}
                              onClick={() => void deleteStore(store)}
                            >
                              <Trash2 size={14} /> Apagar
                            </CatalogChip>
                          </>
                        )}
                      />
                    );
                  })}
                </CatalogGrid>
              )}
            </div>

            {storeFormOpen ? (
            <form id="store-form" onSubmit={handleSaveStore} style={styles.propertyForm}>
              <h3 style={styles.formSectionTitle}>
                <PlusCircle size={18} /> {editingStoreId ? 'Editar Loja' : 'Nova Loja no Catálogo'}
              </h3>

              <p style={styles.storeSectionLabel}>Identidade</p>
              <div style={styles.formGrid}>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Nome da Loja</label>
                  <input style={styles.formInput} placeholder="Ex: Favatex Official" value={storeName} onChange={e => setStoreName(e.target.value)} />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Slug (opcional)</label>
                  <input style={styles.formInput} placeholder="ex: favatex-official" value={storeSlug} onChange={e => setStoreSlug(e.target.value)} />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Verificada</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 13, fontWeight: 600, color: '#333' }}>
                    <input type="checkbox" checked={storeVerified} onChange={e => setStoreVerified(e.target.checked)} />
                    Loja oficial / verificada
                  </label>
                </div>
              </div>

              <p style={styles.storeSectionLabel}>Modalidade de pedido no app</p>
              <div style={styles.formGrid}>
                <div style={{ ...styles.inputGroup, gridColumn: 'span 2' }}>
                  <label style={styles.formLabel}>O que esta loja oferece</label>
                  <select
                    style={styles.formInput}
                    value={storeFulfillmentMode}
                    onChange={(e) => setStoreFulfillmentMode(e.target.value as StoreFulfillmentMode)}
                  >
                    <option value="ambos">Entrega e recolha</option>
                    <option value="entrega">Só entrega ao domicílio</option>
                    <option value="recolha">Só recolha na loja</option>
                  </select>
                  <span style={styles.fileHint}>
                    Controla as opções visíveis no checkout do app. Por omissão: as duas.
                  </span>
                </div>
              </div>

              <p style={styles.storeSectionLabel}>Contacto e recolha na loja</p>
              <div style={styles.formGrid}>
                <div style={{ ...styles.inputGroup, gridColumn: 'span 2' }}>
                  <label style={styles.formLabel}>Endereço (recolha)</label>
                  <input
                    style={styles.formInput}
                    placeholder="Ex: Av. Amílcar Cabral, Bissau"
                    value={storeAddress}
                    onChange={e => setStoreAddress(e.target.value)}
                    disabled={storeFulfillmentMode === 'entrega'}
                  />
                  {storeFulfillmentMode === 'entrega' ? (
                    <span style={styles.fileHint}>Não é obrigatório se a loja só faz entrega.</span>
                  ) : null}
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Contacto</label>
                  <input
                    style={styles.formInput}
                    placeholder="Ex: 955123456"
                    value={storePhone}
                    onChange={e => setStorePhone(e.target.value)}
                  />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Horário de funcionamento</label>
                  <input
                    style={styles.formInput}
                    placeholder="Ex: Seg–Sáb · 09:00–18:00"
                    value={storeOpeningHours}
                    onChange={e => setStoreOpeningHours(e.target.value)}
                    disabled={storeFulfillmentMode === 'entrega'}
                  />
                </div>
              </div>

              <p style={styles.storeSectionLabel}>Imagens</p>
              <div style={styles.formGrid}>
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Logo da loja</label>
                  <label style={styles.filePicker}>
                    {storeLogoFile ? storeLogoFile.name : 'Escolher logo (JPEG, PNG, WebP, GIF)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                      hidden
                      onChange={(e) => onPickStoreLogo(e.target.files?.[0] || null)}
                    />
                  </label>
                  <span style={styles.fileHint}>Foto de perfil / avatar da loja. Máx. 5 MB.</span>
                </div>
                <div style={{ ...styles.inputGroup, gridColumn: 'span 2' }}>
                  <label style={styles.formLabel}>Foto de capa</label>
                  <label style={styles.filePicker}>
                    {storeCoverFile ? storeCoverFile.name : 'Escolher capa (JPEG, PNG, WebP, GIF)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                      hidden
                      onChange={(e) => onPickStoreCover(e.target.files?.[0] || null)}
                    />
                  </label>
                  <span style={styles.fileHint}>Imagem larga (ex.: 1200×400). Aparece no topo do perfil. Máx. 5 MB.</span>
                </div>
              </div>

              {(storeLogoPreview || storeCoverPreview) && (
                <div style={styles.storePreviewRow}>
                  <div style={styles.storeCoverPreviewWrap}>
                    {storeCoverPreview ? (
                      <img src={storeCoverPreview} alt="Capa" style={styles.storeCoverPreview} />
                    ) : (
                      <div style={styles.storeCoverPlaceholder}>Sem capa</div>
                    )}
                    {storeLogoPreview ? (
                      <img src={storeLogoPreview} alt="Logo" style={styles.storeLogoPreview} />
                    ) : null}
                  </div>
                </div>
              )}

              <button type="submit" style={{ ...styles.submitFormBtn, opacity: savingStore ? 0.65 : 1 }} disabled={savingStore}>
                {savingStore ? 'A guardar...' : editingStoreId ? 'Atualizar Loja' : 'Publicar Loja na Nuvem'}
              </button>
            </form>
            ) : null}
          </div>
        )}
      </main>

      <nav className="gm-bottom-tabs" aria-label="Navegação principal">
        <button type="button" className={`gm-tab${activeTab === 'dashboard' ? ' gm-tab-active' : ''}`} onClick={() => goToTab('dashboard')}>
          <LayoutDashboard size={22} />
          <span>Início</span>
        </button>
        <button type="button" className={`gm-tab${activeTab === 'pedidos' ? ' gm-tab-active' : ''}`} onClick={() => goToTab('pedidos')}>
          <span className="gm-tab-icon-wrap">
            <Package size={22} />
            {orderAlertCount > 0 ? <i className="gm-tab-badge">{orderAlertCount > 9 ? '9+' : orderAlertCount}</i> : null}
          </span>
          <span>Pedidos</span>
        </button>
        <button type="button" className={`gm-tab${activeTab === 'produtos' ? ' gm-tab-active' : ''}`} onClick={() => goToTab('produtos')}>
          <ShoppingBag size={22} />
          <span>Produtos</span>
        </button>
        <button type="button" className={`gm-tab${activeTab === 'chat' ? ' gm-tab-active' : ''}`} onClick={() => goToTab('chat')}>
          <span className="gm-tab-icon-wrap">
            <MessageCircle size={22} />
            {chatUnread > 0 ? <i className="gm-tab-badge">{chatUnread > 9 ? '9+' : chatUnread}</i> : null}
          </span>
          <span>Chat</span>
        </button>
        <button type="button" className={`gm-tab${moreTabHighlighted ? ' gm-tab-active' : ''}`} onClick={() => goToTab('more')}>
          <MoreHorizontal size={22} />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  adminWrapper: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: 'transparent',
    fontFamily: "var(--gm-font, 'Plus Jakarta Sans', system-ui, sans-serif)",
    color: '#0f172a',
  },
  sidebar: {
    width: '260px',
    flexShrink: 0,
    background: 'linear-gradient(180deg, #0b1628 0%, #122033 55%, #0f1c2e 100%)',
    padding: '28px 14px 20px',
    display: 'flex',
    flexDirection: 'column',
    color: '#FFF',
    borderRight: '1px solid rgba(255,255,255,0.06)',
    boxShadow: '8px 0 32px rgba(11, 22, 40, 0.12)',
  },
  sidebarBrand: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '28px',
    padding: '8px 6px 14px',
  },
  brandLogo: {
    width: '100%',
    maxWidth: 125,
    height: 'auto',
    display: 'block',
    objectFit: 'contain',
    borderRadius: 10,
    background: '#f7f7f5',
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.22)',
  },
  brandSub: {
    display: 'block',
    color: '#7dd3fc',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.18em',
  },
  sidebarMenu: { display: 'flex', flexDirection: 'column', gap: 4, flex: 1, overflowY: 'auto' },
  menuBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    border: 'none',
    backgroundColor: 'transparent',
    color: 'rgba(226, 232, 240, 0.72)',
    padding: '11px 14px',
    borderRadius: 12,
    cursor: 'pointer',
    textAlign: 'left',
    fontSize: 13.5,
    fontWeight: 600,
    width: '100%',
  },
  menuBtnActive: {
    background: 'linear-gradient(90deg, rgba(2, 132, 199, 0.28), rgba(2, 132, 199, 0.08))',
    color: '#fff',
    boxShadow: 'inset 3px 0 0 #38bdf8',
  },
  sidebarFooter: {
    fontSize: 11,
    color: '#7dd3fc',
    textAlign: 'center',
    opacity: 0.85,
    paddingTop: 16,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sidebarFooterDot: {
    width: 6,
    height: 6,
    borderRadius: '50%',
    backgroundColor: '#34d399',
    boxShadow: '0 0 0 3px rgba(52, 211, 153, 0.2)',
  },
  mainContent: {
    flex: 1,
    padding: '36px 40px',
    overflowY: 'auto',
    minWidth: 0,
  },
  topHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 28,
    gap: 16,
  },
  headerEyebrow: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    color: '#0284c7',
    marginBottom: 6,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '-0.03em',
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  headerSubtitle: { fontSize: 14, color: '#64748b', marginTop: 6, fontWeight: 500 },
  refreshButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '11px 16px',
    backgroundColor: '#ffffff',
    border: '1px solid rgba(15, 23, 42, 0.08)',
    borderRadius: 12,
    color: '#0c4a6e',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    whiteSpace: 'nowrap',
  },
  cardsRow: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, marginBottom: 28 },
  cardsRowFour: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: 18,
    marginBottom: 24,
  },
  cardsRowFive: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
    gap: 16,
    marginBottom: 24,
  },
  metricCard: {
    backgroundColor: '#ffffff',
    padding: '22px 22px 20px',
    borderRadius: 18,
    border: '1px solid rgba(15, 23, 42, 0.06)',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
  },
  metricCardLive: {
    border: '1px solid rgba(22, 163, 74, 0.28)',
    background: 'linear-gradient(180deg, #f0fdf4 0%, #ffffff 55%)',
    boxShadow: '0 8px 24px rgba(22, 163, 74, 0.08)',
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#22c55e',
    boxShadow: '0 0 0 4px rgba(34, 197, 94, 0.18)',
    display: 'inline-block',
    flexShrink: 0,
  },
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardLabel: { fontSize: 13, fontWeight: 600, color: '#64748b', lineHeight: 1.3, maxWidth: '70%' },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  cardValue: {
    fontSize: 32,
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '-0.03em',
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  cardTrend: { fontSize: 12, fontWeight: 600, marginTop: 8 },
  chartsGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20 },
  chartBox: {
    backgroundColor: '#ffffff',
    padding: '22px 22px 12px',
    borderRadius: 18,
    border: '1px solid rgba(15, 23, 42, 0.06)',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
    marginBottom: 24,
  },
  chartHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
    gap: 12,
  },
  chartTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#0f172a',
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  chartSubtitle: { fontSize: 12, color: '#94a3b8', marginTop: 4, fontWeight: 500 },
  chartBadge: {
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#059669',
    backgroundColor: '#ecfdf5',
    border: '1px solid #a7f3d0',
    padding: '4px 8px',
    borderRadius: 999,
  },
  propertyForm: {
    backgroundColor: '#ffffff',
    padding: 24,
    borderRadius: 18,
    border: '1px solid rgba(15, 23, 42, 0.06)',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
    marginBottom: 24,
  },
  formSectionTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: '#0c4a6e',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  storeSectionLabel: {
    margin: '4px 0 10px',
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: '#64748b',
  },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 16 },
  inputGroup: { display: 'flex', flexDirection: 'column', gap: 6 },
  formLabel: { fontSize: 12, fontWeight: 700, color: '#475569' },
  formInput: {
    padding: '11px 12px',
    borderRadius: 10,
    border: '1px solid rgba(15, 23, 42, 0.1)',
    backgroundColor: '#f8fafc',
    fontSize: 13,
    color: '#0f172a',
    outline: 'none',
  },
  filePicker: {
    minHeight: 42,
    padding: '10px 14px',
    borderRadius: 10,
    border: '1px dashed #0284c7',
    backgroundColor: '#f0f9ff',
    color: '#0369a1',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 700,
  },
  fileHint: { color: '#94a3b8', fontSize: 11 },
  imagePreviewGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12, marginBottom: 18 },
  imagePreviewCard: {
    position: 'relative',
    border: '1px solid rgba(15, 23, 42, 0.08)',
    borderRadius: 12,
    padding: 8,
    backgroundColor: '#f8fafc',
  },
  imagePreview: { width: '100%', height: 105, objectFit: 'cover', borderRadius: 8, display: 'block' },
  imageOrderBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    padding: '3px 7px',
    borderRadius: 10,
    color: '#FFF',
    backgroundColor: '#0c4a6e',
    fontSize: 10,
    fontWeight: 800,
  },
  imageActions: { display: 'flex', justifyContent: 'center', gap: 6, marginTop: 8 },
  imageActionButton: {
    width: 30,
    height: 28,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid rgba(15, 23, 42, 0.1)',
    borderRadius: 7,
    backgroundColor: '#FFF',
    color: '#0c4a6e',
    cursor: 'pointer',
  },
  submitFormBtn: {
    background: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
    color: '#FFF',
    border: 'none',
    padding: '12px 20px',
    borderRadius: 12,
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 8px 20px rgba(12, 74, 110, 0.25)',
  },
  adminTable: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
  tableThRow: { borderBottom: '1px solid rgba(15, 23, 42, 0.06)' },
  tableTh: {
    padding: '12px 8px',
    fontSize: 11,
    color: '#94a3b8',
    textTransform: 'uppercase',
    fontWeight: 700,
    letterSpacing: '0.06em',
  },
  tableTdRow: { borderBottom: '1px solid rgba(15, 23, 42, 0.04)' },
  tableTd: { padding: '14px 8px', fontSize: 14, color: '#334155' },
  typeBadge: { padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700 },
  storePreviewRow: { marginBottom: 18 },
  storeCoverPreviewWrap: {
    position: 'relative',
    width: '100%',
    maxWidth: 520,
    height: 140,
    borderRadius: 16,
    overflow: 'hidden',
    border: '1px solid rgba(15, 23, 42, 0.08)',
    backgroundColor: '#f1f5f9',
  },
  storeCoverPreview: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  storeCoverPlaceholder: {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: 600,
  },
  storeLogoPreview: {
    position: 'absolute',
    left: 16,
    bottom: 12,
    width: 56,
    height: 56,
    borderRadius: 14,
    objectFit: 'cover',
    border: '3px solid #FFFFFF',
    backgroundColor: '#FFF',
  },
  editStoreBtn: {
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    border: 'none',
    padding: '8px 12px',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
};
