import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  PauseCircle,
  Percent,
  PlusCircle,
  RefreshCw,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type Styles = Record<string, React.CSSProperties>;

type Store = { id: string; name: string };
type Product = {
  id: string;
  titulo: string;
  store_id?: string | null;
  category_id?: string | null;
};
type Category = { id: string; name: string };

type PromoCode = {
  id: string;
  code: string;
  name: string | null;
  description: string | null;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_subtotal: number;
  max_uses: number | null;
  max_uses_per_customer: number | null;
  used_count: number;
  remaining_uses: number | null;
  active: boolean;
  status: 'active' | 'inactive' | 'scheduled' | 'expired' | 'exhausted';
  starts_at: string | null;
  ends_at: string | null;
  audience_type: 'all' | 'store_followers';
  audience_store_id: string | null;
  applies_to: 'all' | 'categories' | 'products' | 'store';
  applies_store_id: string | null;
  category_ids: string[];
  product_ids: string[];
  first_order_only: boolean;
};

type FormState = {
  code: string;
  name: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: string;
  min_subtotal: string;
  max_uses: string;
  max_uses_per_customer: string;
  active: boolean;
  starts_at: string;
  ends_at: string;
  audience_type: 'all' | 'store_followers';
  audience_store_id: string;
  applies_to: 'all' | 'categories' | 'products' | 'store';
  applies_store_id: string;
  category_ids: string[];
  product_ids: string[];
  first_order_only: boolean;
};

const emptyForm = (): FormState => ({
  code: '',
  name: '',
  description: '',
  discount_type: 'percent',
  discount_value: '10',
  min_subtotal: '0',
  max_uses: '',
  max_uses_per_customer: '1',
  active: true,
  starts_at: '',
  ends_at: '',
  audience_type: 'all',
  audience_store_id: '',
  applies_to: 'all',
  applies_store_id: '',
  category_ids: [],
  product_ids: [],
  first_order_only: false,
});

function toLocalInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusMeta(status: PromoCode['status']) {
  switch (status) {
    case 'active':
      return { label: 'Ativo', bg: '#E8F5E9', color: '#1B5E20' };
    case 'scheduled':
      return { label: 'Agendado', bg: '#E3F2FD', color: '#0D47A1' };
    case 'expired':
      return { label: 'Expirado', bg: '#FFEBEE', color: '#B71C1C' };
    case 'exhausted':
      return { label: 'Esgotado', bg: '#FFF3E0', color: '#E65100' };
    default:
      return { label: 'Inativo', bg: '#ECEFF1', color: '#455A64' };
  }
}

