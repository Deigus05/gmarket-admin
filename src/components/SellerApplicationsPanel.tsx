import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Store, Truck, XCircle } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type SellerKind = 'supplier' | 'store';
type SellerStatus =
  | 'submitted'
  | 'under_review'
  | 'needs_changes'
  | 'approved'
  | 'rejected'
  | 'accepted'
  | 'draft';

type ApplicationListItem = {
  id: string;
  kind: SellerKind;
  status: SellerStatus;
  title: string;
  customer: { id: string; name: string; telefone: string | null };
  neighborhood: string;
  what_sells: string;
  category_names: string[];
  submitted_at: string | null;
  updated_at?: string | null;
  photo_preview?: string | null;
  store_id?: string | null;
};

type ApplicationDetail = ApplicationListItem & {
  payload: Record<string, unknown>;
  photo_urls: string[];
  logo_url?: string | null;
  cover_url?: string | null;
  space_photo_urls: string[];
  documents: Array<{ kind?: string; url?: string }>;
  correction_steps: string[];
  admin_message?: string | null;
  reviewed_at?: string | null;
};

type Styles = Record<string, React.CSSProperties>;

const STATUS_LABEL: Record<string, string> = {
  submitted: 'Novo',
  under_review: 'Em análise',
  needs_changes: 'Pedir correção',
  approved: 'Aprovado',
  accepted: 'Aceite',
  rejected: 'Recusado',
  draft: 'Rascunho',
};

const STATUS_COLOR: Record<string, { bg: string; color: string }> = {
  submitted: { bg: '#E3F2FD', color: '#1565C0' },
  under_review: { bg: '#FFF8E1', color: '#F9A825' },
  needs_changes: { bg: '#FFF3E0', color: '#EF6C00' },
  approved: { bg: '#E8F5E9', color: '#2E7D32' },
  accepted: { bg: '#E8F5E9', color: '#2E7D32' },
  rejected: { bg: '#FFEBEE', color: '#C62828' },
  draft: { bg: '#F1F5F9', color: '#64748B' },
};

const DOC_LABEL: Record<string, string> = {
  id_front: 'BI / ID frente',
  id_back: 'BI / ID verso',
  selfie: 'Selfie',
  nif: 'NIF',
  storefront: 'Frente da loja',
  other: 'Outro',
};

const PAYOUT_LABEL: Record<string, string> = {
  orange_money: 'Orange Money',
  transfer: 'Transferência',
  other: 'Outro',
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('pt-PT');
  } catch {
    return value;
  }
}

function Field({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div>
      <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#94a3b8' }}>
        {label}
      </p>
      <p style={{ margin: 0, fontSize: 14, color: '#0f172a', fontWeight: 600, whiteSpace: 'pre-wrap' }}>{value}</p>
    </div>
  );
}

function PhotoStrip({ urls, styles }: { urls: string[]; styles: Styles }) {
  if (!urls.length) return null;
  return (
    <div style={styles.imagePreviewGrid}>
      {urls.map((url) => (
        <a key={url} href={url} target="_blank" rel="noreferrer" style={styles.imagePreviewCard}>
          <img src={url} alt="" style={styles.imagePreview} />
        </a>
      ))}
    </div>
  );
}

