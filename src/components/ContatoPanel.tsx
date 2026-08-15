import React, { useEffect, useState } from 'react';
import { MessageCircle, PlusCircle, Trash2, Pencil } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type ContactKind = 'support' | 'transfer';

type PlatformContact = {
  id: string;
  kind: ContactKind;
  label: string;
  phone: string;
  notes: string;
  sort_order: number;
  active: boolean;
  created_at?: string;
  updated_at?: string;
};

const KIND_LABEL: Record<ContactKind, string> = {
  support: 'Suporte / Entrar em contacto',
  transfer: 'Transferência de dinheiro',
};

const emptyForm = {
  kind: 'support' as ContactKind,
  label: '',
  phone: '',
  notes: '',
  sort_order: '0',
  active: true,
};

export default function ContatoPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
}) {
  const [items, setItems] = useState<PlatformContact[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchContacts = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/contacts`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Não foi possível carregar contactos.');
        setItems([]);
        return;
      }
      setItems(result.data || []);
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchContacts();
  }, [apiBaseUrl]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const startEdit = (item: PlatformContact) => {
    setEditingId(item.id);
    setForm({
      kind: item.kind,
      label: item.label || '',
      phone: item.phone || '',
      notes: item.notes || '',
      sort_order: String(item.sort_order ?? 0),
      active: item.active,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const payload = {
        kind: form.kind,
        label: form.label.trim(),
        phone: form.phone.trim(),
        notes: form.notes.trim(),
        sort_order: Number(form.sort_order) || 0,
        active: form.active,
      };

      const url = editingId
        ? `${apiBaseUrl}/api/admin/contacts/${editingId}`
        : `${apiBaseUrl}/api/admin/contacts`;
      const response = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao guardar contacto.');
        return;
      }
      resetForm();
      await fetchContacts();
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remover este contacto?')) return;
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/contacts/${id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao remover contacto.');
        return;
      }
      if (editingId === id) resetForm();
      await fetchContacts();
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    }
  };

  const supportCount = items.filter((i) => i.kind === 'support').length;
  const transferCount = items.filter((i) => i.kind === 'transfer').length;

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Contactos do App</h1>
          <p style={styles.headerSubtitle}>
            Números usados no app para suporte (entrar em contacto) e para transferência de dinheiro
            (Mobile Money / WhatsApp)
          </p>
        </div>
      </header>

      <div style={styles.chartBox}>
        <h4 style={styles.chartTitle}>
          <MessageCircle size={18} style={{ verticalAlign: 'middle', marginRight: 8 }} />
          {editingId ? 'Editar contacto' : 'Adicionar contacto'}
        </h4>

        <p style={{ fontSize: 13, color: '#8E8E93', marginBottom: 16, marginTop: 0 }}>
          <strong>Suporte</strong> → Ajuda, Perfil e Parceria (WhatsApp oficial).{' '}
          <strong>Transferência</strong> → fallback quando o evento não tem nº próprio (ex. bilhetes) e
          depósitos.
        </p>

        <form onSubmit={handleSubmit}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
              gap: 14,
              marginBottom: 12,
            }}
          >
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Tipo</label>
              <select
                style={styles.formInput}
                value={form.kind}
                onChange={(e) =>
                  setForm((p) => ({ ...p, kind: e.target.value as ContactKind }))
                }
              >
                <option value="support">Suporte / Entrar em contacto</option>
                <option value="transfer">Transferência de dinheiro</option>
              </select>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Nome / etiqueta</label>
              <input
                style={styles.formInput}
                value={form.label}
                onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                placeholder={form.kind === 'support' ? 'Suporte GMarket' : 'Orange Money'}
                required
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Telefone (com 245)</label>
              <input
                style={styles.formInput}
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="245955123456"
                required
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Ordem</label>
              <input
                style={styles.formInput}
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
              />
            </div>
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Notas (opcional)</label>
            <input
              style={styles.formInput}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Ex.: WhatsApp oficial, MTN, etc."
            />
          </div>

          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16 }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              />
              Ativo no app
            </label>
          </div>

          {errorMsg ? (
            <p style={{ color: '#C62828', fontSize: 13, marginBottom: 12 }}>{errorMsg}</p>
          ) : null}

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" style={styles.submitFormBtn} disabled={saving}>
              <PlusCircle size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
              {saving ? 'A guardar...' : editingId ? 'Guardar alterações' : 'Adicionar contacto'}
            </button>
            {editingId ? (
              <button type="button" style={styles.editStoreBtn} onClick={resetForm}>
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      </div>

      <div style={styles.chartBox}>
        <h4 style={styles.chartTitle}>
          Contactos ({items.length}) — suporte {supportCount} · transferência {transferCount}
          {loading ? ' · a carregar…' : ''}
        </h4>
        <table style={styles.adminTable}>
          <thead>
            <tr>
              <th style={styles.tableTh}>Tipo</th>
              <th style={styles.tableTh}>Nome</th>
              <th style={styles.tableTh}>Telefone</th>
              <th style={styles.tableTh}>Notas</th>
              <th style={styles.tableTh}>Estado</th>
              <th style={styles.tableTh}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td style={styles.tableTd}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                      backgroundColor: item.kind === 'support' ? '#E3F2FD' : '#E8F5E9',
                      color: item.kind === 'support' ? '#0D47A1' : '#2E7D32',
                    }}
                  >
                    {item.kind === 'support' ? 'Suporte' : 'Transferência'}
                  </span>
                </td>
                <td style={styles.tableTd}>
                  <div style={{ fontWeight: 700 }}>{item.label || '—'}</div>
                  <div style={{ fontSize: 11, color: '#8E8E93' }}>ordem {item.sort_order}</div>
                </td>
                <td style={styles.tableTd}>{item.phone}</td>
                <td style={styles.tableTd}>{item.notes || '—'}</td>
                <td style={styles.tableTd}>{item.active ? 'Ativo' : 'Inativo'}</td>
                <td style={styles.tableTd}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      style={{
                        ...styles.editStoreBtn,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Pencil size={14} /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      style={{
                        ...styles.editStoreBtn,
                        backgroundColor: '#FFEBEE',
                        color: '#C62828',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Trash2 size={14} /> Remover
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && !loading ? (
              <tr>
                <td colSpan={6} style={{ ...styles.tableTd, color: '#8E8E93' }}>
                  Ainda não há contactos. Adicione o suporte ou um número de transferência acima.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <p style={{ fontSize: 12, color: '#8E8E93', marginTop: 12 }}>
          O primeiro contacto ativo de cada tipo (menor ordem) é o usado por defeito no app. Nos
          eventos, o «Nº pagamento» do próprio evento tem prioridade sobre a transferência global.
          Tipos: {KIND_LABEL.support} · {KIND_LABEL.transfer}.
        </p>
      </div>
    </div>
  );
}
