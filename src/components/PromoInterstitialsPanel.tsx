import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, PanelBottom, PlusCircle, Smartphone, Trash2, X } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

type Placement = 'fullscreen' | 'sheet';
type AudienceType = 'all' | 'store_followers' | 'customers';
type Frequency = 'once' | 'once_per_day' | 'once_per_session' | 'every_launch';

type Store = { id: string; name: string };
type Product = { id: string; titulo: string; store_id?: string | null };
type Customer = {
  id: string;
  nome: string;
  apelido: string;
  display_name?: string;
  telefone: string;
};

type Interstitial = {
  id: string;
  placement: Placement;
  title: string;
  subtitle: string;
  image_url: string;
  background_color: string;
  image_fill: boolean;
  product_id: string | null;
  promo_code: string | null;
  cta_product_label: string;
  cta_promo_label: string;
  audience_type: AudienceType;
  audience_store_id: string | null;
  audience_customer_ids: string[] | null;
  frequency: Frequency;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  active: boolean;
};

const PLACEMENT_META: Record<Placement, { label: string; hint: string; badge: string }> = {
  fullscreen: {
    label: 'Ecrã inteiro',
    hint: 'Overlay ao entrar na app (estilo pop-up de promoção).',
    badge: 'Full',
  },
  sheet: {
    label: 'Gaveta (metade)',
    hint: 'Sobe de baixo para cima e ocupa ~50% do ecrã.',
    badge: 'Gaveta',
  },
};

const FREQUENCY_OPTIONS: { value: Frequency; label: string }[] = [
  { value: 'once', label: 'Uma vez (após fechar, não volta)' },
  { value: 'once_per_day', label: '1× por dia (padrão e-commerce)' },
  { value: 'once_per_session', label: '1× por sessão da app' },
  { value: 'every_launch', label: 'Em cada arranque (até fechar)' },
];

type FormState = {
  placement: Placement;
  title: string;
  subtitle: string;
  background_color: string;
  image_fill: boolean;
  product_id: string;
  promo_code: string;
  cta_product_label: string;
  cta_promo_label: string;
  audience_type: AudienceType;
  audience_store_id: string;
  audience_customer_ids: string[];
  frequency: Frequency;
  starts_at: string;
  ends_at: string;
  sort_order: string;
  active: boolean;
};

