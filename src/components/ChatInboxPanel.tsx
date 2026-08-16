import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Lock, MessageCircle, RefreshCw, Search, Send, Unlock, X } from 'lucide-react';
import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL, SOCKET_URL, adminFetch, getAdminToken, readApiBody } from '../lib/adminApi';

type ConversationStatus = 'open' | 'closed';
type Conversation = {
  id: string;
  status: ConversationStatus;
  unread_count?: number;
  unread?: number | boolean;
  customer?: { nome?: string; apelido?: string; name?: string; email?: string; telefone?: string };
  user?: { nome?: string; apelido?: string; name?: string; email?: string; telefone?: string };
  subject?: string;
  last_message?: string;
  last_message_at?: string;
  updated_at?: string;
  created_at?: string;
};
type Message = {
  id: string;
  body?: string;
  text?: string;
  sender_role?: string;
  role?: string;
  sender?: string | { role?: string; nome?: string; name?: string };
  attachment_urls?: string[];
  image_urls?: string[];
  images?: Array<string | { url?: string }>;
  attachments?: Array<string | { url?: string }>;
  created_at: string;
};

function listFrom<T>(value: unknown, keys: string[]): T[] {
  if (Array.isArray(value)) return value as T[];
  const record = value as Record<string, unknown> | null;
  for (const key of keys) if (Array.isArray(record?.[key])) return record[key] as T[];
  return [];
}
function customerName(conversation: Conversation) {
  const person = conversation.customer || conversation.user;
  if (
    person?.nome === 'Visitante'
    || person?.name === 'Visitante'
    || /^visitor_/i.test(person?.telefone || '')
  ) {
    return 'Visitante';
  }
  const fullName = [person?.nome, person?.apelido].filter(Boolean).join(' ').trim();
  return fullName || person?.name || person?.email || person?.telefone || 'Cliente';
}
function customerPhone(conversation: Conversation) {
  return (conversation.customer || conversation.user)?.telefone || '';
}
function customerInitials(conversation: Conversation) {
  return customerName(conversation)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}