function Section({
  title,
  subtitle,
  children,
  styles,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  styles: Styles;
}) {
  return (
    <div
      style={{
        border: '1px solid #E5E7EB',
        borderRadius: 16,
        padding: 16,
        marginBottom: 14,
        background: '#fff',
      }}
    >
      <div style={{ marginBottom: 12 }}>
        <div style={{ ...styles.formSectionTitle, marginBottom: 4 }}>{title}</div>
        {subtitle ? (
          <p style={{ margin: 0, fontSize: 12, color: '#6B7280', lineHeight: 1.4 }}>{subtitle}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export default function PromoCodesPanel({
  apiBaseUrl,
  styles,
  stores,
  products,
}: {
  apiBaseUrl: string;
  styles: Styles;
  stores: Store[];
  products: Product[];
}) {
  const [items, setItems] = useState<PromoCode[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [showForm, setShowForm] = useState(false);

  const fetchCodes = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/promo-codes`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (!opts?.silent) setErrorMsg(result.message || 'Não foi possível carregar códigos.');
        return;
      }
      setItems(result.data || []);
      if (!opts?.silent) setErrorMsg('');
    } catch {
      if (!opts?.silent) setErrorMsg('Sem ligação ao backend.');
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [apiBaseUrl]);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/categories`);
      const result = await response.json();
      if (response.ok && result.success) {
        setCategories(
          (result.data || []).map((c: { id: string; name?: string; titulo?: string }) => ({
            id: c.id,
            name: c.name || c.titulo || 'Categoria',
          })),
        );
      }
    } catch {
      /* ignore */
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    void fetchCodes();
    void fetchCategories();
  }, [fetchCodes, fetchCategories]);

  // Contagem ao vivo de utilizações
  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchCodes({ silent: true });
    }, 8000);
    return () => window.clearInterval(timer);
  }, [fetchCodes]);

  const filteredProducts = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    let list = products;
    if (form.applies_to === 'store' && form.applies_store_id) {
      list = list.filter((p) => p.store_id === form.applies_store_id);
    }
    if (!q) return list.slice(0, 80);
    return list
      .filter((p) => p.titulo.toLowerCase().includes(q))
      .slice(0, 80);
  }, [products, productFilter, form.applies_to, form.applies_store_id]);

  const stats = useMemo(() => {
    const active = items.filter((i) => i.status === 'active').length;
    const used = items.reduce((sum, i) => sum + (i.used_count || 0), 0);
    return { total: items.length, active, used };
  }, [items]);

  const fillFromItem = (item: PromoCode) => {
    setEditingId(item.id);
    setShowForm(true);
    setForm({
      code: item.code,
      name: item.name || '',
      description: item.description || '',
      discount_type: item.discount_type,
      discount_value: String(item.discount_value ?? ''),
      min_subtotal: String(item.min_subtotal ?? 0),
      max_uses: item.max_uses == null ? '' : String(item.max_uses),
      max_uses_per_customer:
        item.max_uses_per_customer == null ? '' : String(item.max_uses_per_customer),
      active: item.active,
      starts_at: toLocalInput(item.starts_at),
      ends_at: toLocalInput(item.ends_at),
      audience_type: item.audience_type || 'all',
      audience_store_id: item.audience_store_id || '',
      applies_to: item.applies_to || 'all',
      applies_store_id: item.applies_store_id || '',
      category_ids: item.category_ids || [],
      product_ids: item.product_ids || [],
      first_order_only: Boolean(item.first_order_only),
    });
    setSuccessMsg('');
    setErrorMsg('');
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setProductFilter('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const payload = {
        code: form.code,
        name: form.name,
        description: form.description,
        discount_type: form.discount_type,
        discount_value: Number(form.discount_value),
        min_subtotal: Number(form.min_subtotal || 0),
        max_uses: form.max_uses === '' ? null : Number(form.max_uses),
        max_uses_per_customer:
          form.max_uses_per_customer === '' ? null : Number(form.max_uses_per_customer),
        active: form.active,
        starts_at: form.starts_at || null,
        ends_at: form.ends_at || null,
        audience_type: form.audience_type,
        audience_store_id: form.audience_store_id || null,
        applies_to: form.applies_to,
        applies_store_id: form.applies_store_id || null,
        category_ids: form.category_ids,
        product_ids: form.product_ids,
        first_order_only: form.first_order_only,
      };

      const response = await fetch(
        editingId
          ? `${apiBaseUrl}/api/admin/promo-codes/${editingId}`
          : `${apiBaseUrl}/api/admin/promo-codes`,
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao guardar código.');
        return;
      }
      setSuccessMsg(editingId ? 'Código atualizado.' : 'Código criado com sucesso.');
      resetForm();
      setShowForm(false);
      await fetchCodes();
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item: PromoCode) => {
    try {
      await fetch(`${apiBaseUrl}/api/admin/promo-codes/${item.id}/active`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !item.active }),
      });
      await fetchCodes({ silent: true });
    } catch {
      setErrorMsg('Erro ao alterar estado.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remover este código promocional?')) return;
    try {
      await fetch(`${apiBaseUrl}/api/admin/promo-codes/${id}`, { method: 'DELETE' });
      await fetchCodes();
    } catch {
      setErrorMsg('Erro ao remover código.');
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setSuccessMsg(`Código ${code} copiado.`);
    } catch {
      setSuccessMsg('');
    }
  };

  const toggleInList = (key: 'category_ids' | 'product_ids', id: string) => {
    setForm((prev) => {
      const list = prev[key];
      const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      return { ...prev, [key]: next };
    });
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        {[
          { label: 'Códigos', value: stats.total, icon: <Tag size={16} /> },
          { label: 'Ativos agora', value: stats.active, icon: <CheckCircle2 size={16} /> },
          { label: 'Utilizações totais', value: stats.used, icon: <Users size={16} /> },
        ].map((card) => (
          <div
            key={card.label}
            style={{
              flex: '1 1 160px',
              minWidth: 150,
              borderRadius: 14,
              border: '1px solid #E5E7EB',
              background: '#fff',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280', fontSize: 12, fontWeight: 700 }}>
              <span>{card.label}</span>
              {card.icon}
            </div>
            <div style={{ fontSize: 24, fontWeight: 800, marginTop: 6, color: '#111827' }}>
              {card.value.toLocaleString('pt-PT')}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <button
          type="button"
          style={styles.refreshButton}
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          <PlusCircle size={16} /> Novo código
        </button>
        <button type="button" style={styles.refreshButton} onClick={() => void fetchCodes()}>
          <RefreshCw size={16} /> {loading ? 'A sincronizar…' : 'Atualizar ao vivo'}
        </button>
      </div>

      {errorMsg ? <p style={{ color: '#C62828', fontSize: 13, marginBottom: 10 }}>{errorMsg}</p> : null}
      {successMsg ? <p style={{ color: '#2E7D32', fontSize: 13, marginBottom: 10 }}>{successMsg}</p> : null}

      {showForm ? (
        <form onSubmit={handleSubmit} style={{ marginBottom: 18 }}>
          <Section
            styles={styles}
            title={editingId ? 'Editar código promocional' : 'Criar código promocional'}
            subtitle="Organize como nas grandes lojas: identidade, desconto, validade, limites, público e produtos elegíveis."
          >
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Código *</label>
                <input
                  style={styles.formInput}
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="EX: VERAO20"
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Nome interno</label>
                <input
                  style={styles.formInput}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Campanha Verão"
                />
              </div>
            </div>
            <div style={{ ...styles.inputGroup, marginTop: 10 }}>
              <label style={styles.formLabel}>Descrição (visível no app)</label>
              <textarea
                style={{ ...styles.formInput, minHeight: 64, resize: 'vertical' }}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="10% nos produtos selecionados"
              />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              />
              Código ativo
            </label>
          </Section>

          <Section styles={styles} title="Desconto" subtitle="Percentagem ou valor fixo em CFA, com compra mínima nos produtos elegíveis.">
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Tipo</label>
                <select
                  style={styles.formInput}
                  value={form.discount_type}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, discount_type: e.target.value as 'percent' | 'fixed' }))
                  }
                >
                  <option value="percent">Percentagem (%)</option>
                  <option value="fixed">Valor fixo (CFA)</option>
                </select>
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>
                  {form.discount_type === 'percent' ? 'Percentagem *' : 'Valor CFA *'}
                </label>
                <input
                  style={styles.formInput}
                  type="number"
                  min={1}
                  max={form.discount_type === 'percent' ? 100 : undefined}
                  value={form.discount_value}
                  onChange={(e) => setForm((p) => ({ ...p, discount_value: e.target.value }))}
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Compra mínima (CFA)</label>
                <input
                  style={styles.formInput}
                  type="number"
                  min={0}
                  value={form.min_subtotal}
                  onChange={(e) => setForm((p) => ({ ...p, min_subtotal: e.target.value }))}
                />
              </div>
            </div>
          </Section>

          <Section styles={styles} title="Validade" subtitle="Deixe em branco para sem data de início ou fim.">
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Início</label>
                <input
                  style={styles.formInput}
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Fim / expiração</label>
                <input
                  style={styles.formInput}
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
                />
              </div>
            </div>
          </Section>

          <Section
            styles={styles}
            title="Limites de utilização"
            subtitle="Controlo global e por cliente. A contagem ao vivo atualiza automaticamente na tabela abaixo."
          >
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Máx. pessoas / usos totais</label>
                <input
                  style={styles.formInput}
                  type="number"
                  min={1}
                  value={form.max_uses}
                  onChange={(e) => setForm((p) => ({ ...p, max_uses: e.target.value }))}
                  placeholder="Ilimitado"
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Máx. por cliente</label>
                <input
                  style={styles.formInput}
                  type="number"
                  min={1}
                  value={form.max_uses_per_customer}
                  onChange={(e) => setForm((p) => ({ ...p, max_uses_per_customer: e.target.value }))}
                  placeholder="Ilimitado"
                />
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={form.first_order_only}
                onChange={(e) => setForm((p) => ({ ...p, first_order_only: e.target.checked }))}
              />
              Só na primeira compra do cliente
            </label>
          </Section>

          <Section
            styles={styles}
            title="Público-alvo"
            subtitle="Quem pode ativar o código: todos os clientes ou só seguidores de uma loja."
          >
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Quem pode usar</label>
                <select
                  style={styles.formInput}
                  value={form.audience_type}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      audience_type: e.target.value as FormState['audience_type'],
                    }))
                  }
                >
                  <option value="all">Todos os clientes</option>
                  <option value="store_followers">Seguidores de uma loja</option>
                </select>
              </div>
              {form.audience_type === 'store_followers' ? (
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Loja (seguidores) *</label>
                  <select
                    style={styles.formInput}
                    value={form.audience_store_id}
                    onChange={(e) => setForm((p) => ({ ...p, audience_store_id: e.target.value }))}
                    required
                  >
                    <option value="">Selecionar loja…</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>{store.name}</option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </Section>

          <Section
            styles={styles}
            title="Produtos elegíveis"
            subtitle="O desconto aplica-se só ao subtotal dos itens que coincidem com esta regra."
          >
            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Aplicar a</label>
                <select
                  style={styles.formInput}
                  value={form.applies_to}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      applies_to: e.target.value as FormState['applies_to'],
                      category_ids: [],
                      product_ids: [],
                    }))
                  }
                >
                  <option value="all">Todos os produtos</option>
                  <option value="store">Produtos de uma loja</option>
                  <option value="categories">Categorias selecionadas</option>
                  <option value="products">Produtos selecionados</option>
                </select>
              </div>
              {form.applies_to === 'store' ? (
                <div style={styles.inputGroup}>
                  <label style={styles.formLabel}>Loja *</label>
                  <select
                    style={styles.formInput}
                    value={form.applies_store_id}
                    onChange={(e) => setForm((p) => ({ ...p, applies_store_id: e.target.value }))}
                    required
                  >
                    <option value="">Selecionar loja…</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>{store.name}</option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {form.applies_to === 'categories' ? (
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
                {categories.map((cat) => {
                  const checked = form.category_ids.includes(cat.id);
                  return (
                    <label
                      key={cat.id}
                      style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        border: `1px solid ${checked ? '#0D47A1' : '#E5E7EB'}`,
                        background: checked ? '#E3F2FD' : '#FAFAFA',
                        borderRadius: 10,
                        padding: '8px 10px',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleInList('category_ids', cat.id)}
                      />
                      {cat.name}
                    </label>
                  );
                })}
                {!categories.length ? (
                  <p style={{ fontSize: 12, color: '#8E8E93' }}>Nenhuma categoria encontrada.</p>
                ) : null}
              </div>
            ) : null}

            {form.applies_to === 'products' ? (
              <div style={{ marginTop: 12 }}>
                <input
                  style={{ ...styles.formInput, marginBottom: 10 }}
                  value={productFilter}
                  onChange={(e) => setProductFilter(e.target.value)}
                  placeholder="Pesquisar produto…"
                />
                <div style={{ maxHeight: 220, overflow: 'auto', border: '1px solid #E5E7EB', borderRadius: 12, padding: 8 }}>
                  {filteredProducts.map((product) => {
                    const checked = form.product_ids.includes(product.id);
                    return (
                      <label
                        key={product.id}
                        style={{
                          display: 'flex',
                          gap: 8,
                          alignItems: 'center',
                          padding: '8px 6px',
                          borderBottom: '1px solid #F3F4F6',
                          fontSize: 13,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleInList('product_ids', product.id)}
                        />
                        <span style={{ fontWeight: checked ? 700 : 500 }}>{product.titulo}</span>
                      </label>
                    );
                  })}
                  {!filteredProducts.length ? (
                    <p style={{ fontSize: 12, color: '#8E8E93', padding: 8 }}>Nenhum produto.</p>
                  ) : null}
                </div>
                <p style={{ fontSize: 12, color: '#6B7280', marginTop: 8 }}>
                  Selecionados: {form.product_ids.length}
                </p>
              </div>
            ) : null}
          </Section>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="submit" style={styles.submitFormBtn} disabled={saving}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Percent size={16} />
                {saving ? 'A guardar…' : editingId ? 'Guardar alterações' : 'Criar código'}
              </span>
            </button>
            <button
              type="button"
              style={{ ...styles.refreshButton, background: '#F3F4F6', color: '#374151' }}
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : null}

      <div style={styles.chartBox}>
        <h3 style={styles.chartTitle}>
          Códigos {loading ? '(a carregar…)' : `(${items.length})`} · contagem ao vivo
        </h3>
        <table style={styles.adminTable}>
          <thead>
            <tr style={styles.tableThRow}>
              <th style={styles.tableTh}>Código</th>
              <th style={styles.tableTh}>Desconto</th>
              <th style={styles.tableTh}>Público / produtos</th>
              <th style={styles.tableTh}>Validade</th>
              <th style={styles.tableTh}>Usos ao vivo</th>
              <th style={styles.tableTh}>Estado</th>
              <th style={styles.tableTh}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const st = statusMeta(item.status);
              const audienceLabel =
                item.audience_type === 'store_followers'
                  ? `Seguidores · ${stores.find((s) => s.id === item.audience_store_id)?.name || 'loja'}`
                  : 'Todos';
              const appliesLabel =
                item.applies_to === 'all'
                  ? 'Todos os produtos'
                  : item.applies_to === 'store'
                    ? `Loja · ${stores.find((s) => s.id === item.applies_store_id)?.name || '—'}`
                    : item.applies_to === 'categories'
                      ? `${item.category_ids.length} categorias`
                      : `${item.product_ids.length} produtos`;
              const progress =
                item.max_uses == null
                  ? null
                  : Math.min(100, Math.round((item.used_count / Math.max(1, item.max_uses)) * 100));

              return (
                <tr key={item.id} style={styles.tableTdRow}>
                  <td style={styles.tableTd}>
                    <div style={{ fontWeight: 800, letterSpacing: 0.4 }}>{item.code}</div>
                    <div style={{ fontSize: 12, color: '#8E8E93' }}>{item.name || item.description || '—'}</div>
                  </td>
                  <td style={styles.tableTd}>
                    {item.discount_type === 'percent'
                      ? `${item.discount_value}%`
                      : `${Number(item.discount_value).toLocaleString('pt-PT')} CFA`}
                    <div style={{ fontSize: 11, color: '#8E8E93' }}>
                      Mín. {Number(item.min_subtotal || 0).toLocaleString('pt-PT')} CFA
                    </div>
                  </td>
                  <td style={styles.tableTd}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{audienceLabel}</div>
                    <div style={{ fontSize: 12, color: '#6B7280' }}>{appliesLabel}</div>
                  </td>
                  <td style={styles.tableTd}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <CalendarClock size={13} />
                      {item.starts_at || item.ends_at
                        ? `${item.starts_at ? new Date(item.starts_at).toLocaleDateString('pt-PT') : '…'} → ${
                            item.ends_at ? new Date(item.ends_at).toLocaleDateString('pt-PT') : '…'
                          }`
                        : 'Sem limite'}
                    </div>
                  </td>
                  <td style={styles.tableTd}>
                    <div style={{ fontWeight: 800 }}>
                      {item.used_count}
                      {item.max_uses != null ? ` / ${item.max_uses}` : ' / ∞'}
                    </div>
                    {progress != null ? (
                      <div style={{ marginTop: 6, height: 6, borderRadius: 999, background: '#E5E7EB', overflow: 'hidden' }}>
                        <div style={{ width: `${progress}%`, height: '100%', background: '#0D47A1' }} />
                      </div>
                    ) : null}
                    {item.max_uses_per_customer != null ? (
                      <div style={{ fontSize: 11, color: '#8E8E93', marginTop: 4 }}>
                        Máx. {item.max_uses_per_customer}/cliente
                      </div>
                    ) : null}
                  </td>
                  <td style={styles.tableTd}>
                    <span style={{ ...styles.typeBadge, backgroundColor: st.bg, color: st.color }}>
                      {st.label}
                    </span>
                  </td>
                  <td style={styles.tableTd}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" style={styles.editStoreBtn} onClick={() => void copyCode(item.code)}>
                        <Copy size={13} />
                      </button>
                      <button type="button" style={styles.editStoreBtn} onClick={() => fillFromItem(item)}>
                        Editar
                      </button>
                      <button
                        type="button"
                        style={{
                          ...styles.editStoreBtn,
                          backgroundColor: item.active ? '#FFF3E0' : '#E8F5E9',
                          color: item.active ? '#E65100' : '#2E7D32',
                        }}
                        onClick={() => void toggleActive(item)}
                      >
                        <PauseCircle size={13} /> {item.active ? 'Pausar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        style={{ ...styles.editStoreBtn, backgroundColor: '#FFEBEE', color: '#C62828' }}
                        onClick={() => void handleDelete(item.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!items.length && !loading ? (
              <tr>
                <td colSpan={7} style={{ ...styles.tableTd, color: '#8E8E93' }}>
                  Ainda não há códigos. Crie o primeiro com “Novo código”.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
