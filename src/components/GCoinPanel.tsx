import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Coins,
  Filter,
  Gift,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Settings2,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type Styles = Record<string, React.CSSProperties>;

type WalletRow = {
  customer_id: string;
  display_name: string;
  telefone: string;
  is_blocked: boolean;
  balance: number;
  wallet_updated_at: string | null;
};

type Transaction = {
  id: string;
  customer_id: string;
  type: string;
  amount: number;
  balance_after: number;
  reason: string | null;
  reference_id: string | null;
  created_by: string;
  created_at: string;
  display_name?: string;
  telefone?: string;
};

type WalletDetail = {
  customer: {
    id: string;
    display_name: string;
    telefone: string;
    is_blocked: boolean;
    created_at: string;
  };
  balance: number;
  wallet_updated_at: string;
  transactions: Transaction[];
};

type TypeBucket = {
  type: string;
  count: number;
  total_in: number;
  total_out: number;
};

type ReasonBucket = {
  reason: string;
  count: number;
  total: number;
};

type Stats = {
  wallets_count: number;
  wallets_with_balance: number;
  total_balance: number;
  total_purchased: number;
  total_refunded: number;
  total_credited: number;
  total_debited: number;
  recent_credited: number;
  recent_debited: number;
  by_type: TypeBucket[];
  top_reasons: ReasonBucket[];
};

type CreditType = 'deposit' | 'cashback' | 'promo' | 'admin_credit';
type TxFilter = '' | 'purchase' | 'deposit' | 'cashback' | 'promo' | 'refund' | 'admin_credit' | 'admin_debit' | 'adjustment';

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

function typeLabel(type: string) {
  const map: Record<string, string> = {
    deposit: 'Depósito',
    cashback: 'Cashback',
    promo: 'Promoção',
    purchase: 'Compra',
    refund: 'Reembolso',
    adjustment: 'Ajuste',
    admin_credit: 'Crédito admin',
    admin_debit: 'Débito admin',
  };
  return map[type] || type;
}

function typeTone(type: string): { bg: string; color: string } {
  const map: Record<string, { bg: string; color: string }> = {
    purchase: { bg: '#FFEBEE', color: '#C62828' },
    refund: { bg: '#E8F5E9', color: '#2E7D32' },
    deposit: { bg: '#E3F2FD', color: '#1565C0' },
    cashback: { bg: '#FFF3E0', color: '#EF6C00' },
    promo: { bg: '#F3E5F5', color: '#7B1FA2' },
    admin_credit: { bg: '#E0F2F1', color: '#00695C' },
    admin_debit: { bg: '#FCE4EC', color: '#AD1457' },
    adjustment: { bg: '#ECEFF1', color: '#455A64' },
  };
  return map[type] || { bg: '#F5F5F5', color: '#616161' };
}

