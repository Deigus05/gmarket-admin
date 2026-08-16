import React, { useCallback, useEffect, useState } from 'react';
import { Ban, KeyRound, RefreshCw, ShieldOff, User, Users } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type AdminCustomerListItem = {
  id: string;
  nome: string;
  apelido: string;
  display_name: string;
  genero: string;
  telefone: string;
  is_blocked: boolean;
  blocked_reason: string | null;
  endereco: { label: string; details: string } | null;
  total_spent: number;
  orders_count: number;
  ads_count: number;
  cart_items_count: number;
  created_at: string;
};

type CustomerDetail = {
  id: string;
  nome: string;
  apelido: string;
  display_name: string;
  genero: string;
  telefone: string;
  is_blocked: boolean;
  blocked_at: string | null;
  blocked_reason: string | null;
  endereco: {
    label: string;
    details: string;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  total_spent: number;
  orders_count: number;
  orders: {
    id: string;
    order_number: string;
    status: string;
    store_name: string;
    total: number;
    created_at: string;
    items: { title: string; quantity: number; line_total: number; variant_label: string | null }[];
  }[];
  cart: {
    items: {
      id: string;
      title: string;
      variant_label: string | null;
      image_url: string | null;
      unit_price: number;
      quantity: number;
      line_total: number;
    }[];
    items_count: number;
    total: number;
  };
  gcoin_balance?: number;
  properties: {
    id: string;
    title: string;
    price: number;
    status: string | null;
    purpose: string | null;
    category: string | null;
    location: string | null;
    owner_name: string | null;
  }[];
  created_at: string;
};

type Styles = Record<string, React.CSSProperties>;

function formatCfa(value: number) {
  return `${Number(value || 0).toLocaleString('pt-PT')} CFA`;
}

function formatGCoin(value: number) {
  return `${Number(value || 0).toLocaleString('pt-PT')} GCoin`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('pt-PT');
  } catch {
    return value;
  }
}