export default function SellerApplicationsPanel({
  apiBaseUrl,
  styles,
  onPendingChange,
}: {
  apiBaseUrl: string;
  styles: Styles;
  onPendingChange?: (count: number) => void;
}) {
  const [kind, setKind] = useState<SellerKind | 'all'>('all');
  const [queue, setQueue] = useState<'pending' | 'all'>('pending');
  const [items, setItems] = useState<ApplicationListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');

  const fetchList = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (kind !== 'all') params.set('kind', kind);
      if (queue === 'pending') params.set('status', 'submitted,under_review');
      const response = await fetch(`${apiBaseUrl}/api/admin/seller/applications?${params.toString()}`);
      const result = await response.json().catch(() => null) as { success?: boolean; message?: string; data?: ApplicationListItem[] } | null;
      if (!result) {
        setErrorMsg(
          response.status === 404
            ? 'A API ainda está a atualizar. Espera um minuto e carrega de novo.'
            : `Não foi possível ler a resposta da API (${response.status || 'rede'}).`,
        );
        setItems([]);
        onPendingChange?.(0);
        return;
      }
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Não foi possível carregar os pedidos.');
        setItems([]);
        onPendingChange?.(0);
        return;
      }
      const rows = (result.data || []) as ApplicationListItem[];
      setItems(rows);
      if (queue === 'pending') onPendingChange?.(rows.length);
    } catch {
      setErrorMsg('Sem ligação ao backend.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, kind, queue, onPendingChange]);

  const fetchDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/seller/applications/${id}`);
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Não foi possível carregar o pedido.');
        }
        setDetail(result.data as ApplicationDetail);
        setAdminMessage(result.data?.admin_message || '');
      } catch (error) {
        alert(error instanceof Error ? error.message : 'Erro ao carregar o pedido.');
      } finally {
        setDetailLoading(false);
      }
    },
    [apiBaseUrl],
  );

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    if (selectedId) void fetchDetail(selectedId);
    else setDetail(null);
  }, [selectedId, fetchDetail]);

  const review = async (action: 'approve' | 'reject' | 'needs_changes') => {
    if (!selectedId) return;
    if ((action === 'reject' || action === 'needs_changes') && !adminMessage.trim()) {
      alert('Escreva o motivo para recusar ou pedir correção.');
      return;
    }
    const confirmLabel =
      action === 'approve'
        ? 'Aprovar este pedido?'
        : action === 'reject'
          ? 'Recusar este pedido?'
          : 'Pedir correção ao cliente?';
    if (!window.confirm(confirmLabel)) return;
    setSaving(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/seller/applications/${selectedId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, admin_message: adminMessage.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível atualizar o pedido.');
      }
      setDetail(result.data as ApplicationDetail);
      await fetchList();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar o pedido.');
    } finally {
      setSaving(false);
    }
  };

  const payload = detail?.payload || {};
  const canDecide = detail && (detail.status === 'submitted' || detail.status === 'under_review');
  const filteredHint = useMemo(() => {
    if (queue === 'pending') return 'Apenas pedidos novos ou em análise.';
    return 'Histórico completo, incluindo aprovados e recusados.';
  }, [queue]);

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Pedidos de vendedor</h1>
          <p style={styles.headerSubtitle}>
            Fornecedores informais e empresas que pediram loja própria. Aprove, peça correção ou recuse.
          </p>
        </div>
        <button type="button" style={styles.refreshButton} onClick={() => void fetchList()}>
          <RefreshCw size={16} /> Atualizar
        </button>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {([
          ['all', 'Todos'],
          ['supplier', 'Fornecedores'],
          ['store', 'Lojas'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setKind(id)}
            style={{
              ...styles.refreshButton,
              backgroundColor: kind === id ? '#0c4a6e' : '#fff',
              color: kind === id ? '#fff' : '#0c4a6e',
            }}
          >
            {id === 'supplier' ? <Truck size={15} /> : id === 'store' ? <Store size={15} /> : null}
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setQueue((current) => (current === 'pending' ? 'all' : 'pending'))}
          style={styles.refreshButton}
        >
          {queue === 'pending' ? 'Ver histórico' : 'Ver só pendentes'}
        </button>
      </div>
      <p style={{ margin: '0 0 16px', color: '#64748b', fontSize: 13 }}>{filteredHint}</p>

      {errorMsg ? (
        <div style={{ ...styles.chartBox, color: '#C62828', fontWeight: 600 }}>{errorMsg}</div>
      ) : null}

      <div className="gm-split-layout" style={{ display: 'grid', gridTemplateColumns: selectedId ? '1fr 1.1fr' : '1fr', gap: 18 }}>
        <div style={styles.chartBox}>
          <div style={styles.chartHeader}>
            <h3 style={styles.chartTitle}>{loading ? 'A carregar…' : `${items.length} pedido(s)`}</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={styles.adminTable}>
              <thead>
                <tr style={styles.tableThRow}>
                  <th style={styles.tableTh}>Pedido</th>
                  <th style={styles.tableTh}>Tipo</th>
                  <th style={styles.tableTh}>Conta</th>
                  <th style={styles.tableTh}>Estado</th>
                  <th style={styles.tableTh}>Enviado</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    style={{
                      ...styles.tableTdRow,
                      cursor: 'pointer',
                      backgroundColor: selectedId === item.id ? '#E3F2FD' : undefined,
                    }}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <td style={{ ...styles.tableTd, fontWeight: 700 }}>
                      {item.title}
                      {item.neighborhood ? (
                        <div style={{ fontWeight: 500, color: '#64748b', fontSize: 12 }}>{item.neighborhood}</div>
                      ) : null}
                    </td>
                    <td style={styles.tableTd}>{item.kind === 'store' ? 'Loja' : 'Fornecedor'}</td>
                    <td style={styles.tableTd}>
                      {item.customer.name}
                      <div style={{ color: '#64748b', fontSize: 12 }}>{item.customer.telefone || '—'}</div>
                    </td>
                    <td style={styles.tableTd}>
                      <span
                        style={{
                          ...styles.typeBadge,
                          backgroundColor: STATUS_COLOR[item.status]?.bg,
                          color: STATUS_COLOR[item.status]?.color,
                        }}
                      >
                        {STATUS_LABEL[item.status] || item.status}
                      </span>
                    </td>
                    <td style={styles.tableTd}>{formatDate(item.submitted_at)}</td>
                  </tr>
                ))}
                {!items.length && !loading ? (
                  <tr>
                    <td colSpan={5} style={{ ...styles.tableTd, textAlign: 'center', color: '#8E8E93' }}>
                      Nenhum pedido nesta fila.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        {selectedId ? (
          <div className="gm-split-detail" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <button type="button" className="gm-mobile-back gm-split-back" onClick={() => setSelectedId(null)}>
              ‹ Pedidos
            </button>
            <div style={styles.chartBox}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                <div>
                  <h4 style={{ ...styles.chartTitle, marginBottom: 4 }}>
                    {detail?.kind === 'store' ? <Store size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} /> : <Truck size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />}
                    {detail?.title || 'Detalhe'}
                  </h4>
                  <p style={{ margin: 0, color: '#8E8E93', fontSize: 13 }}>
                    {detailLoading ? 'A carregar…' : `${detail?.customer.name || ''} · ${detail?.customer.telefone || ''}`}
                  </p>
                </div>
                {detail ? (
                  <span
                    style={{
                      ...styles.typeBadge,
                      backgroundColor: STATUS_COLOR[detail.status]?.bg,
                      color: STATUS_COLOR[detail.status]?.color,
                    }}
                  >
                    {STATUS_LABEL[detail.status] || detail.status}
                  </span>
                ) : null}
              </div>

              {detail ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 18 }}>
                    <Field label="Tipo" value={detail.kind === 'store' ? 'Loja própria' : 'Fornecedor GMarket'} />
                    <Field label="Enviado" value={formatDate(detail.submitted_at)} />
                    <Field label="O que vende" value={String(payload.what_sells || detail.what_sells || '')} />
                    <Field label="Categorias" value={(detail.category_names || []).join(', ')} />
                    <Field label="Bairro" value={String(payload.neighborhood || detail.neighborhood || '')} />
                    {detail.kind === 'supplier' ? (
                      <>
                        <Field label="Stock agora" value={String(payload.stock_now || '')} />
                        <Field label="Entrega" value={String(payload.delivery_mode || '')} />
                        <Field label="Preço pedido" value={String(payload.asking_price || '')} />
                        <Field label="WhatsApp" value={String(payload.whatsapp || '')} />
                        <Field label="Notas" value={String(payload.notes || '')} />
                      </>
                    ) : (
                      <>
                        <Field label="Nome comercial" value={String(payload.trade_name || '')} />
                        <Field label="Nome legal" value={String(payload.legal_name || '')} />
                        <Field label="NIF" value={String(payload.nif || '')} />
                        <Field label="Responsável" value={`${payload.responsible_name || ''} ${payload.role ? `· ${payload.role}` : ''}`} />
                        <Field label="Telefone da loja" value={String(payload.store_phone || '')} />
                        <Field label="WhatsApp" value={String(payload.store_whatsapp || '')} />
                        <Field label="Email" value={String(payload.email || '')} />
                        <Field label="Morada" value={String(payload.address_details || '')} />
                        <Field label="Horário" value={String(payload.opening_hours || '')} />
                        <Field label="Modalidade" value={String(payload.fulfillment_mode || '')} />
                        <Field label="Zonas de entrega" value={String(payload.delivery_zones || '')} />
                        <Field label="Tempo de preparo" value={String(payload.prep_time || '')} />
                        <Field label="Payout" value={`${PAYOUT_LABEL[String(payload.payout_method || '')] || payload.payout_method || ''} ${payload.payout_holder ? `· ${payload.payout_holder}` : ''}`} />
                        <Field label="Conta de payout" value={String(payload.payout_account || '')} />
                      </>
                    )}
                  </div>

                  {detail.logo_url || detail.cover_url ? (
                    <div style={{ marginTop: 18 }}>
                      <p style={styles.storeSectionLabel}>Identidade visual</p>
                      <PhotoStrip urls={[detail.logo_url, detail.cover_url].filter(Boolean) as string[]} styles={styles} />
                    </div>
                  ) : null}

                  {detail.photo_urls?.length ? (
                    <div style={{ marginTop: 12 }}>
                      <p style={styles.storeSectionLabel}>Fotos dos produtos</p>
                      <PhotoStrip urls={detail.photo_urls} styles={styles} />
                    </div>
                  ) : null}

                  {detail.space_photo_urls?.length ? (
                    <div style={{ marginTop: 12 }}>
                      <p style={styles.storeSectionLabel}>Fotos do espaço</p>
                      <PhotoStrip urls={detail.space_photo_urls} styles={styles} />
                    </div>
                  ) : null}

                  {detail.documents?.length ? (
                    <div style={{ marginTop: 12 }}>
                      <p style={styles.storeSectionLabel}>Documentos</p>
                      <div style={styles.imagePreviewGrid}>
                        {detail.documents.map((doc, index) => (
                          <a key={`${doc.kind}-${index}`} href={doc.url} target="_blank" rel="noreferrer" style={styles.imagePreviewCard}>
                            <img src={doc.url} alt={doc.kind || 'documento'} style={styles.imagePreview} />
                            <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 700, textAlign: 'center' }}>
                              {DOC_LABEL[String(doc.kind || 'other')] || doc.kind}
                            </p>
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #F0F0F2' }}>
                    <label style={styles.formLabel}>Mensagem para o cliente</label>
                    <textarea
                      style={{ ...styles.formInput, minHeight: 88, resize: 'vertical' }}
                      value={adminMessage}
                      onChange={(event) => setAdminMessage(event.target.value)}
                      placeholder="Motivo da recusa ou o que precisa de ser corrigido."
                    />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                      <button
                        type="button"
                        style={styles.submitFormBtn}
                        disabled={saving || !canDecide}
                        onClick={() => void review('approve')}
                      >
                        <CheckCircle2 size={15} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                        {detail.kind === 'store' ? 'Aprovar loja' : 'Aceitar fornecedor'}
                      </button>
                      <button
                        type="button"
                        style={{ ...styles.refreshButton }}
                        disabled={saving || !canDecide}
                        onClick={() => void review('needs_changes')}
                      >
                        Pedir correção
                      </button>
                      <button
                        type="button"
                        style={{ ...styles.submitFormBtn, background: '#C62828', boxShadow: 'none' }}
                        disabled={saving || !canDecide}
                        onClick={() => void review('reject')}
                      >
                        <XCircle size={15} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                        Recusar
                      </button>
                    </div>
                    {!canDecide ? (
                      <p style={{ margin: '10px 0 0', color: '#64748b', fontSize: 12 }}>
                        Este pedido já foi decidido. O cliente vê o estado no app.
                      </p>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
