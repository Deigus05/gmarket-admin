import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Package, Store, X } from 'lucide-react';
import { io } from 'socket.io-client';
import { API_BASE_URL, SOCKET_URL, adminFetch, getAdminToken, readApiBody } from '../lib/adminApi';
import {
  playAlertSound,
  pushSystemNotification,
  requestAdminNotifyPermission,
  type AdminAlert,
  type AdminAlertKind,
} from '../lib/adminNotify';

type SupportMessageEvent = {
  id?: string;
  conversation_id?: string;
  sender?: string;
  sender_type?: string;
  body?: string | null;
};

type NewOrderEvent = {
  id?: string;
  order_number?: string;
  store_name?: string;
  buyer_nome?: string;
  total?: number;
  title?: string;
};

function listFrom<T>(value: unknown, keys: string[]): T[] {
  if (Array.isArray(value)) return value as T[];
  const record = value as Record<string, unknown> | null;
  for (const key of keys) if (Array.isArray(record?.[key])) return record[key] as T[];
  return [];
}

function unreadFromConversation(item: { unread_count?: number; unread?: number | boolean }) {
  if (typeof item.unread_count === 'number') return item.unread_count;
  if (typeof item.unread === 'number') return item.unread;
  return item.unread ? 1 : 0;
}

function senderIsCustomer(event: SupportMessageEvent) {
  const sender = String(event.sender || event.sender_type || '').toLowerCase();
  return sender === 'customer';
}

type SellerApplicationEvent = {
  id?: string;
  kind?: string;
  title?: string;
  customer_name?: string;
  telefone?: string;
};

export default function AdminLiveAlerts({
  activeTab,
  onNavigate,
  onChatUnread,
  onPresence,
  onNewOrder,
  onNewSeller,
}: {
  activeTab: string;
  onNavigate: (tab: 'chat' | 'pedidos' | 'vendedores') => void;
  onChatUnread: (count: number) => void;
  onPresence: (onlineNow: number, updatedAt: string) => void;
  onNewOrder: () => void;
  onNewSeller?: () => void;
}) {
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const seenRef = useRef(new Set<string>());
  const tabRef = useRef(activeTab);
  const onChatUnreadRef = useRef(onChatUnread);
  const onPresenceRef = useRef(onPresence);
  const onNewOrderRef = useRef(onNewOrder);
  const onNewSellerRef = useRef(onNewSeller);
  tabRef.current = activeTab;
  onChatUnreadRef.current = onChatUnread;
  onPresenceRef.current = onPresence;
  onNewOrderRef.current = onNewOrder;
  onNewSellerRef.current = onNewSeller;

  const showAlert = (kind: AdminAlertKind, title: string, body: string, eventId: string) => {
    if (seenRef.current.has(eventId)) return;
    seenRef.current.add(eventId);
    const alert: AdminAlert = { id: eventId, kind, title, body, at: Date.now() };
    setAlerts((current) => [alert, ...current].slice(0, 5));
    const looking =
      (kind === 'chat' && tabRef.current === 'chat')
      || (kind === 'order' && tabRef.current === 'pedidos')
      || (kind === 'seller' && tabRef.current === 'vendedores');
    if (document.hidden || !looking) {
      void pushSystemNotification(alert);
    } else {
      playAlertSound();
    }
    window.setTimeout(() => {
      setAlerts((current) => current.filter((item) => item.id !== eventId));
    }, 10000);
  };

  const refreshUnread = async () => {
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/admin/support/conversations?limit=100&status=open`);
      const data = await readApiBody<unknown>(response);
      const list = listFrom<{ unread_count?: number; unread?: number | boolean }>(data, ['conversations', 'items']);
      onChatUnreadRef.current(list.reduce((total, item) => total + unreadFromConversation(item), 0));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void requestAdminNotifyPermission();
  }, []);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token, role: 'admin' },
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 12,
      timeout: 12000,
    });

    const onSupportMessage = (payload: SupportMessageEvent) => {
      void refreshUnread();
      if (!senderIsCustomer(payload)) return;
      const preview = (payload.body || '').trim() || 'Enviou uma imagem ou áudio.';
      showAlert(
        'chat',
        'Nova mensagem de suporte',
        preview.slice(0, 140),
        `chat:${payload.id || `${payload.conversation_id}:${Date.now()}`}`,
      );
    };

    const onNewOrderEvent = (payload: NewOrderEvent) => {
      onNewOrderRef.current();
      const number = payload.order_number || 'novo';
      const who = payload.buyer_nome || 'Cliente';
      const extra = payload.title ? ` — ${payload.title}` : '';
      showAlert(
        'order',
        `Pedido #${number}`,
        `${who}${extra}`.slice(0, 140),
        `order:${payload.id || number}`,
      );
    };

    const onSellerApplicationEvent = (payload: SellerApplicationEvent) => {
      onNewSellerRef.current?.();
      const kindLabel = payload.kind === 'store' ? 'Loja' : 'Fornecedor';
      const who = payload.customer_name || 'Cliente';
      showAlert(
        'seller',
        `${kindLabel} para verificar`,
        `${who}${payload.title ? ` — ${payload.title}` : ''}`.slice(0, 140),
        `seller:${payload.id || `${kindLabel}:${Date.now()}`}`,
      );
    };

    const onPresenceEvent = (payload: { onlineNow?: number; updatedAt?: string }) => {
      const next = Number(payload?.onlineNow);
      if (!Number.isFinite(next)) return;
      onPresenceRef.current(next, payload?.updatedAt || new Date().toISOString());
    };

    socket.on('support:message', onSupportMessage);
    socket.on('support:conversation', () => { void refreshUnread(); });
    socket.on('admin:new_order', onNewOrderEvent);
    socket.on('admin:seller_application', onSellerApplicationEvent);
    socket.on('presence:online', onPresenceEvent);
    socket.on('connect', () => { void refreshUnread(); });

    const poll = window.setInterval(() => { void refreshUnread(); }, 20000);
    void refreshUnread();

    return () => {
      window.clearInterval(poll);
      socket.off('support:message', onSupportMessage);
      socket.off('admin:new_order', onNewOrderEvent);
      socket.off('admin:seller_application', onSellerApplicationEvent);
      socket.off('presence:online', onPresenceEvent);
      socket.disconnect();
    };
  }, []);

  if (!alerts.length) return null;

  return (
    <div className="gm-admin-alerts" role="status" aria-live="polite">
      {alerts.map((alert) => (
        <button
          key={alert.id}
          type="button"
          className={`gm-admin-alert gm-admin-alert-${alert.kind}`}
          onClick={() => {
            onNavigate(alert.kind === 'chat' ? 'chat' : alert.kind === 'seller' ? 'vendedores' : 'pedidos');
            setAlerts((current) => current.filter((item) => item.id !== alert.id));
          }}
        >
          <span className="gm-admin-alert-icon">
            {alert.kind === 'chat' ? <MessageCircle size={18} /> : alert.kind === 'seller' ? <Store size={18} /> : <Package size={18} />}
          </span>
          <span className="gm-admin-alert-copy">
            <strong>{alert.title}</strong>
            <small>{alert.body}</small>
          </span>
          <span
            className="gm-admin-alert-close"
            onClick={(event) => {
              event.stopPropagation();
              setAlerts((current) => current.filter((item) => item.id !== alert.id));
            }}
            role="presentation"
          >
            <X size={14} />
          </span>
        </button>
      ))}
    </div>
  );
}