export default function GCoinPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Styles;
}) {
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [txFilter, setTxFilter] = useState<TxFilter>('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WalletDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [creditType, setCreditType] = useState<CreditType>('deposit');
  const [setBalanceValue, setSetBalanceValue] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const txQs = new URLSearchParams({ limit: '80' });
      if (txFilter) txQs.set('type', txFilter);

      const [walletsRes, statsRes, txRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/admin/gcoin/wallets${q}`),
        fetch(`${apiBaseUrl}/api/admin/gcoin/stats`),
        fetch(`${apiBaseUrl}/api/admin/gcoin/transactions?${txQs.toString()}`),
      ]);

      const walletsJson = await walletsRes.json();
      const statsJson = await statsRes.json();
      const txJson = await txRes.json();

      if (!walletsRes.ok || !walletsJson.success) {
        throw new Error(walletsJson.message || 'Falha ao listar carteiras.');
      }
      setWallets(walletsJson.data || []);

      if (statsRes.ok && statsJson.success) setStats(statsJson.data);
      if (txRes.ok && txJson.success) setRecentTx(txJson.data || []);
    } catch (error) {
      console.error(error);
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao carregar GCoin.');
      setWallets([]);
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, search, txFilter]);

  const fetchDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/gcoin/wallets/${id}`);
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Não foi possível carregar a carteira.');
        }
        setDetail(result.data as WalletDetail);
        setSetBalanceValue(String(result.data.balance ?? 0));
        setAmount('');
        setReason('');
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
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (selectedId) fetchDetail(selectedId);
    else setDetail(null);
  }, [selectedId, fetchDetail]);

  const runMutation = async (path: string, body: Record<string, unknown>) => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const response = await fetch(
        `${apiBaseUrl}/api/admin/gcoin/wallets/${selectedId}/${path}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Operação falhou.');
      }
      alert(result.message || 'Operação concluída.');
      await fetchAll();
      await fetchDetail(selectedId);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro na operação.');
    } finally {
      setSaving(false);
    }
  };

  const handleCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runMutation('credit', {
      amount: Number(amount),
      type: creditType,
      reason: reason.trim() || undefined,
    });
  };

  const handleDebit = async () => {
    if (!amount || Number(amount) <= 0) {
      alert('Introduza um valor válido para debitar.');
      return;
    }
    if (!window.confirm(`Debitar ${formatGCoin(Number(amount))} desta carteira?`)) return;
    await runMutation('debit', {
      amount: Number(amount),
      type: 'admin_debit',
      reason: reason.trim() || undefined,
    });
  };

  const handleSetBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Definir saldo para ${formatGCoin(Number(setBalanceValue))}?`)) return;
    await runMutation('set', {
      balance: Number(setBalanceValue),
      reason: reason.trim() || undefined,
    });
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>GCoin / GPay</h1>
          <p style={styles.headerSubtitle}>
            Visão de saldos, GCoin gasto em compras e origem dos movimentos
          </p>
        </div>
        <button style={styles.refreshButton} onClick={fetchAll} disabled={loading} type="button">
          <RefreshCw size={16} /> {loading ? 'A carregar...' : 'Atualizar'}
        </button>
      </header>

      {errorMsg && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 14px',
            borderRadius: 12,
            backgroundColor: '#FFF3E0',
            color: '#E65100',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Resumo GPay */}
      <h4 style={{ ...styles.chartTitle, marginBottom: 12 }}>
        <Wallet size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
        Resumo GPay
      </h4>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
          marginBottom: 20,
        }}
      >
        <StatCard
          styles={styles}
          icon={<ShoppingBag size={18} />}
          label="Usado em compras"
          value={stats ? formatGCoin(stats.total_purchased ?? 0) : '—'}
          hint="Total de GCoin debitado em compras (GPay)"
          accent="#C62828"
        />
        <StatCard
          styles={styles}
          icon={<Coins size={18} />}
          label="Nas contas dos utilizadores"
          value={stats ? formatGCoin(stats.total_balance) : '—'}
          hint="Soma dos saldos atuais em todas as carteiras"
          accent="#0D47A1"
        />
        <StatCard
          styles={styles}
          icon={<ArrowUpCircle size={18} />}
          label="Total creditado"
          value={stats ? formatGCoin(stats.total_credited ?? stats.recent_credited) : '—'}
          hint="Depósitos, cashback, promoções e créditos"
          accent="#2E7D32"
        />
        <StatCard
          styles={styles}
          icon={<ArrowDownCircle size={18} />}
          label="Total debitado"
          value={stats ? formatGCoin(stats.total_debited ?? stats.recent_debited) : '—'}
          hint="Compras, débitos admin e outras saídas"
          accent="#EF6C00"
        />
        <StatCard
          styles={styles}
          icon={<Wallet size={18} />}
          label="Carteiras / com saldo"
          value={
            stats
              ? `${stats.wallets_count} / ${stats.wallets_with_balance}`
              : '—'
          }
          hint="Total de carteiras e quantas têm saldo > 0"
          accent="#455A64"
        />
        <StatCard
          styles={styles}
          icon={<Gift size={18} />}
          label="Reembolsos"
          value={stats ? formatGCoin(stats.total_refunded ?? 0) : '—'}
          hint="GCoin devolvido aos utilizadores"
          accent="#7B1FA2"
        />
      </div>

      {/* Origem por tipo + motivos */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 20,
          marginBottom: 20,
        }}
      >
        <div style={styles.chartBox}>
          <h4 style={styles.chartTitle}>Origem por tipo de transação</h4>
          <div style={{ overflowX: 'auto' }}>
            <table style={styles.adminTable}>
              <thead>
                <tr style={styles.tableThRow}>
                  <th style={styles.tableTh}>Tipo / origem</th>
                  <th style={styles.tableTh}>Movimentos</th>
                  <th style={styles.tableTh}>Entradas</th>
                  <th style={styles.tableTh}>Saídas</th>
                </tr>
              </thead>
              <tbody>
                {(stats?.by_type || []).map((row) => {
                  const tone = typeTone(row.type);
                  return (
                    <tr key={row.type} style={styles.tableTdRow}>
                      <td style={styles.tableTd}>
                        <span
                          style={{
                            ...styles.typeBadge,
                            backgroundColor: tone.bg,
                            color: tone.color,
                          }}
                        >
                          {typeLabel(row.type)}
                        </span>
                      </td>
                      <td style={styles.tableTd}>{row.count}</td>
                      <td style={{ ...styles.tableTd, color: '#2E7D32', fontWeight: 700 }}>
                        {row.total_in > 0 ? `+${formatGCoin(row.total_in)}` : '—'}
                      </td>
                      <td style={{ ...styles.tableTd, color: '#C62828', fontWeight: 700 }}>
                        {row.total_out > 0 ? `−${formatGCoin(row.total_out)}` : '—'}
                      </td>
                    </tr>
                  );
                })}
                {!stats?.by_type?.length && (
                  <tr>
                    <td colSpan={4} style={{ ...styles.tableTd, textAlign: 'center', color: '#8E8E93' }}>
                      {loading ? 'A carregar...' : 'Ainda sem transações agregadas.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div style={styles.chartBox}>
          <h4 style={styles.chartTitle}>Motivos mais frequentes</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
            {(stats?.top_reasons || []).map((item) => (
              <div
                key={item.reason}
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #E8E8ED',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <strong style={{ fontSize: 13, lineHeight: 1.35 }}>{item.reason}</strong>
                  <span style={{ fontWeight: 800, color: '#0D47A1', whiteSpace: 'nowrap' }}>
                    {formatGCoin(item.total)}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#8E8E93', marginTop: 4 }}>
                  {item.count} movimento{item.count === 1 ? '' : 's'}
                </div>
              </div>
            ))}
            {!stats?.top_reasons?.length && (
              <p style={{ color: '#8E8E93', fontSize: 13, margin: 0 }}>
                Ainda sem motivos registados.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Ledger + carteiras */}
      <div style={{ display: 'grid', gridTemplateColumns: selectedId ? '1fr 1.05fr' : '1fr', gap: 20 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {!selectedId && (
            <div style={styles.chartBox}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <h4 style={{ ...styles.chartTitle, margin: 0 }}>
                  <Filter size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                  Movimentos (origem e motivo)
                </h4>
                <select
                  value={txFilter}
                  onChange={(e) => setTxFilter(e.target.value as TxFilter)}
                  style={{ ...styles.formInput, maxWidth: 220, margin: 0 }}
                >
                  <option value="">Todos os tipos</option>
                  <option value="purchase">Compra</option>
                  <option value="deposit">Depósito</option>
                  <option value="cashback">Cashback</option>
                  <option value="promo">Promoção</option>
                  <option value="refund">Reembolso</option>
                  <option value="admin_credit">Crédito admin</option>
                  <option value="admin_debit">Débito admin</option>
                  <option value="adjustment">Ajuste</option>
                </select>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.adminTable}>
                  <thead>
                    <tr style={styles.tableThRow}>
                      <th style={styles.tableTh}>Data</th>
                      <th style={styles.tableTh}>Utilizador</th>
                      <th style={styles.tableTh}>Origem</th>
                      <th style={styles.tableTh}>Motivo</th>
                      <th style={styles.tableTh}>Valor</th>
                      <th style={styles.tableTh}>Saldo após</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTx.map((tx) => {
                      const tone = typeTone(tx.type);
                      return (
                        <tr
                          key={tx.id}
                          style={{ ...styles.tableTdRow, cursor: 'pointer' }}
                          onClick={() => setSelectedId(tx.customer_id)}
                          title="Abrir carteira"
                        >
                          <td style={{ ...styles.tableTd, whiteSpace: 'nowrap', fontSize: 12 }}>
                            {formatDate(tx.created_at)}
                          </td>
                          <td style={styles.tableTd}>
                            <div style={{ fontWeight: 700 }}>{tx.display_name || '—'}</div>
                            {tx.telefone ? (
                              <div style={{ fontSize: 11, color: '#8E8E93' }}>{tx.telefone}</div>
                            ) : null}
                          </td>
                          <td style={styles.tableTd}>
                            <span
                              style={{
                                ...styles.typeBadge,
                                backgroundColor: tone.bg,
                                color: tone.color,
                              }}
                            >
                              {typeLabel(tx.type)}
                            </span>
                            <div style={{ fontSize: 11, color: '#8E8E93', marginTop: 4 }}>
                              via {tx.created_by || '—'}
                            </div>
                          </td>
                          <td style={{ ...styles.tableTd, maxWidth: 260 }}>
                            <div style={{ fontSize: 13, color: '#455A64' }}>
                              {tx.reason?.trim() || 'Sem motivo indicado'}
                            </div>
                            {tx.reference_id ? (
                              <div style={{ fontSize: 11, color: '#8E8E93', marginTop: 2 }}>
                                Ref: {tx.reference_id}
                              </div>
                            ) : null}
                          </td>
                          <td
                            style={{
                              ...styles.tableTd,
                              fontWeight: 800,
                              color: tx.amount >= 0 ? '#2E7D32' : '#C62828',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {tx.amount >= 0 ? '+' : ''}
                            {formatGCoin(tx.amount)}
                          </td>
                          <td style={{ ...styles.tableTd, whiteSpace: 'nowrap' }}>
                            {formatGCoin(tx.balance_after)}
                          </td>
                        </tr>
                      );
                    })}
                    {!recentTx.length && (
                      <tr>
                        <td colSpan={6} style={{ ...styles.tableTd, textAlign: 'center', color: '#8E8E93' }}>
                          {loading ? 'A carregar...' : 'Ainda sem movimentos.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={styles.chartBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 12 }}>
              <h4 style={{ ...styles.chartTitle, margin: 0 }}>
                <Wallet size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                Contas dos utilizadores ({wallets.length})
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
                    <th style={styles.tableTh}>Cliente</th>
                    <th style={styles.tableTh}>Telefone</th>
                    <th style={styles.tableTh}>Estado</th>
                    <th style={styles.tableTh}>Saldo na conta</th>
                    <th style={styles.tableTh}>Atualizado</th>
                  </tr>
                </thead>
                <tbody>
                  {wallets.map((w) => (
                    <tr
                      key={w.customer_id}
                      style={{
                        ...styles.tableTdRow,
                        cursor: 'pointer',
                        backgroundColor: selectedId === w.customer_id ? '#E3F2FD' : undefined,
                      }}
                      onClick={() => setSelectedId(w.customer_id)}
                    >
                      <td style={{ ...styles.tableTd, fontWeight: 700 }}>{w.display_name}</td>
                      <td style={styles.tableTd}>{w.telefone}</td>
                      <td style={styles.tableTd}>
                        <span
                          style={{
                            ...styles.typeBadge,
                            backgroundColor: w.is_blocked ? '#FFEBEE' : '#E8F5E9',
                            color: w.is_blocked ? '#C62828' : '#2E7D32',
                          }}
                        >
                          {w.is_blocked ? 'Bloqueado' : 'Ativo'}
                        </span>
                      </td>
                      <td style={{ ...styles.tableTd, fontWeight: 800, color: '#0D47A1' }}>
                        {formatGCoin(w.balance)}
                      </td>
                      <td style={styles.tableTd}>{formatDate(w.wallet_updated_at)}</td>
                    </tr>
                  ))}
                  {!wallets.length && (
                    <tr>
                      <td colSpan={5} style={{ ...styles.tableTd, textAlign: 'center', color: '#8E8E93' }}>
                        {loading ? 'A carregar...' : 'Nenhuma carteira encontrada.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {selectedId && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={styles.chartBox}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h4 style={{ ...styles.chartTitle, marginBottom: 4 }}>
                    <Coins size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                    {detail?.customer.display_name || 'Carteira'}
                  </h4>
                  <p style={{ margin: 0, color: '#8E8E93', fontSize: 13 }}>
                    {detailLoading
                      ? 'A carregar...'
                      : `${detail?.customer.telefone || ''} · Saldo ${formatGCoin(detail?.balance || 0)}`}
                  </p>
                </div>
                <button type="button" style={styles.editStoreBtn} onClick={() => setSelectedId(null)}>
                  Fechar
                </button>
              </div>

              {detail && (
                <>
                  <form
                    onSubmit={handleCredit}
                    style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}
                  >
                    <div>
                      <label style={styles.formLabel}>Valor (GCoin)</label>
                      <input
                        style={styles.formInput}
                        type="number"
                        min={1}
                        step={1}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                        placeholder="Ex: 5000"
                      />
                    </div>
                    <div>
                      <label style={styles.formLabel}>Tipo de crédito</label>
                      <select
                        style={styles.formInput}
                        value={creditType}
                        onChange={(e) => setCreditType(e.target.value as CreditType)}
                      >
                        <option value="deposit">Depósito</option>
                        <option value="cashback">Cashback</option>
                        <option value="promo">Promoção / bónus</option>
                        <option value="admin_credit">Crédito admin</option>
                      </select>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={styles.formLabel}>Motivo (opcional)</label>
                      <input
                        style={styles.formInput}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Ex: Cashback campanha março"
                      />
                    </div>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="submit" style={styles.submitFormBtn} disabled={saving}>
                        <PlusCircle size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                        Creditar
                      </button>
                      <button
                        type="button"
                        style={{ ...styles.editStoreBtn, color: '#C62828', borderColor: '#FFCDD2' }}
                        disabled={saving}
                        onClick={handleDebit}
                      >
                        <MinusCircle size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                        Debitar
                      </button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleSetBalance}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr auto',
                      gap: 12,
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: '1px solid #E8E8ED',
                      alignItems: 'end',
                    }}
                  >
                    <div>
                      <label style={styles.formLabel}>
                        <Settings2 size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                        Definir saldo absoluto
                      </label>
                      <input
                        style={styles.formInput}
                        type="number"
                        min={0}
                        step={1}
                        value={setBalanceValue}
                        onChange={(e) => setSetBalanceValue(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" style={styles.submitFormBtn} disabled={saving}>
                      Aplicar saldo
                    </button>
                  </form>
                </>
              )}
            </div>

            <div style={styles.chartBox}>
              <h4 style={styles.chartTitle}>Histórico da carteira</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
                {(detail?.transactions || []).map((tx) => {
                  const tone = typeTone(tx.type);
                  return (
                    <div
                      key={tx.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 0',
                        borderBottom: '1px solid #F0F0F0',
                      }}
                    >
                      <div>
                        <span
                          style={{
                            ...styles.typeBadge,
                            backgroundColor: tone.bg,
                            color: tone.color,
                            marginBottom: 4,
                          }}
                        >
                          {typeLabel(tx.type)}
                        </span>
                        <div style={{ fontSize: 12, color: '#8E8E93' }}>{formatDate(tx.created_at)}</div>
                        <div style={{ fontSize: 12, color: '#546E7A', marginTop: 2 }}>
                          {tx.reason?.trim() || 'Sem motivo indicado'}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, color: tx.amount >= 0 ? '#2E7D32' : '#C62828' }}>
                          {tx.amount >= 0 ? '+' : ''}
                          {formatGCoin(tx.amount)}
                        </div>
                        <div style={{ fontSize: 11, color: '#8E8E93' }}>
                          Saldo {formatGCoin(tx.balance_after)}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!detail?.transactions?.length && (
                  <p style={{ color: '#8E8E93', fontSize: 13, margin: 0 }}>Sem movimentos nesta carteira.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  styles,
  icon,
  label,
  value,
  hint,
  accent,
}: {
  styles: Styles;
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  accent?: string;
}) {
  return (
    <div style={{ ...styles.chartBox, padding: 16, margin: 0, border: '1px solid #E8E8ED' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          color: accent || '#0D47A1',
          marginBottom: 8,
        }}
      >
        {icon}
        <span style={{ fontSize: 12, fontWeight: 700, color: '#8E8E93', textTransform: 'uppercase' }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: '#1C1C1E' }}>{value}</div>
      {hint ? (
        <div style={{ fontSize: 11, color: '#8E8E93', marginTop: 6, lineHeight: 1.35 }}>{hint}</div>
      ) : null}
    </div>
  );
}
