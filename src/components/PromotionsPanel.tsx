import React, { useEffect, useState } from 'react';
import { Bell, Megaphone, Percent, PlusCircle, Tag, Trash2 } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';
import PromoCodesPanel from './PromoCodesPanel';
import PromoInterstitialsPanel from './PromoInterstitialsPanel';

type Store = {
  id: string;
  name: string;
};

type Product = {
  id: string;
  titulo: string;
  store_id?: string | null;
  category_id?: string | null;
};

type Promotion = {
  id: string;
  scope: 'store' | 'gmarket';
  store_id: string | null;
  product_id: string | null;
  title: string;
  body: string;
  discount_label: string | null;
  image_url: string | null;
  active: boolean;
  created_at: string;
};

const emptyForm = {
  scope: 'gmarket' as 'store' | 'gmarket',
  store_id: '',
  product_id: '',
  title: '',
  body: '',
  discount_label: '',
  image_url: '',
  notify: true,
};

export default function PromotionsPanel({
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
  const [tab, setTab] = useState<'codes' | 'alerts' | 'popups'>('codes');
  const [items, setItems] = useState<Promotion[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [localProducts, setLocalProducts] = useState<Product[]>(products);
  const [localStores, setLocalStores] = useState<Store[]>(stores);

  useEffect(() => {
    if (products.length) setLocalProducts(products);
  }, [products]);

  useEffect(() => {
    if (stores.length) setLocalStores(stores);
  }, [stores]);

  useEffect(() => {
    if (products.length && stores.length) return;
    let cancelled = false;
    const loadCatalog = async () => {
      try {
        const [productsRes, storesRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/products?include_inactive=true&_=${Date.now()}`, { cache: 'no-store' }),
          fetch(`${apiBaseUrl}/api/stores`),
        ]);
        const productsJson = await productsRes.json();
        const storesJson = await storesRes.json();
        if (!cancelled && productsJson?.success && Array.isArray(productsJson.data)) {
          setLocalProducts(productsJson.data);
        }
        if (!cancelled && storesJson?.success && Array.isArray(storesJson.data)) {
          setLocalStores(storesJson.data);
        }
      } catch {
        /* App.tsx also tenta carregar; falha silenciosa aqui. */
      }
    };
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, products.length, stores.length]);

  const fetchPromotions = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/promotions`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Não foi possível carregar promoções.');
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
    void fetchPromotions();
  }, [apiBaseUrl]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/promotions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: form.scope,
          store_id: form.scope === 'store' ? form.store_id || null : null,
          product_id: form.product_id || null,
          title: form.title,
          body: form.body,
          discount_label: form.discount_label || null,
          image_url: form.image_url || null,
          notify: form.notify,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao criar promoção.');
        return;
      }
      setForm(emptyForm);
      await fetchPromotions();
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remover esta promoção?')) return;
    try {
      await fetch(`${apiBaseUrl}/api/admin/promotions/${id}`, { method: 'DELETE' });
      await fetchPromotions();
    } catch {
      setErrorMsg('Erro ao remover promoção.');
    }
  };

  return (
    <div>
      <div style={styles.topHeader}>
        <div>
          <h2 style={styles.headerTitle}>Promoções</h2>
          <p style={styles.headerSubtitle}>
            Códigos no checkout, pop-ups ao entrar na app e alertas push — como nas grandes lojas.
          </p>
        </div>
        {tab === 'alerts' ? (
          <button type="button" style={styles.refreshButton} onClick={() => void fetchPromotions()}>
            Atualizar
          </button>
        ) : null}
      </div>

      <div
        style={{
          display: 'inline-flex',
          gap: 6,
          padding: 4,
          borderRadius: 14,
          background: '#F3F4F6',
          marginBottom: 18,
        }}
      >
        <button
          type="button"
          onClick={() => setTab('codes')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            border: 'none',
            borderRadius: 10,
            padding: '10px 14px',
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            background: tab === 'codes' ? '#fff' : 'transparent',
            color: tab === 'codes' ? '#0D47A1' : '#6B7280',
            boxShadow: tab === 'codes' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <Tag size={15} /> Códigos promocionais
        </button>
        <button
          type="button"
          onClick={() => setTab('popups')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            border: 'none',
            borderRadius: 10,
            padding: '10px 14px',
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            background: tab === 'popups' ? '#fff' : 'transparent',
            color: tab === 'popups' ? '#0D47A1' : '#6B7280',
            boxShadow: tab === 'popups' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <Megaphone size={15} /> Pop-ups na app
        </button>
        <button
          type="button"
          onClick={() => setTab('alerts')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            border: 'none',
            borderRadius: 10,
            padding: '10px 14px',
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            background: tab === 'alerts' ? '#fff' : 'transparent',
            color: tab === 'alerts' ? '#0D47A1' : '#6B7280',
            boxShadow: tab === 'alerts' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
          }}
        >
          <Bell size={15} /> Alertas push
        </button>
      </div>

      {tab === 'codes' ? (
        <PromoCodesPanel
          apiBaseUrl={apiBaseUrl}
          styles={styles}
          stores={localStores}
          products={localProducts}
        />
      ) : null}

      {tab === 'popups' ? (
        <PromoInterstitialsPanel
          apiBaseUrl={apiBaseUrl}
          styles={styles}
          stores={localStores}
          products={localProducts}
        />
      ) : null}

      {tab === 'alerts' ? (
      <>
      <form style={styles.propertyForm} onSubmit={handleCreate}>
        <div style={styles.formSectionTitle}>
          <Percent size={18} /> Nova promoção
        </div>

        <div style={styles.formGrid}>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Âmbito</label>
            <select
              style={styles.formInput}
              value={form.scope}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  scope: e.target.value as 'store' | 'gmarket',
                }))
              }
            >
              <option value="gmarket">GMarket (plataforma)</option>
              <option value="store">Loja (seguidores)</option>
            </select>
          </div>

          {form.scope === 'store' ? (
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Loja</label>
              <select
                style={styles.formInput}
                value={form.store_id}
                onChange={(e) => setForm((prev) => ({ ...prev, store_id: e.target.value }))}
                required
              >
                <option value="">Selecionar loja…</option>
                {localStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Produto (opcional)</label>
              <select
                style={styles.formInput}
                value={form.product_id}
                onChange={(e) => setForm((prev) => ({ ...prev, product_id: e.target.value }))}
              >
                <option value="">
                  {localProducts.length ? 'Sem produto específico' : 'A carregar produtos…'}
                </option>
                {localProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.titulo}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Etiqueta (ex: -20%)</label>
            <input
              style={styles.formInput}
              value={form.discount_label}
              onChange={(e) => setForm((prev) => ({ ...prev, discount_label: e.target.value }))}
              placeholder="-20% ou Frete grátis"
            />
          </div>
        </div>

        {form.scope === 'store' ? (
          <div style={{ ...styles.inputGroup, marginBottom: 16 }}>
            <label style={styles.formLabel}>Produto da loja (opcional)</label>
            <select
              style={styles.formInput}
              value={form.product_id}
              onChange={(e) => setForm((prev) => ({ ...prev, product_id: e.target.value }))}
            >
              <option value="">
                {localProducts.length ? 'Sem produto específico' : 'A carregar produtos…'}
              </option>
              {localProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.titulo}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div style={{ ...styles.formGrid, gridTemplateColumns: '1fr 1fr' }}>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Título</label>
            <input
              style={styles.formInput}
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Promoção da semana"
              required
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Imagem (URL opcional)</label>
            <input
              style={styles.formInput}
              value={form.image_url}
              onChange={(e) => setForm((prev) => ({ ...prev, image_url: e.target.value }))}
              placeholder="https://..."
            />
          </div>
        </div>

        <div style={{ ...styles.inputGroup, marginTop: 12, marginBottom: 16 }}>
          <label style={styles.formLabel}>Mensagem</label>
          <textarea
            style={{ ...styles.formInput, minHeight: 80, resize: 'vertical' }}
            value={form.body}
            onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
            placeholder="Descreva a promoção que o cliente vai receber no sininho."
            required
          />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 13, fontWeight: 600, color: '#333' }}>
          <input
            type="checkbox"
            checked={form.notify}
            onChange={(e) => setForm((prev) => ({ ...prev, notify: e.target.checked }))}
          />
          Enviar notificação agora
        </label>

        {errorMsg ? (
          <p style={{ color: '#C62828', fontSize: 13, marginBottom: 12 }}>{errorMsg}</p>
        ) : null}

        <button type="submit" style={styles.submitFormBtn} disabled={saving}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <PlusCircle size={16} />
            {saving ? 'A publicar…' : 'Publicar promoção'}
          </span>
        </button>
      </form>

      <div style={styles.chartBox}>
        <h3 style={styles.chartTitle}>
          Promoções recentes {loading ? '(a carregar…)' : `(${items.length})`}
        </h3>
        <table style={styles.adminTable}>
          <thead>
            <tr style={styles.tableThRow}>
              <th style={styles.tableTh}>Âmbito</th>
              <th style={styles.tableTh}>Título</th>
              <th style={styles.tableTh}>Desconto</th>
              <th style={styles.tableTh}>Estado</th>
              <th style={styles.tableTh}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} style={styles.tableTdRow}>
                <td style={styles.tableTd}>
                  <span
                    style={{
                      ...styles.typeBadge,
                      backgroundColor: item.scope === 'gmarket' ? '#EDE7F6' : '#E0F2F1',
                      color: item.scope === 'gmarket' ? '#5E35B1' : '#00695C',
                    }}
                  >
                    {item.scope === 'gmarket' ? 'GMarket' : 'Loja'}
                  </span>
                </td>
                <td style={styles.tableTd}>
                  <div style={{ fontWeight: 700 }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: '#8E8E93', marginTop: 2 }}>{item.body}</div>
                </td>
                <td style={styles.tableTd}>{item.discount_label || '—'}</td>
                <td style={styles.tableTd}>{item.active ? 'Ativa' : 'Inativa'}</td>
                <td style={styles.tableTd}>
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
                </td>
              </tr>
            ))}
            {!items.length && !loading ? (
              <tr>
                <td colSpan={5} style={{ ...styles.tableTd, color: '#8E8E93' }}>
                  Ainda não há promoções. Crie a primeira acima.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      </>
      ) : null}
    </div>
  );
}
