import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, RefreshCw, RotateCcw, Search, XCircle } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'picked'
  | 'on_way'
  | 'arrived'
  | 'delivered'
  | 'cancelled';

type AdminOrder = {
  id: string;
  order_number: string;
  status: OrderStatus;
  fulfillment_method: 'entrega' | 'recolha';
  payment_method: 'entrega' | 'gpay';
  payment_status: 'pending' | 'paid' | 'refunded';
  buyer: { nome: string; apelido: string; telefone: string };
  delivery: { label: string; address: string } | null;
  store: {
    id: string | null;
    name: string;
    address?: string | null;
    phone?: string | null;
    opening_hours?: string | null;
  };
  items: {
    id: string;
    title: string;
    variant_label: string | null;
    image_url: string | null;
    quantity: number;
    line_total: number;
  }[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  cancelled_at: string | null;
  delivered_at?: string | null;
  created_at: string;
  updated_at: string;
};

type ReturnStatus = 'pending' | 'approved' | 'rejected' | 'refunded';

type OrderReturn = {
  id: string;
  order_id: string;
  order_item_id?: string | null;
  reason: string;
  photo_urls: string[];
  status: ReturnStatus;
  admin_note?: string | null;
  created_at: string;
  updated_at?: string;
  order_number?: string | null;
  buyer_nome?: string | null;
  buyer_telefone?: string | null;
};

const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Recusada',
  refunded: 'Reembolsada',
};

function returnStatusColors(status: ReturnStatus) {
  switch (status) {
    case 'approved':
      return { backgroundColor: '#E8F5E9', color: '#2E7D32' };
    case 'rejected':
      return { backgroundColor: '#FFEBEE', color: '#C62828' };
    case 'refunded':
      return { backgroundColor: '#E3F2FD', color: '#1565C0' };
    default:
      return { backgroundColor: '#FFF8E1', color: '#F57F17' };
  }
}

const STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pendente' },
  { value: 'preparing', label: 'A preparar' },
  { value: 'picked', label: 'Recolhido / Pronto' },
  { value: 'on_way', label: 'A caminho' },
  { value: 'arrived', label: 'Chegou' },
  { value: 'delivered', label: 'Entregue / Levantado' },
  { value: 'cancelled', label: 'Cancelado' },
];

const PICKUP_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pendente' },
  { value: 'preparing', label: 'A preparar' },
  { value: 'picked', label: 'Pronto para recolha' },
  { value: 'delivered', label: 'Recolhido na loja' },
  { value: 'cancelled', label: 'Cancelado' },
];

const FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Ativos' },
  { value: 'preparing', label: 'A preparar' },
  { value: 'on_way', label: 'A caminho' },
  { value: 'delivered', label: 'Entregues' },
  { value: 'cancelled', label: 'Cancelados' },
];

function statusOptionsFor(order: AdminOrder | null) {
  if (order?.fulfillment_method === 'recolha') return PICKUP_STATUS_OPTIONS;
  return STATUS_OPTIONS;
}

function statusLabel(status: OrderStatus, fulfillment?: AdminOrder['fulfillment_method']) {
  const options = fulfillment === 'recolha' ? PICKUP_STATUS_OPTIONS : STATUS_OPTIONS;
  return options.find((s) => s.value === status)?.label
    || STATUS_OPTIONS.find((s) => s.value === status)?.label
    || status;
}

function statusColors(status: OrderStatus) {
  switch (status) {
    case 'delivered':
      return { backgroundColor: '#E8F5E9', color: '#2E7D32' };
    case 'cancelled':
      return { backgroundColor: '#FFEBEE', color: '#C62828' };
    case 'on_way':
    case 'arrived':
      return { backgroundColor: '#e0f2fe', color: '#0369a1' };
    case 'picked':
      return { backgroundColor: '#FFF3E0', color: '#E65100' };
    default:
      return { backgroundColor: '#F3E5F5', color: '#6A1B9A' };
  }
}