const emptyForm: FormState = {
  placement: 'fullscreen',
  title: '',
  subtitle: '',
  background_color: '#E53935',
  image_fill: true,
  product_id: '',
  promo_code: '',
  cta_product_label: 'Ver produto',
  cta_promo_label: 'Copiar código',
  audience_type: 'all',
  audience_store_id: '',
  audience_customer_ids: [],
  frequency: 'every_launch',
  starts_at: '',
  ends_at: '',
  sort_order: '0',
  active: true,
};

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string) {
  if (!value.trim()) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

export default function PromoInterstitialsPanel({
  apiBaseUrl,
  styles,
  stores,
  products,
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
  stores: Store[];
  products: Product[];
}) {
  const [items, setItems] = useState<Interstitial[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');

  const counts = useMemo(() => {
    const active = { fullscreen: 0, sheet: 0 };
    for (const item of items) {
      if (item.active && active[item.placement] !== undefined) active[item.placement] += 1;
    }
    return active;
  }, [items]);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 40);
    return customers
      .filter((c) => {
        const name = `${c.display_name || ''} ${c.nome} ${c.apelido} ${c.telefone}`.toLowerCase();
        return name.includes(q);
      })
      .slice(0, 40);
  }, [customers, customerQuery]);

  const selectedCustomers = useMemo(() => {
    const set = new Set(form.audience_customer_ids);
    return customers.filter((c) => set.has(c.id));
  }, [customers, form.audience_customer_ids]);

  const fetchItems = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/promo-interstitials`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao carregar pop-ups.');
      }
      setItems(result.data || []);
    } catch (error) {
      console.error(error);
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao carregar pop-ups.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/customers`);
      const result = await response.json();
      if (response.ok && result.success) {
        setCustomers(result.data || []);
      }
    } catch {
      // opcional
    }
  };

  useEffect(() => {
    void fetchItems();
    void fetchCustomers();
  }, [apiBaseUrl]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setImageFile(null);
    setCustomerQuery('');
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
  };

  const startEdit = (item: Interstitial) => {
    setEditingId(item.id);
    setForm({
      placement: item.placement,
      title: item.title || '',
      subtitle: item.subtitle || '',
      background_color: item.background_color || '#E53935',
      image_fill: item.image_fill !== false,
      product_id: item.product_id || '',
      promo_code: item.promo_code || '',
      cta_product_label: item.cta_product_label || 'Ver produto',
      cta_promo_label: item.cta_promo_label || 'Copiar código',
      audience_type: item.audience_type || 'all',
      audience_store_id: item.audience_store_id || '',
      audience_customer_ids: Array.isArray(item.audience_customer_ids)
        ? item.audience_customer_ids
        : [],
      frequency: item.frequency || 'once_per_day',
      starts_at: toLocalInput(item.starts_at),
      ends_at: toLocalInput(item.ends_at),
      sort_order: String(item.sort_order ?? 0),
      active: Boolean(item.active),
    });
    setImageFile(null);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(item.image_url || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onPickImage = (file: File | null) => {
    setImageFile(file);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : '');
  };

  const toggleCustomer = (id: string) => {
    setForm((prev) => {
      const has = prev.audience_customer_ids.includes(id);
      return {
        ...prev,
        audience_customer_ids: has
          ? prev.audience_customer_ids.filter((x) => x !== id)
          : [...prev.audience_customer_ids, id],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId && !imageFile) {
      alert('Selecione uma imagem para o pop-up.');
      return;
    }
    if (form.audience_type === 'store_followers' && !form.audience_store_id) {
      alert('Selecione a loja para o público de seguidores.');
      return;
    }
    if (form.audience_type === 'customers' && form.audience_customer_ids.length === 0) {
      alert('Selecione pelo menos um cliente.');
      return;
    }

    setSaving(true);
    try {
      const body = new FormData();
      body.append('placement', form.placement);
      body.append('title', form.title.trim());
      body.append('subtitle', form.subtitle.trim());
      body.append('background_color', form.background_color.trim() || '#E53935');
      body.append('image_fill', String(form.image_fill));
      body.append('product_id', form.product_id || '');
      body.append('promo_code', form.promo_code.trim());
      body.append('cta_product_label', form.cta_product_label.trim() || 'Ver produto');
      body.append('cta_promo_label', form.cta_promo_label.trim() || 'Copiar código');
      body.append('audience_type', form.audience_type);
      body.append('audience_store_id', form.audience_store_id || '');
      body.append('audience_customer_ids', JSON.stringify(form.audience_customer_ids));
      body.append('frequency', form.frequency);
      body.append('starts_at', fromLocalInput(form.starts_at));
      body.append('ends_at', fromLocalInput(form.ends_at));
      body.append('sort_order', form.sort_order || '0');
      body.append('active', String(form.active));
      if (imageFile) body.append('image', imageFile);

      const response = await fetch(
        editingId
          ? `${apiBaseUrl}/api/admin/promo-interstitials/${editingId}`
          : `${apiBaseUrl}/api/admin/promo-interstitials`,
        {
          method: editingId ? 'PATCH' : 'POST',
          body,
        },
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível salvar.');
      }

      alert(editingId ? 'Pop-up atualizado!' : 'Pop-up publicado no app!');
      resetForm();
      void fetchItems();
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Erro ao salvar pop-up.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remover este pop-up?')) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/promo-interstitials/${id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível remover.');
      }
      if (editingId === id) resetForm();
      void fetchItems();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao remover.');
    }
  };

  const toggleActive = async (item: Interstitial) => {
    try {
      const body = new FormData();
      body.append('active', String(!item.active));
      const response = await fetch(`${apiBaseUrl}/api/admin/promo-interstitials/${item.id}`, {
        method: 'PATCH',
        body,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível atualizar.');
      }
      void fetchItems();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar status.');
    }
  };

  const audienceLabel = (item: Interstitial) => {
    if (item.audience_type === 'store_followers') {
      const store = stores.find((s) => s.id === item.audience_store_id);
      return `Seguidores · ${store?.name || 'loja'}`;
    }
    if (item.audience_type === 'customers') {
      const n = item.audience_customer_ids?.length || 0;
      return `${n} cliente${n === 1 ? '' : 's'}`;
    }
    return 'Todos';
  };

  const sectionBox: React.CSSProperties = {
    border: '1px solid #E5E7EB',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    background: '#FAFBFC',
  };
  const sectionHead: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 800,
    color: '#1F2937',
    margin: '0 0 12px',
    letterSpacing: 0.2,
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <section style={{ ...styles.cardsRowFour, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', marginBottom: 18 }}>
        {(Object.keys(PLACEMENT_META) as Placement[]).map((placement) => (
          <div key={placement} style={styles.metricCard}>
            <div style={styles.cardHeader}>
              <span style={styles.cardLabel}>{PLACEMENT_META[placement].label}</span>
              <div style={{ ...styles.iconContainer, backgroundColor: placement === 'fullscreen' ? '#FFEBEE' : '#E3F2FD' }}>
                {placement === 'fullscreen'
                  ? <Smartphone size={18} color="#C62828" />
                  : <PanelBottom size={18} color="#0D47A1" />}
              </div>
            </div>
            <h3 style={styles.cardValue}>{counts[placement]} ativos</h3>
            <p style={styles.cardTrend}>{PLACEMENT_META[placement].hint}</p>
          </div>
        ))}
      </section>

      {errorMsg ? (
        <div style={{ ...styles.chartBox, borderColor: '#FFCDD2', color: '#C62828', marginBottom: 16 }}>
          {errorMsg}
          <div style={{ marginTop: 12 }}>
            <button type="button" style={styles.refreshButton} onClick={() => void fetchItems()}>
              Tentar novamente
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSave} style={styles.propertyForm}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={styles.formSectionTitle}>
            <PlusCircle size={18} /> {editingId ? 'Editar pop-up' : 'Novo pop-up promocional'}
          </h3>
          {editingId ? (
            <button type="button" style={styles.refreshButton} onClick={resetForm}>
              Novo
            </button>
          ) : null}
        </div>

        <div style={sectionBox}>
          <p style={sectionHead}>1. Imagem (único campo obrigatório)</p>
          <div style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Ficheiro *</label>
              <label style={styles.filePicker}>
                <ImagePlus size={16} />
                {imageFile ? imageFile.name : editingId ? 'Trocar imagem (opcional)' : 'Selecionar imagem JPEG/PNG/WebP'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => onPickImage(e.target.files?.[0] || null)}
                />
              </label>
              <span style={styles.fileHint}>Máximo 5 MB. Único campo obrigatório.</span>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Estilo visual</label>
              <select
                style={styles.formInput}
                value={form.image_fill ? 'fill' : 'color'}
                onChange={(e) => setForm((p) => ({ ...p, image_fill: e.target.value === 'fill' }))}
              >
                <option value="fill">Imagem ocupa todo o fundo</option>
                <option value="color">Cor de fundo + imagem em destaque</option>
              </select>
            </div>
            {!form.image_fill ? (
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Cor de fundo</label>
                <input
                  style={styles.formInput}
                  type="color"
                  value={form.background_color}
                  onChange={(e) => setForm((p) => ({ ...p, background_color: e.target.value }))}
                />
              </div>
            ) : null}
          </div>

          {previewUrl ? (
            <div
              style={{
                ...styles.storeCoverPreviewWrap,
                maxWidth: form.placement === 'sheet' ? 360 : 280,
                height: form.placement === 'sheet' ? 200 : 360,
                marginTop: 12,
                background: form.image_fill ? '#111' : form.background_color,
              }}
            >
              <img
                src={previewUrl}
                alt=""
                style={{
                  ...styles.storeCoverPreview,
                  objectFit: 'cover',
                  width: form.image_fill ? '100%' : form.placement === 'sheet' ? '42%' : '100%',
                  height: form.image_fill ? '100%' : form.placement === 'sheet' ? '88%' : '70%',
                  margin: form.image_fill ? 0 : form.placement === 'sheet' ? 'auto 0 auto 12px' : '12px auto 0',
                  borderRadius: form.image_fill ? 0 : 12,
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  background: 'rgba(0,0,0,0.55)',
                  color: '#FFF',
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '4px 8px',
                  borderRadius: 8,
                }}
              >
                {form.image_fill ? 'Fundo' : 'Cor + foto'} · {PLACEMENT_META[form.placement].badge}
              </span>
            </div>
          ) : null}
        </div>

        <div style={sectionBox}>
          <p style={sectionHead}>2. Formato e agendamento (opcional)</p>
          <div style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Formato</label>
              <select
                style={styles.formInput}
                value={form.placement}
                onChange={(e) => setForm((p) => ({ ...p, placement: e.target.value as Placement }))}
              >
                <option value="fullscreen">Ecrã inteiro (ao entrar)</option>
                <option value="sheet">Gaveta metade do ecrã</option>
              </select>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Frequência</label>
              <select
                style={styles.formInput}
                value={form.frequency}
                onChange={(e) => setForm((p) => ({ ...p, frequency: e.target.value as Frequency }))}
              >
                {FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <span style={styles.fileHint}>Por defeito aparece em cada arranque da app.</span>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Ordem (menor = prioridade)</label>
              <input
                style={styles.formInput}
                type="number"
                min={0}
                value={form.sort_order}
                onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Início (opcional)</label>
              <input
                style={styles.formInput}
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Fim (opcional)</label>
              <input
                style={styles.formInput}
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Ativo</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                />
                Visível no aplicativo
              </label>
            </div>
          </div>
        </div>

        <div style={sectionBox}>
          <p style={sectionHead}>3. Textos (opcional)</p>
          <div style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Título</label>
              <input
                style={styles.formInput}
                placeholder="Ex: Desconto exclusivo hoje"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Subtítulo</label>
              <input
                style={styles.formInput}
                placeholder="Ex: Use o código e aproveite"
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div style={sectionBox}>
          <p style={sectionHead}>4. Botões (opcional)</p>
          <div style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Produto (botão “Ver produto”)</label>
              <select
                style={styles.formInput}
                value={form.product_id}
                onChange={(e) => setForm((p) => ({ ...p, product_id: e.target.value }))}
              >
                <option value="">
                  {products.length ? 'Sem produto' : 'A carregar produtos…'}
                </option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.titulo}</option>
                ))}
              </select>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Texto botão produto</label>
              <input
                style={styles.formInput}
                value={form.cta_product_label}
                onChange={(e) => setForm((p) => ({ ...p, cta_product_label: e.target.value }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Código promocional</label>
              <input
                style={styles.formInput}
                placeholder="Ex: GMARKET10"
                value={form.promo_code}
                onChange={(e) => setForm((p) => ({ ...p, promo_code: e.target.value.toUpperCase() }))}
              />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Texto botão código</label>
              <input
                style={styles.formInput}
                value={form.cta_promo_label}
                onChange={(e) => setForm((p) => ({ ...p, cta_promo_label: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div style={sectionBox}>
          <p style={sectionHead}>5. Público-alvo</p>
          <div style={styles.formGrid}>
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Quem vê este pop-up</label>
              <select
                style={styles.formInput}
                value={form.audience_type}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    audience_type: e.target.value as AudienceType,
                    audience_store_id: '',
                    audience_customer_ids: e.target.value === 'customers' ? p.audience_customer_ids : [],
                  }))
                }
              >
                <option value="all">Todos (inclui visitante)</option>
                <option value="store_followers">Seguidores de uma loja</option>
                <option value="customers">Clientes específicos</option>
              </select>
            </div>
            {form.audience_type === 'store_followers' ? (
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Loja *</label>
                <select
                  style={styles.formInput}
                  value={form.audience_store_id}
                  onChange={(e) => setForm((p) => ({ ...p, audience_store_id: e.target.value }))}
                >
                  <option value="">Selecionar loja…</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {form.audience_type === 'customers' ? (
            <div style={{ marginTop: 12 }}>
              <label style={styles.formLabel}>Selecionar clientes</label>
              <input
                style={{ ...styles.formInput, marginBottom: 10 }}
                placeholder="Pesquisar nome ou telefone…"
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
              />
              {selectedCustomers.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {selectedCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCustomer(c.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        border: 'none',
                        borderRadius: 999,
                        padding: '6px 10px',
                        background: '#E3F2FD',
                        color: '#0D47A1',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {c.display_name || `${c.nome} ${c.apelido}`}
                      <X size={12} />
                    </button>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: '#8E8E93', marginBottom: 8 }}>
                  Nenhum cliente selecionado ainda.
                </p>
              )}
              <div
                style={{
                  maxHeight: 220,
                  overflow: 'auto',
                  border: '1px solid #E5E7EB',
                  borderRadius: 12,
                  background: '#FAFAFA',
                }}
              >
                {filteredCustomers.map((c) => {
                  const checked = form.audience_customer_ids.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderBottom: '1px solid #EEE',
                        cursor: 'pointer',
                        background: checked ? '#F0F7FF' : 'transparent',
                        fontSize: 13,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCustomer(c.id)}
                      />
                      <span style={{ fontWeight: 700 }}>
                        {c.display_name || `${c.nome} ${c.apelido}`}
                      </span>
                      <span style={{ color: '#8E8E93' }}>{c.telefone}</span>
                    </label>
                  );
                })}
                {!filteredCustomers.length ? (
                  <div style={{ padding: 14, color: '#8E8E93', fontSize: 13 }}>
                    Nenhum cliente encontrado.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <button type="submit" style={styles.submitFormBtn} disabled={saving}>
          {saving ? 'A guardar...' : editingId ? 'Atualizar pop-up' : 'Publicar pop-up'}
        </button>
      </form>

      <div style={styles.chartBox}>
        <h4 style={styles.chartTitle}>
          Pop-ups cadastrados ({items.length}){loading ? ' · a carregar...' : ''}
        </h4>
        <table style={styles.adminTable}>
          <thead>
            <tr style={styles.tableThRow}>
              <th style={styles.tableTh}>Imagem</th>
              <th style={styles.tableTh}>Tipo</th>
              <th style={styles.tableTh}>Título</th>
              <th style={styles.tableTh}>Público</th>
              <th style={styles.tableTh}>Frequência</th>
              <th style={styles.tableTh}>Status</th>
              <th style={styles.tableTh}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} style={styles.tableTdRow}>
                <td style={styles.tableTd}>
                  <img
                    src={item.image_url}
                    alt=""
                    style={{ width: 56, height: 72, objectFit: 'cover', borderRadius: 8, background: '#EEE' }}
                  />
                </td>
                <td style={styles.tableTd}>
                  <span
                    style={{
                      ...styles.typeBadge,
                      backgroundColor: item.placement === 'fullscreen' ? '#FFEBEE' : '#E3F2FD',
                      color: item.placement === 'fullscreen' ? '#C62828' : '#0D47A1',
                    }}
                  >
                    {PLACEMENT_META[item.placement]?.badge || item.placement}
                  </span>
                  <div style={{ fontSize: 11, color: '#6B7280', marginTop: 6, fontWeight: 600 }}>
                    {item.image_fill !== false ? 'Imagem de fundo' : 'Cor + imagem'}
                  </div>
                </td>
                <td style={{ ...styles.tableTd, fontWeight: 700 }}>
                  {item.title || '—'}
                  {item.promo_code ? (
                    <div style={{ fontWeight: 600, color: '#0284c7', fontSize: 12, marginTop: 2 }}>
                      Código: {item.promo_code}
                    </div>
                  ) : null}
                  {item.product_id ? (
                    <div style={{ fontWeight: 500, color: '#8E8E93', fontSize: 12, marginTop: 2 }}>
                      {products.find((p) => p.id === item.product_id)?.titulo || 'Produto'}
                    </div>
                  ) : null}
                </td>
                <td style={styles.tableTd}>{audienceLabel(item)}</td>
                <td style={styles.tableTd}>
                  {FREQUENCY_OPTIONS.find((f) => f.value === item.frequency)?.label || item.frequency}
                </td>
                <td style={styles.tableTd}>
                  <button
                    type="button"
                    style={{
                      ...styles.typeBadge,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: item.active ? '#E8F5E9' : '#FFEBEE',
                      color: item.active ? '#2E7D32' : '#C62828',
                    }}
                    onClick={() => void toggleActive(item)}
                  >
                    {item.active ? 'Ativo' : 'Inativo'}
                  </button>
                </td>
                <td style={styles.tableTd}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={styles.editStoreBtn} onClick={() => startEdit(item)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      style={{ ...styles.editStoreBtn, backgroundColor: '#FFEBEE', color: '#C62828' }}
                      onClick={() => void handleDelete(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && !loading ? (
              <tr>
                <td colSpan={7} style={{ ...styles.tableTd, color: '#8E8E93' }}>
                  Nenhum pop-up ainda. Publique o primeiro acima.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