function messageImages(message: Message) {
  const values = message.attachment_urls || message.image_urls || message.images || message.attachments || [];
  return values
    .map((value) => typeof value === 'string' ? value : value.url)
    .filter((url): url is string => typeof url === 'string' && !isAudioUrl(url));
}
function isAudioUrl(url: string) {
  return /\.(m4a|aac|mp3|wav|webm|3gp|ogg)(?:[?#]|$)/i.test(url);
}
function messageAudios(message: Message) {
  const values = message.attachment_urls || message.image_urls || message.images || message.attachments || [];
  return values
    .map((value) => typeof value === 'string' ? value : value.url)
    .filter((url): url is string => typeof url === 'string' && isAudioUrl(url));
}
function formatDate(value?: string) {
  if (!value) return '';
  return new Date(value).toLocaleString('pt-PT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function unreadCount(conversation: Conversation) {
  if (typeof conversation.unread_count === 'number') return conversation.unread_count;
  if (typeof conversation.unread === 'number') return conversation.unread;
  return conversation.unread ? 1 : 0;
}

export default function ChatInboxPanel({ onUnreadChange }: { onUnreadChange: (count: number) => void }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<'all' | ConversationStatus>('open');
  const [query, setQuery] = useState('');
  const [body, setBody] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [customerTyping, setCustomerTyping] = useState(false);
  const threadEnd = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const typingConversationRef = useRef<string | null>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const customerTypingTimerRef = useRef<number | null>(null);

  const visibleConversations = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pt-PT');
    if (!normalizedQuery) return conversations;
    return conversations.filter((conversation) => (
      customerName(conversation).toLocaleLowerCase('pt-PT').includes(normalizedQuery)
      || conversation.id.toLocaleLowerCase('pt-PT').includes(normalizedQuery)
    ));
  }, [conversations, query]);
  const selected = useMemo(
    () => visibleConversations.find((conversation) => conversation.id === selectedId) || null,
    [selectedId, visibleConversations],
  );

  const fetchConversations = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '100');
      if (status !== 'all') params.set('status', status);
      const response = await adminFetch(`${API_BASE_URL}/api/admin/support/conversations?${params}`);
      const data = await readApiBody<unknown>(response);
      const list = listFrom<Conversation>(data, ['conversations', 'items']);
      setConversations(list);
      setSelectedId((current) => current && list.some((item) => item.id === current) ? current : list[0]?.id || null);
      onUnreadChange(list.reduce((total, item) => total + unreadCount(item), 0));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Erro ao carregar conversas.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [onUnreadChange, status]);

  const fetchMessages = useCallback(async (conversationId: string, quiet = false) => {
    try {
      const response = await adminFetch(
        `${API_BASE_URL}/api/admin/support/conversations/${conversationId}/messages?limit=100`,
      );
      const data = await readApiBody<unknown>(response);
      const list = listFrom<Message>(data, ['messages', 'items']);
      setMessages([...list].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      ));
    } catch (reason) {
      if (!quiet) setError(reason instanceof Error ? reason.message : 'Erro ao carregar mensagens.');
    }
  }, []);

  const markRead = useCallback(async (conversationId: string) => {
    await adminFetch(`${API_BASE_URL}/api/admin/support/conversations/${conversationId}/read`, { method: 'PATCH' });
    setConversations((current) => current.map((item) => (
      item.id === conversationId ? { ...item, unread: false, unread_count: 0 } : item
    )));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchConversations(), 250);
    return () => window.clearTimeout(timer);
  }, [fetchConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void fetchMessages(selectedId);
    void markRead(selectedId).then(() => fetchConversations(true));
  }, [fetchConversations, fetchMessages, markRead, selectedId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchConversations(true);
      if (selectedId) void fetchMessages(selectedId, true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [fetchConversations, fetchMessages, selectedId]);

  useEffect(() => {
    const token = getAdminToken();
    if (!token) return;
    const socket = io(SOCKET_URL, {
      auth: { token, role: 'admin' },
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 12,
      timeout: 12000,
    });
    socketRef.current = socket;
    const joinSelected = () => {
      if (selectedId) socket.emit('support:join', { conversation_id: selectedId });
    };
    const resync = () => {
      void fetchConversations(true);
      if (selectedId) void fetchMessages(selectedId, true);
    };
    const handleTyping = (event: {
      conversation_id?: string;
      role?: string;
      is_typing?: boolean;
    }) => {
      if (event.role !== 'customer' || event.conversation_id !== selectedId) return;
      if (customerTypingTimerRef.current) window.clearTimeout(customerTypingTimerRef.current);
      setCustomerTyping(event.is_typing === true);
      if (event.is_typing) {
        customerTypingTimerRef.current = window.setTimeout(
          () => setCustomerTyping(false),
          3500,
        );
      }
    };
    socket.on('connect', joinSelected);
    socket.on('support:message', resync);
    socket.on('support:conversation', resync);
    socket.on('support:typing', handleTyping);
    if (socket.connected) joinSelected();
    return () => {
      if (typingConversationRef.current) {
        socket.emit('support:typing', {
          conversation_id: typingConversationRef.current,
          is_typing: false,
        });
      }
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
      if (customerTypingTimerRef.current) window.clearTimeout(customerTypingTimerRef.current);
      typingConversationRef.current = null;
      setCustomerTyping(false);
      socketRef.current = null;
      socket.disconnect();
    };
  }, [fetchConversations, fetchMessages, selectedId]);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [customerTyping, messages]);

  const stopAdminTyping = () => {
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = null;
    if (typingConversationRef.current && socketRef.current) {
      socketRef.current.emit('support:typing', {
        conversation_id: typingConversationRef.current,
        is_typing: false,
      });
    }
    typingConversationRef.current = null;
  };

  const handleBodyChange = (value: string) => {
    setBody(value);
    if (!selectedId || !socketRef.current) return;
    const isTyping = value.trim().length > 0;
    if (isTyping && typingConversationRef.current !== selectedId) {
      socketRef.current.emit('support:typing', {
        conversation_id: selectedId,
        is_typing: true,
      });
      typingConversationRef.current = selectedId;
    }
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    if (isTyping) {
      typingStopTimerRef.current = window.setTimeout(() => {
        stopAdminTyping();
      }, 1400);
    } else {
      stopAdminTyping();
    }
  };

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || (!body.trim() && images.length === 0)) return;
    stopAdminTyping();
    setSending(true);
    try {
      const form = new FormData();
      if (body.trim()) form.append('body', body.trim());
      images.forEach((image) => form.append('attachments', image));
      const response = await adminFetch(
        `${API_BASE_URL}/api/admin/support/conversations/${selectedId}/messages`,
        { method: 'POST', body: form },
      );
      await readApiBody<unknown>(response);
      setBody('');
      setImages([]);
      await fetchMessages(selectedId);
      await fetchConversations(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async () => {
    if (!selected) return;
    const nextStatus: ConversationStatus = selected.status === 'closed' ? 'open' : 'closed';
    const response = await adminFetch(
      `${API_BASE_URL}/api/admin/support/conversations/${selected.id}/status`,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: nextStatus }) },
    );
    await readApiBody<unknown>(response);
    await fetchConversations();
  };

  return (
    <div className="gm-chat-page" style={{
      animation: 'fadeIn .2s',
      height: 'calc(100vh - 72px)',
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column',
    }}>
      <header style={styles.header}>
        <div><h1 style={styles.title}>Conversas de suporte</h1><p style={styles.subtitle}>Atendimento em tempo real aos clientes</p></div>
        <button style={styles.secondaryButton} onClick={() => void fetchConversations()} disabled={loading}>
          <RefreshCw size={16} /> {loading ? 'A atualizar…' : 'Atualizar'}
        </button>
      </header>
      <div style={styles.toolbar}>
        <div style={styles.search}><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar cliente ou conversa…" style={styles.searchInput} /></div>
        {(['open', 'closed', 'all'] as const).map((value) => (
          <button key={value} style={{ ...styles.filter, ...(status === value ? styles.filterActive : {}) }} onClick={() => setStatus(value)}>
            {value === 'open' ? 'Abertas' : value === 'closed' ? 'Fechadas' : 'Todas'}
          </button>
        ))}
      </div>
      {error ? <div role="alert" style={styles.error}>{error}</div> : null}
      <div className={`gm-split${selectedId ? ' gm-split-open' : ''}`} style={styles.split}>
        <section className="gm-split-list" style={styles.list}>
          {visibleConversations.length === 0 ? <p style={styles.empty}>Nenhuma conversa neste filtro.</p> : visibleConversations.map((conversation) => (
            <button key={conversation.id} onClick={() => setSelectedId(conversation.id)} style={{ ...styles.conversation, ...(selectedId === conversation.id ? styles.conversationActive : {}) }}>
              <span style={styles.avatar}>{customerInitials(conversation)}</span>
              <span style={styles.conversationContent}>
                <span style={styles.row}><strong style={styles.customerName}>{customerName(conversation)}</strong>{unreadCount(conversation) > 0 ? <span style={styles.unread}>{unreadCount(conversation)}</span> : null}</span>
                <span style={styles.preview}>{conversation.last_message || conversation.subject || 'Conversa de suporte'}</span>
                <span style={styles.date}>{formatDate(conversation.last_message_at || conversation.updated_at || conversation.created_at)}</span>
              </span>
            </button>
          ))}
        </section>
        <section className="gm-split-detail" style={styles.thread}>
          {!selected ? <div style={styles.emptyThread}><MessageCircle size={36} /><p>Selecione uma conversa.</p></div> : <>
            <button type="button" className="gm-mobile-back gm-split-back" onClick={() => setSelectedId(null)}>
              ‹ Conversas
            </button>
            <div style={styles.threadHeader}>
              <div style={styles.selectedCustomer}>
                <span style={{ ...styles.avatar, ...styles.headerAvatar }}>{customerInitials(selected)}</span>
                <div>
                  <strong style={styles.selectedName}>{customerName(selected)}</strong>
                  <div style={styles.selectedMeta}>
                    {customerPhone(selected) ? `${customerPhone(selected)} · ` : ''}
                    {selected.status === 'closed' ? 'Conversa fechada' : 'Conversa aberta'}
                  </div>
                </div>
              </div>
              <button style={styles.secondaryButton} onClick={() => void changeStatus()}>
                {selected.status === 'closed' ? <Unlock size={15} /> : <Lock size={15} />}
                {selected.status === 'closed' ? 'Reabrir' : 'Fechar'}
              </button>
            </div>
            <div style={styles.messages}>
              {messages.map((message) => {
                const sender = typeof message.sender === 'string' ? message.sender : message.sender?.role;
                const admin = (message.sender_role || message.role || sender) === 'admin';
                return <div key={message.id} style={{ ...styles.messageWrap, alignItems: admin ? 'flex-end' : 'flex-start' }}>
                  <div style={{ ...styles.message, ...(admin ? styles.adminMessage : {}) }}>
                    {message.body || message.text ? <p style={styles.messageBody}>{message.body || message.text}</p> : null}
                    {messageImages(message).length ? <div style={styles.messageImages}>{messageImages(message).map((url) => <a href={url} target="_blank" rel="noreferrer" key={url}><img src={url} alt="Anexo" style={styles.messageImage} /></a>)}</div> : null}
                    {messageAudios(message).map((url) => <audio key={url} controls preload="metadata" src={url} style={{ width: 280, maxWidth: '100%' }} />)}
                    <span style={styles.messageTime}>{formatDate(message.created_at)}</span>
                  </div>
                </div>;
              })}
              {customerTyping ? <div className="gm-chat-typing" aria-label="Cliente está a escrever"><span /><span /><span /></div> : null}
              <div ref={threadEnd} />
            </div>
            <form onSubmit={sendMessage} style={styles.composer}>
              {images.length ? <div style={styles.selectedImages}>{images.map((image, index) => <span key={`${image.name}-${index}`} style={styles.fileChip}>{image.name}<button type="button" onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))} style={styles.remove}><X size={12} /></button></span>)}</div> : null}
              <div style={styles.composerRow}>
                <label style={{ ...styles.iconButton, opacity: images.length >= 3 ? .45 : 1 }} title="Adicionar imagens"><ImagePlus size={19} /><input hidden type="file" accept="image/*" multiple disabled={images.length >= 3} onChange={(event) => { const next = Array.from(event.target.files || []); setImages((current) => [...current, ...next].slice(0, 3)); event.target.value = ''; }} /></label>
                <textarea value={body} onChange={(event) => handleBodyChange(event.target.value)} onBlur={stopAdminTyping} placeholder={selected.status === 'closed' ? 'Reabra a conversa para responder.' : 'Escreva uma resposta…'} disabled={selected.status === 'closed'} style={styles.textarea} rows={2} />
                <button type="submit" disabled={sending || selected.status === 'closed' || (!body.trim() && images.length === 0)} style={styles.send}><Send size={18} /></button>
              </div>
              <span style={styles.hint}>Até 3 imagens por mensagem.</span>
            </form>
          </>}
        </section>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 20 },
  title: { fontSize: 28, fontWeight: 800, color: '#0f172a' }, subtitle: { marginTop: 6, color: '#64748b', fontSize: 14 },
  toolbar: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  search: { flex: 1, minWidth: 240, display: 'flex', gap: 9, alignItems: 'center', background: '#fff', border: '1px solid #dbe3ed', borderRadius: 12, padding: '9px 12px', color: '#64748b' },
  searchInput: { flex: 1, border: 0, outline: 0, background: 'transparent', fontSize: 14 },
  filter: { border: '1px solid #dbe3ed', background: '#fff', color: '#475569', padding: '9px 13px', borderRadius: 999, fontWeight: 700, cursor: 'pointer' },
  filterActive: { background: '#0c4a6e', color: '#fff', borderColor: '#0c4a6e' },
  secondaryButton: { display: 'inline-flex', alignItems: 'center', gap: 7, border: '1px solid #dbe3ed', borderRadius: 10, padding: '9px 12px', background: '#fff', color: '#0c4a6e', fontWeight: 700, cursor: 'pointer' },
  error: { color: '#b91c1c', background: '#fef2f2', borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 13 },
  split: { flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(290px, 340px) minmax(420px, 1fr)', background: '#fff', border: '1px solid rgba(15,23,42,.08)', borderRadius: 18, overflow: 'hidden', boxShadow: '0 8px 24px rgba(15,23,42,.05)' },
  list: { overflowY: 'auto', borderRight: '1px solid #e2e8f0', padding: 10, display: 'flex', flexDirection: 'column', gap: 6, background: '#fff' },
  conversation: { display: 'flex', width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, textAlign: 'left', border: '1px solid transparent', borderRadius: 13, padding: 11, background: '#fff', cursor: 'pointer', color: '#0f172a' },
  conversationActive: { background: '#e0f2fe', borderColor: '#7dd3fc', boxShadow: '0 3px 10px rgba(2,132,199,.1)' },
  avatar: { width: 40, height: 40, flex: '0 0 40px', display: 'grid', placeItems: 'center', borderRadius: 999, background: '#dbeafe', color: '#075985', fontSize: 13, fontWeight: 800 },
  conversationContent: { minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
  customerName: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0f172a', fontSize: 14 },
  row: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }, preview: { fontSize: 12, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' },
  date: { color: '#94a3b8', fontSize: 11 }, unread: { minWidth: 21, height: 21, borderRadius: 999, background: '#0284c7', color: '#fff', fontSize: 11, display: 'grid', placeItems: 'center', padding: '0 6px' },
  thread: { minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }, threadHeader: { flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 16px', borderBottom: '1px solid #e2e8f0', background: '#fff', boxShadow: '0 2px 8px rgba(15,23,42,.04)', zIndex: 2 },
  selectedCustomer: { minWidth: 0, display: 'flex', alignItems: 'center', gap: 11 },
  headerAvatar: { width: 42, height: 42, flexBasis: 42 },
  selectedName: { display: 'block', color: '#0f172a', fontSize: 16, lineHeight: 1.25 },
  selectedMeta: { marginTop: 3, color: '#64748b', fontSize: 11 },
  messages: { minHeight: 0, flex: 1, overflowY: 'auto', padding: 18, background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: 10 },
  messageWrap: { display: 'flex', flexDirection: 'column' }, message: { maxWidth: '76%', padding: '10px 12px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px 14px 14px 4px' },
  adminMessage: { background: '#0c4a6e', color: '#fff', borderColor: '#0c4a6e', borderRadius: '14px 14px 4px 14px' }, messageBody: { margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.45, fontSize: 14 },
  messageTime: { display: 'block', fontSize: 10, opacity: .65, marginTop: 6, textAlign: 'right' }, messageImages: { display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  messageImage: { width: 130, height: 110, objectFit: 'cover', borderRadius: 9 }, composer: { borderTop: '1px solid #e2e8f0', padding: 12, background: '#fff' },
  composerRow: { display: 'flex', gap: 9, alignItems: 'flex-end' }, textarea: { flex: 1, resize: 'none', border: '1px solid #cbd5e1', borderRadius: 11, padding: 10, outlineColor: '#0284c7' },
  iconButton: { width: 40, height: 40, display: 'grid', placeItems: 'center', borderRadius: 10, background: '#e0f2fe', color: '#0369a1', cursor: 'pointer' },
  send: { width: 40, height: 40, display: 'grid', placeItems: 'center', border: 0, borderRadius: 10, background: '#0369a1', color: '#fff', cursor: 'pointer' },
  selectedImages: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }, fileChip: { display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: 190, overflow: 'hidden', background: '#f1f5f9', borderRadius: 999, padding: '5px 8px', fontSize: 11 },
  remove: { border: 0, background: 'transparent', display: 'grid', placeItems: 'center', padding: 0, cursor: 'pointer' }, hint: { display: 'block', color: '#94a3b8', fontSize: 10, marginTop: 5 },
  empty: { padding: 18, color: '#94a3b8', fontSize: 13 }, emptyThread: { flex: 1, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 10, color: '#94a3b8' },
};