function formatCfa(value: number) {
  return `${Number(value || 0).toLocaleString('pt-PT')} CFA`;
}

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-PT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrdersPanel({
  apiBaseUrl,
  refreshToken = 0,
}: {
  apiBaseUrl: string;
  refreshToken?: number;
}) {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<OrderStatus>('preparing');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [returns, setReturns] = useState<OrderReturn[]>([]);
  const [returnsLoading, setReturnsLoading] = useState(false);
  const [updatingReturnId, setUpdatingReturnId] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<OrderReturn[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [returnCountByOrder, setReturnCountByOrder] = useState<Record<string, number>>({});

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (!q) return orders;
    return orders.filter((order) => {
      if (order.order_number.toLowerCase().includes(q)) return true;
      if (
        [order.buyer.nome, order.buyer.apelido, order.buyer.telefone]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      ) {
        return true;
      }
      if ((order.store.name || '').toLowerCase().includes(q)) return true;
      return order.items.some(
        (item) =>
          item.title.toLowerCase().includes(q)
          || (item.variant_label || '').toLowerCase().includes(q),
      );
    });
  }, [orders, search]);

  const selected = useMemo(
    () => filteredOrders.find((order) => order.id === selectedId) || null,
    [filteredOrders, selectedId],
  );

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const query = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
      const response = await fetch(`${apiBaseUrl}/api/admin/orders${query}`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível carregar os pedidos.');
      }
      const list = (result.data || []) as AdminOrder[];
      setOrders(list);
      setSelectedId((current) => {
        if (current && list.some((order) => order.id === current)) return current;
        return list[0]?.id || null;
      });
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'Erro ao carregar pedidos.';
      if (!/failed to fetch|networkerror|load failed/i.test(message)) {
        alert(message);
      }
      setOrders([]);
      setSelectedId(null);
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, filter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    if (!refreshToken) return;
    void fetchOrders();
  }, [fetchOrders, refreshToken]);

  useEffect(() => {
    const q = search.trim();
    if (q && filter !== 'all') {
      setFilter('all');
    }
  }, [search]);

  useEffect(() => {
    if (!filteredOrders.length) {
      setSelectedId(null);
      return;
    }
    setSelectedId((current) => {
      if (current && filteredOrders.some((order) => order.id === current)) return current;
      return filteredOrders[0]?.id || null;
    });
  }, [filteredOrders]);

  useEffect(() => {
    if (selected) setDraftStatus(selected.status === 'cancelled' ? 'preparing' : selected.status);
  }, [selected]);

  const fetchReturns = useCallback(
    async (orderId: string) => {
      setReturnsLoading(true);
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/orders/${orderId}/returns`);
        const result = await response.json();
        if (!response.ok || !result.success) {
          setReturns([]);
          return;
        }
        setReturns((result.data || []) as OrderReturn[]);
      } catch {
        setReturns([]);
      } finally {
        setReturnsLoading(false);
      }
    },
    [apiBaseUrl],
  );

  const fetchPendingQueue = useCallback(async () => {
    setPendingLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/returns?status=pending`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        setPendingQueue([]);
        setReturnCountByOrder({});
        return;
      }
      const list = (result.data || []) as OrderReturn[];
      setPendingQueue(list);
      const counts: Record<string, number> = {};
      for (const item of list) {
        counts[item.order_id] = (counts[item.order_id] || 0) + 1;
      }
      setReturnCountByOrder(counts);
    } catch {
      setPendingQueue([]);
      setReturnCountByOrder({});
    } finally {
      setPendingLoading(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    if (!selectedId) {
      setReturns([]);
      return;
    }
    void fetchReturns(selectedId);
  }, [selectedId, fetchReturns]);

  useEffect(() => {
    void fetchPendingQueue();
  }, [fetchPendingQueue, orders.length]);

  const updateReturnStatus = async (returnId: string, status: ReturnStatus, orderId?: string) => {
    const targetOrderId = orderId || selectedId;
    if (!targetOrderId) return;
    setUpdatingReturnId(returnId);
    try {
      const response = await fetch(
        `${apiBaseUrl}/api/admin/orders/${targetOrderId}/returns/${returnId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível atualizar a devolução.');
      }
      setReturns((prev) => prev.map((item) => (item.id === returnId ? result.data : item)));
      await fetchPendingQueue();
      if (selectedId === targetOrderId) await fetchReturns(targetOrderId);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar devolução.');
    } finally {
      setUpdatingReturnId(null);
    }
  };

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    if (status === 'cancelled') return;
    setSavingId(orderId);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível atualizar o status.');
      }
      setOrders((prev) => prev.map((order) => (order.id === orderId ? result.data : order)));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar status.');
    } finally {
      setSavingId(null);
    }
  };

  const cancelOrder = async (order: AdminOrder) => {
    if (order.status === 'cancelled' || order.status === 'delivered') return;
    const confirmed = window.confirm(
      `Cancelar o pedido #${order.order_number}? O stock será devolvido.`,
    );
    if (!confirmed) return;

    setSavingId(order.id);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/orders/${order.id}/cancel`, {
        method: 'POST',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível cancelar o pedido.');
      }
      setOrders((prev) => prev.map((item) => (item.id === order.id ? result.data : item)));
      alert(`Pedido #${order.order_number} cancelado.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao cancelar pedido.');
    } finally {
      setSavingId(null);
    }
  };

  const advanceStatus = (order: AdminOrder) => {
    const flow = statusOptionsFor(order).filter((s) => s.value !== 'cancelled').map((s) => s.value);
    const index = flow.indexOf(order.status);
    if (index < 0 || index >= flow.length - 1) {
      // Pedido de recolha pode estar num estado de entrega legado — salta para entregue/levantado
      if (order.fulfillment_method === 'recolha' && order.status !== 'delivered') {
        updateStatus(order.id, 'delivered');
      }
      return;
    }
    updateStatus(order.id, flow[index + 1]);
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Gestão de Pedidos & Entregas</h1>
          <p style={styles.headerSubtitle}>
            Acompanhe encomendas reais, atualize o status da entrega e cancele quando necessário
          </p>
        </div>
        <button style={styles.refreshButton} onClick={fetchOrders} disabled={loading}>
          <RefreshCw size={16} /> {loading ? 'A carregar...' : 'Atualizar pedidos'}
        </button>
      </header>

      <div style={styles.filterRow}>
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            style={{
              ...styles.filterChip,
              ...(filter === item.value ? styles.filterChipActive : {}),
            }}
            onClick={() => setFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={styles.searchWrap}>
        <Search size={16} color="#0369a1" />
        <input
          style={styles.searchInput}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Pesquisar por nº do pedido ou nome do produto…"
          aria-label="Pesquisar pedidos"
        />
        {search.trim() ? (
          <button type="button" style={styles.searchClear} onClick={() => setSearch('')}>
            Limpar
          </button>
        ) : null}
      </div>

      <div style={styles.returnsInbox}>
        <div style={styles.returnsInboxHeader}>
          <h4 style={{ ...styles.chartTitle, marginBottom: 0 }}>
            <RotateCcw size={16} /> Devoluções pendentes ({pendingQueue.length})
          </h4>
          <button
            type="button"
            style={styles.refreshButton}
            onClick={() => void fetchPendingQueue()}
            disabled={pendingLoading}
          >
            <RefreshCw size={14} /> {pendingLoading ? 'A carregar...' : 'Atualizar'}
          </button>
        </div>
        <p style={styles.returnsHint}>
          Regra: só defeito de fábrica, até 7 dias após a entrega. Clique numa solicitação para abrir o
          pedido.
        </p>
        {pendingQueue.length === 0 ? (
          <p style={styles.emptyText}>
            {pendingLoading
              ? 'A carregar solicitações…'
              : 'Nenhuma solicitação pendente. Quando o cliente pedir devolução na app, aparece aqui.'}
          </p>
        ) : (
          <div style={styles.returnsInboxList}>
            {pendingQueue.map((ret) => (
              <button
                key={ret.id}
                type="button"
                style={styles.returnsInboxCard}
                onClick={() => {
                  setFilter('all');
                  setSelectedId(ret.order_id);
                }}
              >
                <div style={styles.returnCardTop}>
                  <strong>#{ret.order_number || ret.order_id.slice(0, 8)}</strong>
                  <span style={{ ...styles.badge, ...returnStatusColors(ret.status) }}>
                    {RETURN_STATUS_LABEL[ret.status]}
                  </span>
                </div>
                <div style={styles.orderCardMeta}>
                  {ret.buyer_nome || 'Cliente'} · {formatDate(ret.created_at)}
                </div>
                <div style={{ fontSize: 13, color: '#334155', textAlign: 'left', lineHeight: 1.4 }}>
                  {ret.reason}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`gm-split${selectedId ? ' gm-split-open' : ''}`} style={styles.split}>
        <div className="gm-split-list" style={styles.listBox}>
          <h4 style={styles.chartTitle}>
            <Package size={16} /> Pedidos ({filteredOrders.length}
            {search.trim() ? ` de ${orders.length}` : ''})
          </h4>
          {filteredOrders.length === 0 ? (
            <p style={styles.emptyText}>
              {search.trim()
                ? 'Nenhum pedido corresponde à pesquisa.'
                : 'Nenhum pedido neste filtro.'}
            </p>
          ) : (
            <div style={styles.orderList}>
              {filteredOrders.map((order) => {
                const first = order.items[0];
                const active = order.id === selectedId;
                const pendingCount = returnCountByOrder[order.id] || 0;
                return (
                  <button
                    key={order.id}
                    type="button"
                    style={{ ...styles.orderCard, ...(active ? styles.orderCardActive : {}) }}
                    onClick={() => setSelectedId(order.id)}
                  >
                    <div style={styles.orderCardTop}>
                      <strong>#{order.order_number}</strong>
                      <span style={{ ...styles.badge, ...statusColors(order.status) }}>
                        {statusLabel(order.status, order.fulfillment_method)}
                      </span>
                    </div>
                    <div style={styles.orderCardMeta}>
                      {first?.title || order.store.name}
                    </div>
                    <div style={styles.orderCardFooter}>
                      <span>{formatDate(order.created_at)}</span>
                      <span style={{ fontWeight: 800 }}>{formatCfa(order.total)}</span>
                    </div>
                    {pendingCount > 0 ? (
                      <div style={styles.returnListBadge}>
                        {pendingCount === 1
                          ? '1 devolução pendente'
                          : `${pendingCount} devoluções pendentes`}
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="gm-split-detail" style={styles.detailBox}>
          {selectedId ? (
            <button type="button" className="gm-mobile-back gm-split-back" onClick={() => setSelectedId(null)}>
              ‹ Pedidos
            </button>
          ) : null}
          {!selected ? (
            <p style={styles.emptyText}>Selecione um pedido para gerir.</p>
          ) : (
            <>
              <div style={styles.detailHeader}>
                <div>
                  <div style={styles.detailEyebrow}>Pedido</div>
                  <h3 style={styles.detailTitle}>#{selected.order_number}</h3>
                  <div style={styles.detailSub}>{formatDate(selected.created_at)}</div>
                </div>
                <span style={{ ...styles.badge, ...statusColors(selected.status) }}>
                  {statusLabel(selected.status, selected.fulfillment_method)}
                </span>
              </div>

              <div style={styles.returnsBox}>
                <div style={styles.infoLabel}>Devolução neste pedido</div>
                <p style={styles.returnsHint}>
                  Solicitações do cliente (motivo + foto). Só defeito de fábrica · 7 dias após entrega.
                </p>
                {returnsLoading ? (
                  <p style={styles.emptyText}>A carregar solicitações…</p>
                ) : returns.length === 0 ? (
                  <p style={styles.emptyText}>Sem solicitação de devolução neste pedido.</p>
                ) : (
                  returns.map((ret) => {
                    const item = selected.items.find((i) => i.id === ret.order_item_id);
                    return (
                      <div key={ret.id} style={styles.returnCard}>
                        <div style={styles.returnCardTop}>
                          <span style={{ ...styles.badge, ...returnStatusColors(ret.status) }}>
                            {RETURN_STATUS_LABEL[ret.status]}
                          </span>
                          <span style={styles.infoSub}>{formatDate(ret.created_at)}</span>
                        </div>
                        {item ? (
                          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                            {item.title}
                          </div>
                        ) : null}
                        <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.45 }}>
                          {ret.reason}
                        </div>
                        {ret.photo_urls?.length ? (
                          <div style={styles.returnPhotos}>
                            {ret.photo_urls.map((url) => (
                              <a key={url} href={url} target="_blank" rel="noreferrer">
                                <img src={url} alt="" style={styles.returnPhoto} />
                              </a>
                            ))}
                          </div>
                        ) : null}
                        {ret.status === 'pending' ? (
                          <div style={styles.returnActions}>
                            <button
                              type="button"
                              style={styles.primaryBtn}
                              disabled={updatingReturnId === ret.id}
                              onClick={() => updateReturnStatus(ret.id, 'approved')}
                            >
                              Aprovar
                            </button>
                            <button
                              type="button"
                              style={styles.secondaryBtn}
                              disabled={updatingReturnId === ret.id}
                              onClick={() => updateReturnStatus(ret.id, 'rejected')}
                            >
                              Recusar
                            </button>
                            <button
                              type="button"
                              style={styles.secondaryBtn}
                              disabled={updatingReturnId === ret.id}
                              onClick={() => updateReturnStatus(ret.id, 'refunded')}
                            >
                              Marcar reembolsada
                            </button>
                          </div>
                        ) : ret.status === 'approved' ? (
                          <div style={styles.returnActions}>
                            <button
                              type="button"
                              style={styles.primaryBtn}
                              disabled={updatingReturnId === ret.id}
                              onClick={() => updateReturnStatus(ret.id, 'refunded')}
                            >
                              Marcar reembolsada
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>

              <div style={styles.infoGrid}>
                <div style={styles.infoCard}>
                  <div style={styles.infoLabel}>Comprador</div>
                  <div style={styles.infoValue}>
                    {[selected.buyer.nome, selected.buyer.apelido].filter(Boolean).join(' ')}
                  </div>
                  <div style={styles.infoSub}>{selected.buyer.telefone}</div>
                </div>
                <div style={styles.infoCard}>
                  <div style={styles.infoLabel}>Loja</div>
                  <div style={styles.infoValue}>{selected.store.name}</div>
                  <div style={styles.infoSub}>
                    {selected.fulfillment_method === 'entrega' ? 'Entrega' : 'Recolha'}
                  </div>
                  {selected.fulfillment_method === 'recolha' && selected.store.phone ? (
                    <div style={styles.infoSub}>{selected.store.phone}</div>
                  ) : null}
                </div>
                <div style={styles.infoCard}>
                  <div style={styles.infoLabel}>Pagamento</div>
                  <div style={styles.infoValue}>
                    {selected.payment_method === 'gpay'
                      ? 'GPay'
                      : selected.fulfillment_method === 'recolha'
                        ? 'Na recolha'
                        : 'Na entrega'}
                  </div>
                  <div style={styles.infoSub}>
                    {selected.payment_status === 'paid'
                      ? 'Pago'
                      : selected.payment_status === 'refunded'
                        ? 'Reembolsado'
                        : 'Pendente'}
                  </div>
                </div>
                <div style={styles.infoCard}>
                  <div style={styles.infoLabel}>
                    {selected.fulfillment_method === 'recolha' ? 'Recolha na loja' : 'Entrega'}
                  </div>
                  {selected.fulfillment_method === 'recolha' ? (
                    <>
                      <div style={styles.infoValue}>
                        {selected.store.address || 'Endereço da loja não definido'}
                      </div>
                      <div style={styles.infoSub}>
                        {selected.store.opening_hours || 'Horário não definido'}
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={styles.infoValue}>
                        {selected.delivery?.label || 'Sem local'}
                      </div>
                      <div style={styles.infoSub}>
                        {selected.delivery?.address || 'Sem endereço de entrega'}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div style={styles.itemsBox}>
                <div style={styles.infoLabel}>Artigos</div>
                {selected.items.map((item) => (
                  <div key={item.id} style={styles.itemRow}>
                    {item.image_url ? (
                      <img src={item.image_url} alt="" style={styles.itemImage} />
                    ) : (
                      <div style={{ ...styles.itemImage, ...styles.itemImageFallback }}>
                        <Package size={16} color="#0369a1" />
                      </div>
                    )}
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{item.title}</div>
                      {item.variant_label ? (
                        <div style={styles.infoSub}>{item.variant_label}</div>
                      ) : null}
                      <div style={styles.infoSub}>Qtd. {item.quantity}</div>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{formatCfa(item.line_total)}</div>
                  </div>
                ))}
                <div style={styles.totals}>
                  <div style={styles.totalRow}>
                    <span>Subtotal</span>
                    <span>{formatCfa(selected.subtotal)}</span>
                  </div>
                  <div style={styles.totalRow}>
                    <span>Taxa de entrega</span>
                    <span>
                      {selected.delivery_fee > 0 ? formatCfa(selected.delivery_fee) : 'Grátis'}
                    </span>
                  </div>
                  <div style={{ ...styles.totalRow, fontWeight: 900, color: '#0c4a6e' }}>
                    <span>Total</span>
                    <span>{formatCfa(selected.total)}</span>
                  </div>
                </div>
              </div>

              {selected.status !== 'cancelled' && (
                <div style={styles.actionsBox}>
                  <div style={styles.actionRow}>
                    <label style={styles.formLabel}>Atualizar status</label>
                    <div style={styles.statusControls}>
                      <select
                        style={styles.select}
                        value={draftStatus === 'cancelled' ? selected.status : draftStatus}
                        onChange={(e) => setDraftStatus(e.target.value as OrderStatus)}
                        disabled={savingId === selected.id}
                      >
                        {statusOptionsFor(selected)
                          .filter((s) => s.value !== 'cancelled')
                          .map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        style={styles.primaryBtn}
                        disabled={
                          savingId === selected.id ||
                          draftStatus === selected.status ||
                          draftStatus === 'cancelled'
                        }
                        onClick={() => updateStatus(selected.id, draftStatus)}
                      >
                        {savingId === selected.id ? 'A guardar...' : 'Guardar status'}
                      </button>
                      {selected.status !== 'delivered' && (
                        <button
                          type="button"
                          style={styles.secondaryBtn}
                          disabled={savingId === selected.id}
                          onClick={() => advanceStatus(selected)}
                        >
                          Avançar etapa
                        </button>
                      )}
                    </div>
                  </div>

                  {selected.status !== 'delivered' && (
                    <button
                      type="button"
                      style={styles.cancelBtn}
                      disabled={savingId === selected.id}
                      onClick={() => cancelOrder(selected)}
                    >
                      <XCircle size={16} /> Cancelar encomenda
                    </button>
                  )}
                </div>
              )}

              {selected.status === 'cancelled' && (
                <div style={styles.cancelledNote}>
                  Pedido cancelado
                  {selected.cancelled_at ? ` · ${formatDate(selected.cancelled_at)}` : ''}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  topHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    gap: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 800,
    color: '#0f172a',
    margin: 0,
    letterSpacing: '-0.03em',
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  headerSubtitle: { fontSize: 14, color: '#64748b', marginTop: 6, fontWeight: 500 },
  refreshButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '11px 16px',
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(15, 23, 42, 0.08)',
    borderRadius: 12,
    color: '#0c4a6e',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  },
  filterRow: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  filterChip: {
    border: '1px solid rgba(15, 23, 42, 0.08)',
    backgroundColor: '#FFF',
    color: '#475569',
    borderRadius: 999,
    padding: '8px 14px',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  filterChipActive: {
    background: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
    color: '#FFF',
    borderColor: '#0c4a6e',
  },
  searchWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF',
    border: '1px solid rgba(15, 23, 42, 0.1)',
    borderRadius: 14,
    padding: '10px 14px',
    marginBottom: 16,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
  },
  searchInput: {
    flex: 1,
    border: 'none',
    outline: 'none',
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: 'transparent',
    fontFamily: 'inherit',
  },
  searchClear: {
    border: 'none',
    background: '#f1f5f9',
    color: '#475569',
    borderRadius: 999,
    padding: '6px 10px',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  split: {
    display: 'grid',
    gridTemplateColumns: 'minmax(280px, 360px) 1fr',
    gap: 20,
    alignItems: 'start',
  },
  listBox: {
    backgroundColor: '#FFF',
    border: '1px solid rgba(15, 23, 42, 0.06)',
    borderRadius: 18,
    padding: 18,
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
  },
  detailBox: {
    backgroundColor: '#FFF',
    border: '1px solid rgba(15, 23, 42, 0.06)',
    borderRadius: 18,
    padding: 22,
    minHeight: 420,
    maxHeight: '78vh',
    overflowY: 'auto',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)',
  },
  returnsInbox: {
    backgroundColor: '#fffbeb',
    border: '1px solid rgba(245, 158, 11, 0.35)',
    borderRadius: 18,
    padding: 18,
    marginBottom: 18,
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.04)',
  },
  returnsInboxHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  returnsInboxList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
    gap: 10,
  },
  returnsInboxCard: {
    textAlign: 'left',
    border: '1px solid rgba(245, 158, 11, 0.3)',
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 12,
    cursor: 'pointer',
  },
  returnListBadge: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: 800,
    color: '#b45309',
    backgroundColor: '#fef3c7',
    borderRadius: 999,
    padding: '4px 8px',
    display: 'inline-block',
  },
  chartTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: 14,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  emptyText: { color: '#94a3b8', fontSize: 13, margin: 0 },
  orderList: { display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 640, overflowY: 'auto' },
  orderCard: {
    textAlign: 'left',
    border: '1px solid rgba(15, 23, 42, 0.06)',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    cursor: 'pointer',
  },
  orderCardActive: {
    borderColor: '#0284c7',
    backgroundColor: '#e0f2fe',
  },
  orderCardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  orderCardMeta: { fontSize: 13, color: '#334155', fontWeight: 600, marginBottom: 8 },
  orderCardFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 12,
    color: '#94a3b8',
  },
  badge: {
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  detailHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
    gap: 12,
  },
  detailEyebrow: { fontSize: 12, fontWeight: 700, color: '#94a3b8' },
  detailTitle: {
    margin: '4px 0 0',
    fontSize: 26,
    fontWeight: 800,
    color: '#0c4a6e',
    letterSpacing: '-0.02em',
    fontFamily: "var(--gm-display, 'Outfit', sans-serif)",
  },
  detailSub: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
  infoGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 12,
    marginBottom: 18,
  },
  infoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    border: '1px solid rgba(15, 23, 42, 0.06)',
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: '#94a3b8',
    textTransform: 'uppercase',
    marginBottom: 4,
    letterSpacing: '0.06em',
  },
  infoValue: { fontSize: 14, fontWeight: 800, color: '#0f172a' },
  infoSub: { fontSize: 12, color: '#94a3b8', marginTop: 3, lineHeight: 1.4 },
  itemsBox: {
    borderTop: '1px solid rgba(15, 23, 42, 0.06)',
    paddingTop: 14,
    marginBottom: 18,
  },
  returnsBox: {
    border: '1px solid rgba(245, 158, 11, 0.35)',
    backgroundColor: '#fffbeb',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
  },
  returnsHint: {
    margin: '0 0 12px',
    fontSize: 12,
    color: '#64748b',
    lineHeight: 1.45,
  },
  returnCard: {
    backgroundColor: '#fffbeb',
    border: '1px solid rgba(245, 158, 11, 0.25)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  returnCardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  returnPhotos: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  returnPhoto: {
    width: 64,
    height: 64,
    borderRadius: 10,
    objectFit: 'cover',
    border: '1px solid rgba(15, 23, 42, 0.08)',
  },
  returnActions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  itemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  itemImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
    objectFit: 'cover',
    backgroundColor: '#e2e8f0',
  },
  itemImageFallback: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totals: {
    marginTop: 14,
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    padding: 12,
  },
  totalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 13,
    color: '#334155',
    marginBottom: 6,
  },
  actionsBox: {
    borderTop: '1px solid rgba(15, 23, 42, 0.06)',
    paddingTop: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  actionRow: { display: 'flex', flexDirection: 'column', gap: 8 },
  formLabel: { fontSize: 12, fontWeight: 700, color: '#475569' },
  statusControls: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  select: {
    minWidth: 160,
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid rgba(15, 23, 42, 0.1)',
    backgroundColor: '#f8fafc',
    fontSize: 13,
    color: '#0f172a',
  },
  primaryBtn: {
    background: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
    color: '#FFF',
    border: 'none',
    padding: '10px 14px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 8px 20px rgba(12, 74, 110, 0.2)',
  },
  secondaryBtn: {
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    border: 'none',
    padding: '10px 14px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  cancelBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    color: '#dc2626',
    border: '1px solid #fecaca',
    padding: '12px 14px',
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 800,
    cursor: 'pointer',
    width: 'fit-content',
  },
  cancelledNote: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fef2f2',
    color: '#dc2626',
    fontSize: 13,
    fontWeight: 700,
  },
};