export default function UsersPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Styles;
}) {
  const [customers, setCustomers] = useState<AdminCustomerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [editNome, setEditNome] = useState('');
  const [editApelido, setEditApelido] = useState('');
  const [editGenero, setEditGenero] = useState<'masculino' | 'feminino'>('masculino');
  const [editTelefone, setEditTelefone] = useState('');
  const [editEnderecoLabel, setEditEnderecoLabel] = useState('Casa');
  const [editEnderecoDetails, setEditEnderecoDetails] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [blockReason, setBlockReason] = useState('');

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/customers`);
      const result = await response.json();
      if (result.success) setCustomers(result.data || []);
    } catch (error) {
      console.error('Erro ao listar utilizadores:', error);
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  const fetchDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/customers/${id}`);
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Não foi possível carregar o utilizador.');
        }
        const data = result.data as CustomerDetail;
        setDetail(data);
        setEditNome(data.nome || '');
        setEditApelido(data.apelido || '');
        setEditGenero(data.genero === 'feminino' ? 'feminino' : 'masculino');
        setEditTelefone(data.telefone || '');
        setEditEnderecoLabel(data.endereco?.label || 'Casa');
        setEditEnderecoDetails(data.endereco?.details || '');
        setNewPassword('');
        setBlockReason(data.blocked_reason || '');
      } catch (error) {
        console.error(error);
        alert(error instanceof Error ? error.message : 'Erro ao carregar detalhe.');
      } finally {
        setDetailLoading(false);
      }
    },
    [apiBaseUrl],
  );

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    if (selectedId) fetchDetail(selectedId);
    else setDetail(null);
  }, [selectedId, fetchDetail]);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.display_name.toLowerCase().includes(q) ||
      c.telefone.toLowerCase().includes(q) ||
      c.nome.toLowerCase().includes(q) ||
      c.apelido.toLowerCase().includes(q)
    );
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/customers/${selectedId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: editNome.trim(),
          apelido: editApelido.trim(),
          genero: editGenero,
          telefone: editTelefone.trim(),
          endereco_label: editEnderecoLabel.trim() || 'Casa',
          endereco_detalhes: editEnderecoDetails.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao guardar.');
      }
      alert('Dados atualizados.');
      await fetchCustomers();
      await fetchDetail(selectedId);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao guardar.');
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async () => {
    if (!selectedId) return;
    if (newPassword.trim().length < 6) {
      alert('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/customers/${selectedId}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senha: newPassword.trim() }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao alterar senha.');
      }
      alert(result.message || 'Senha atualizada.');
      setNewPassword('');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao alterar senha.');
    } finally {
      setSaving(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!selectedId || !detail) return;
    const blocking = !detail.is_blocked;
    if (blocking && !window.confirm('Bloquear este utilizador? As sessões ativas serão encerradas.')) {
      return;
    }
    setSaving(true);
    try {
      const path = blocking ? 'block' : 'unblock';
      const response = await fetch(`${apiBaseUrl}/api/admin/customers/${selectedId}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(blocking ? { reason: blockReason.trim() || null } : {}),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Operação falhou.');
      }
      alert(result.message);
      await fetchCustomers();
      await fetchDetail(selectedId);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro na operação.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Utilizadores</h1>
          <p style={styles.headerSubtitle}>
            Contas do app: perfil, bloqueio, senha, histórico de compras e carrinho
          </p>
        </div>
        <button style={styles.refreshButton} onClick={fetchCustomers} disabled={loading} type="button">
          <RefreshCw size={16} /> {loading ? 'A carregar...' : 'Atualizar'}
        </button>
      </header>

      <div className={`gm-split${selectedId ? ' gm-split-open' : ''}`} style={{ display: 'grid', gridTemplateColumns: selectedId ? '1fr 1.1fr' : '1fr', gap: 20 }}>
        <div className="gm-split-list" style={styles.chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 12 }}>
            <h4 style={{ ...styles.chartTitle, margin: 0 }}>
              <Users size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Clientes ({filtered.length})
            </h4>
            <input
              type="search"
              placeholder="Pesquisar nome ou telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ ...styles.formInput, maxWidth: 260, margin: 0 }}
            />
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={styles.adminTable}>
              <thead>
                <tr style={styles.tableThRow}>
                  <th style={styles.tableTh}>Nome</th>
                  <th style={styles.tableTh}>Telefone</th>
                  <th style={styles.tableTh}>Estado</th>
                  <th style={styles.tableTh}>Gasto</th>
                  <th style={styles.tableTh}>Pedidos</th>
                  <th style={styles.tableTh}>Carrinho</th>
                  <th style={styles.tableTh}>Anúncios</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    style={{
                      ...styles.tableTdRow,
                      cursor: 'pointer',
                      backgroundColor: selectedId === c.id ? '#E3F2FD' : undefined,
                    }}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <td style={{ ...styles.tableTd, fontWeight: 700 }}>{c.display_name}</td>
                    <td style={styles.tableTd}>{c.telefone}</td>
                    <td style={styles.tableTd}>
                      <span
                        style={{
                          ...styles.typeBadge,
                          backgroundColor: c.is_blocked ? '#FFEBEE' : '#E8F5E9',
                          color: c.is_blocked ? '#C62828' : '#2E7D32',
                        }}
                      >
                        {c.is_blocked ? 'Bloqueado' : 'Ativo'}
                      </span>
                    </td>
                    <td style={{ ...styles.tableTd, fontWeight: 700 }}>{formatCfa(c.total_spent)}</td>
                    <td style={styles.tableTd}>{c.orders_count}</td>
                    <td style={styles.tableTd}>{c.cart_items_count}</td>
                    <td style={styles.tableTd}>{c.ads_count}</td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td colSpan={7} style={{ ...styles.tableTd, textAlign: 'center', color: '#8E8E93' }}>
                      Nenhum utilizador encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedId && (
          <div className="gm-split-detail" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <button type="button" className="gm-mobile-back gm-split-back" onClick={() => setSelectedId(null)}>
              ‹ Utilizadores
            </button>
            <div style={styles.chartBox}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h4 style={{ ...styles.chartTitle, marginBottom: 4 }}>
                    <User size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                    {detail?.display_name || 'Detalhe'}
                  </h4>
                  <p style={{ margin: 0, color: '#8E8E93', fontSize: 13 }}>
                    {detailLoading
                      ? 'A carregar...'
                      : `Criado em ${formatDate(detail?.created_at)} · GCoin ${formatGCoin(detail?.gcoin_balance || 0)}`}
                  </p>
                </div>
                <button type="button" style={styles.editStoreBtn} onClick={() => setSelectedId(null)}>
                  Fechar
                </button>
              </div>

              {detail && (
                <>
                  <form onSubmit={handleSaveProfile} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
                    <div>
                      <label style={styles.formLabel}>Nome</label>
                      <input style={styles.formInput} value={editNome} onChange={(e) => setEditNome(e.target.value)} required />
                    </div>
                    <div>
                      <label style={styles.formLabel}>Apelido</label>
                      <input style={styles.formInput} value={editApelido} onChange={(e) => setEditApelido(e.target.value)} required />
                    </div>
                    <div>
                      <label style={styles.formLabel}>Género</label>
                      <select
                        style={styles.formInput}
                        value={editGenero}
                        onChange={(e) => setEditGenero(e.target.value as 'masculino' | 'feminino')}
                      >
                        <option value="masculino">Masculino</option>
                        <option value="feminino">Feminino</option>
                      </select>
                    </div>
                    <div>
                      <label style={styles.formLabel}>Telefone</label>
                      <input style={styles.formInput} value={editTelefone} onChange={(e) => setEditTelefone(e.target.value)} required />
                    </div>
                    <div>
                      <label style={styles.formLabel}>Etiqueta endereço</label>
                      <input style={styles.formInput} value={editEnderecoLabel} onChange={(e) => setEditEnderecoLabel(e.target.value)} />
                    </div>
                    <div>
                      <label style={styles.formLabel}>Endereço</label>
                      <input style={styles.formInput} value={editEnderecoDetails} onChange={(e) => setEditEnderecoDetails(e.target.value)} />
                    </div>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="submit" style={styles.submitFormBtn} disabled={saving}>
                        Guardar dados
                      </button>
                    </div>
                  </form>

                  <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #F0F0F2' }}>
                    <label style={styles.formLabel}>
                      <KeyRound size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                      Nova senha
                    </label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="password"
                        style={{ ...styles.formInput, flex: 1, margin: 0 }}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mín. 6 caracteres"
                      />
                      <button type="button" style={styles.editStoreBtn} onClick={handlePassword} disabled={saving}>
                        Alterar senha
                      </button>
                    </div>
                  </div>

                  <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #F0F0F2' }}>
                    <label style={styles.formLabel}>Motivo do bloqueio (opcional)</label>
                    <input
                      style={styles.formInput}
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      disabled={detail.is_blocked}
                    />
                    <button
                      type="button"
                      onClick={handleBlockToggle}
                      disabled={saving}
                      style={{
                        ...styles.submitFormBtn,
                        backgroundColor: detail.is_blocked ? '#2E7D32' : '#C62828',
                        marginTop: 8,
                      }}
                    >
                      {detail.is_blocked ? (
                        <>
                          <ShieldOff size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                          Desbloquear
                        </>
                      ) : (
                        <>
                          <Ban size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                          Bloquear conta
                        </>
                      )}
                    </button>
                    {detail.is_blocked && detail.blocked_at && (
                      <p style={{ fontSize: 12, color: '#C62828', marginTop: 8 }}>
                        Bloqueado em {formatDate(detail.blocked_at)}
                        {detail.blocked_reason ? ` — ${detail.blocked_reason}` : ''}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            {detail && (
              <>
                <div style={styles.chartBox}>
                  <h4 style={styles.chartTitle}>
                    Histórico de compras — {formatCfa(detail.total_spent)} ({detail.orders_count} pedidos)
                  </h4>
                  {detail.orders.length === 0 ? (
                    <p style={{ color: '#8E8E93', margin: 0 }}>Sem pedidos.</p>
                  ) : (
                    <table style={styles.adminTable}>
                      <thead>
                        <tr style={styles.tableThRow}>
                          <th style={styles.tableTh}>Pedido</th>
                          <th style={styles.tableTh}>Estado</th>
                          <th style={styles.tableTh}>Loja</th>
                          <th style={styles.tableTh}>Total</th>
                          <th style={styles.tableTh}>Data</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.orders.map((o) => (
                          <tr key={o.id} style={styles.tableTdRow}>
                            <td style={{ ...styles.tableTd, fontWeight: 700 }}>{o.order_number}</td>
                            <td style={styles.tableTd}>{o.status}</td>
                            <td style={styles.tableTd}>{o.store_name}</td>
                            <td style={styles.tableTd}>{formatCfa(o.total)}</td>
                            <td style={styles.tableTd}>{formatDate(o.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div style={styles.chartBox}>
                  <h4 style={styles.chartTitle}>
                    Carrinho atual — {detail.cart.items_count} itens · {formatCfa(detail.cart.total)}
                  </h4>
                  {detail.cart.items.length === 0 ? (
                    <p style={{ color: '#8E8E93', margin: 0 }}>Carrinho vazio (ou ainda não sincronizado).</p>
                  ) : (
                    <table style={styles.adminTable}>
                      <thead>
                        <tr style={styles.tableThRow}>
                          <th style={styles.tableTh}>Produto</th>
                          <th style={styles.tableTh}>Qtd</th>
                          <th style={styles.tableTh}>Preço</th>
                          <th style={styles.tableTh}>Linha</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.cart.items.map((item) => (
                          <tr key={item.id} style={styles.tableTdRow}>
                            <td style={styles.tableTd}>
                              <div style={{ fontWeight: 700 }}>{item.title}</div>
                              {item.variant_label && (
                                <div style={{ fontSize: 12, color: '#8E8E93' }}>{item.variant_label}</div>
                              )}
                            </td>
                            <td style={styles.tableTd}>{item.quantity}</td>
                            <td style={styles.tableTd}>{formatCfa(item.unit_price)}</td>
                            <td style={{ ...styles.tableTd, fontWeight: 700 }}>{formatCfa(item.line_total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div style={styles.chartBox}>
                  <h4 style={styles.chartTitle}>Anúncios de imóveis ({detail.properties.length})</h4>
                  {detail.properties.length === 0 ? (
                    <p style={{ color: '#8E8E93', margin: 0 }}>Sem anúncios.</p>
                  ) : (
                    <table style={styles.adminTable}>
                      <thead>
                        <tr style={styles.tableThRow}>
                          <th style={styles.tableTh}>Título</th>
                          <th style={styles.tableTh}>Local</th>
                          <th style={styles.tableTh}>Estado</th>
                          <th style={styles.tableTh}>Preço</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.properties.map((p) => (
                          <tr key={p.id} style={styles.tableTdRow}>
                            <td style={{ ...styles.tableTd, fontWeight: 700 }}>{p.title}</td>
                            <td style={styles.tableTd}>{p.location || '—'}</td>
                            <td style={styles.tableTd}>{p.status || '—'}</td>
                            <td style={styles.tableTd}>{formatCfa(p.price)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
