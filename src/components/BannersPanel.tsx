import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Megaphone, PlusCircle, Trash2, X } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';
import { CatalogBadge, CatalogCard, CatalogChip, CatalogEmpty, CatalogGrid, CatalogToolbar } from './catalog/CatalogBrowser';

type BannerSlot = 'hero' | 'feed' | 'grid' | 'search';

type Banner = {
  id: string;
  slot: BannerSlot;
  title: string;
  subtitle: string;
  image_url: string;
  link_url?: string | null;
  sort_order: number;
  active: boolean;
};

type CatalogProduct = {
  id: string;
  titulo: string;
  image_url?: string | null;
  image_urls?: string[] | null;
  store_id?: string | null;
  status?: string | null;
};

type CatalogStore = {
  id: string;
  name: string;
};

function productDeepLink(productId: string) {
  return `/productDetail?id=${encodeURIComponent(productId)}`;
}

function storeDeepLink(storeId: string) {
  return `/loja?id=${encodeURIComponent(storeId)}`;
}

function parseLinkedProductId(link: string | null | undefined) {
  const value = String(link || '').trim();
  if (!value) return '';
  try {
    const url = value.startsWith('/')
      ? new URL(value, 'https://www.gmbissau.com')
      : new URL(value);
    if (!url.pathname.includes('productDetail')) return '';
    return url.searchParams.get('id') || '';
  } catch {
    const match = value.match(/[?&]id=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }
}

function parseLinkedStoreId(link: string | null | undefined) {
  const value = String(link || '').trim();
  if (!value) return '';
  try {
    const url = value.startsWith('/')
      ? new URL(value, 'https://www.gmbissau.com')
      : new URL(value);
    if (!url.pathname.includes('loja')) return '';
    return url.searchParams.get('id') || '';
  } catch {
    return '';
  }
}

async function readApiJson(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as {
      success?: boolean;
      message?: string;
      data?: unknown;
      limits?: Record<BannerSlot, number>;
    };
  } catch {
    const looksHtml = text.trimStart().startsWith('<');
    throw new Error(
      looksHtml
        ? `O servidor devolveu HTML em vez de JSON (${response.status}). Verifique a ligação à API.`
        : `Resposta inválida do servidor (${response.status}).`,
    );
  }
}

const SLOT_META: Record<
  BannerSlot,
  { label: string; hint: string; max: number; badge: string }
> = {
  hero: {
    label: '1º Banner (Hero)',
    hint: 'Faixa no topo, sobre o gradiente. Máximo 3.',
    max: 3,
    badge: 'Hero',
  },
  feed: {
    label: '2º Banner (Feed)',
    hint: 'Cartão largo com selo RECLAMA. Máximo 4.',
    max: 4,
    badge: 'RECLAMA',
  },
  grid: {
    label: 'Publicidade na grade',
    hint: 'Coluna misturada entre produtos, com marca Publicidade. Máximo 3.',
    max: 3,
    badge: 'Publicidade',
  },
  search: {
    label: 'Banner da Pesquisa',
    hint: 'Abaixo de Sugestões ao abrir a pesquisa. Máximo 3.',
    max: 3,
    badge: 'Pesquisa',
  },
};

const emptyForm = {
  slot: 'hero' as BannerSlot,
  title: '',
  subtitle: '',
  product_id: '',
  store_id: '',
  link_url: '',
  sort_order: '0',
  active: true,
};

export default function BannersPanel({
  apiBaseUrl,
  styles,
  products: productsProp = [],
  stores: storesProp = [],
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
  products?: CatalogProduct[];
  stores?: CatalogStore[];
}) {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [limits, setLimits] = useState<Record<BannerSlot, number>>({
    hero: 3,
    feed: 4,
    grid: 3,
    search: 3,
  });
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [products, setProducts] = useState<CatalogProduct[]>(productsProp);
  const [stores, setStores] = useState<CatalogStore[]>(storesProp);
  const [catalogLoading, setCatalogLoading] = useState(!productsProp.length);
  const [productQuery, setProductQuery] = useState('');

  const counts = useMemo(() => {
    const active: Record<BannerSlot, number> = { hero: 0, feed: 0, grid: 0, search: 0 };
    for (const banner of banners) {
      if (banner.active && active[banner.slot] !== undefined) active[banner.slot] += 1;
    }
    return active;
  }, [banners]);

  const fetchBanners = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/banners`);
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao carregar banners.');
      }
      setBanners(Array.isArray(result.data) ? result.data as Banner[] : []);
      if (result.limits) setLimits(result.limits);
    } catch (error) {
      console.error(error);
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao carregar banners.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCatalog = async () => {
    setCatalogLoading(true);
    try {
      const [productsRes, storesRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/products?include_inactive=true&_=${Date.now()}`, { cache: 'no-store' }),
        fetch(`${apiBaseUrl}/api/stores?include_hidden=true`),
      ]);
      const productsJson = await readApiJson(productsRes);
      const storesJson = await readApiJson(storesRes);
      if (productsJson.success && Array.isArray(productsJson.data)) {
        setProducts(productsJson.data as CatalogProduct[]);
      }
      if (storesJson.success && Array.isArray(storesJson.data)) {
        setStores(storesJson.data as CatalogStore[]);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
    fetchCatalog();
  }, [apiBaseUrl]);

  useEffect(() => {
    if (productsProp.length) setProducts(productsProp);
  }, [productsProp]);

  useEffect(() => {
    if (storesProp.length) setStores(storesProp);
  }, [storesProp]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    const list = products.filter((product) => product.status !== 'inactive');
    if (!q) return list.slice(0, 80);
    return list
      .filter((product) => (product.titulo || '').toLowerCase().includes(q))
      .slice(0, 80);
  }, [products, productQuery]);

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === form.product_id) || null,
    [products, form.product_id],
  );

  const selectedStore = useMemo(
    () => stores.find((store) => store.id === form.store_id) || null,
    [stores, form.store_id],
  );

  const applyProductLink = (productId: string) => {
    setForm((prev) => ({
      ...prev,
      product_id: productId,
      store_id: '',
      link_url: productId ? productDeepLink(productId) : '',
    }));
  };

  const applyStoreLink = (storeId: string) => {
    setForm((prev) => ({
      ...prev,
      store_id: storeId,
      product_id: '',
      link_url: storeId ? storeDeepLink(storeId) : prev.link_url,
    }));
  };

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetForm = () => {
    setEditingId(null);
    setFormOpen(false);
    setForm(emptyForm);
    setProductQuery('');
    setImageFile(null);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
  };

  const startEdit = (banner: Banner) => {
    setEditingId(banner.id);
    const productId = parseLinkedProductId(banner.link_url);
    const storeId = productId ? '' : parseLinkedStoreId(banner.link_url);
    setForm({
      slot: banner.slot,
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      product_id: productId,
      store_id: storeId,
      link_url: banner.link_url || '',
      sort_order: String(banner.sort_order ?? 0),
      active: Boolean(banner.active),
    });
    setProductQuery('');
    setImageFile(null);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(banner.image_url || '');
    setFormOpen(true);
    window.setTimeout(() => {
      document.getElementById('banner-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const onPickImage = (file: File | null) => {
    setImageFile(file);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId && !imageFile) {
      alert('Selecione uma imagem para o banner.');
      return;
    }

    const activeInSlot = counts[form.slot];
    const editingSameSlot = editingId
      ? banners.find((b) => b.id === editingId)?.slot === form.slot
        && banners.find((b) => b.id === editingId)?.active
      : false;
    const wouldExceed = form.active
      && activeInSlot >= limits[form.slot]
      && !editingSameSlot;

    if (wouldExceed) {
      alert(`Limite do slot "${SLOT_META[form.slot].label}": máximo ${limits[form.slot]} banners ativos.`);
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const linkUrl = form.product_id
        ? productDeepLink(form.product_id)
        : form.store_id
          ? storeDeepLink(form.store_id)
          : form.link_url.trim();
      const body = new FormData();
      body.append('slot', form.slot);
      body.append('title', form.title.trim());
      body.append('subtitle', form.subtitle.trim());
      body.append('link_url', linkUrl);
      body.append('sort_order', form.sort_order || '0');
      body.append('active', String(form.active));
      if (imageFile) body.append('image', imageFile);

      const response = await fetch(
        editingId ? `${apiBaseUrl}/api/admin/banners/${editingId}` : `${apiBaseUrl}/api/admin/banners`,
        {
          method: editingId ? 'PATCH' : 'POST',
          body,
        },
      );
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível salvar o banner.');
      }

      alert(editingId ? 'Banner atualizado!' : 'Banner publicado no app!');
      resetForm();
      fetchBanners();
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : 'Erro ao salvar banner.';
      setErrorMsg(message);
      alert(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remover este banner?')) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/banners/${id}`, { method: 'DELETE' });
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível remover.');
      }
      if (editingId === id) resetForm();
      fetchBanners();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao remover banner.');
    }
  };

  const toggleActive = async (banner: Banner) => {
    try {
      const body = new FormData();
      body.append('active', String(!banner.active));
      const response = await fetch(`${apiBaseUrl}/api/admin/banners/${banner.id}`, {
        method: 'PATCH',
        body,
      });
      const result = await readApiJson(response);
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível atualizar.');
      }
      fetchBanners();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar status.');
    }
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Gestão de Banners & Publicidade</h1>
          <p style={styles.headerSubtitle}>
            Controlo exclusivo do admin: Hero, Feed, Publicidade na grade e Banner da Pesquisa
          </p>
        </div>
      </header>

      <section style={{ ...styles.cardsRowFour, gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        {(Object.keys(SLOT_META) as BannerSlot[]).map((slot) => (
          <div key={slot} style={styles.metricCard}>
            <div style={styles.cardHeader}>
              <span style={styles.cardLabel}>{SLOT_META[slot].label}</span>
              <div style={{ ...styles.iconContainer, backgroundColor: '#E3F2FD' }}>
                <Megaphone size={18} color="#0D47A1" />
              </div>
            </div>
            <h3 style={styles.cardValue}>
              {counts[slot]} / {limits[slot]}
            </h3>
            <p style={styles.cardTrend}>{SLOT_META[slot].hint}</p>
          </div>
        ))}
      </section>

      {errorMsg ? (
        <div style={{ ...styles.chartBox, borderColor: '#FFCDD2', color: '#C62828' }}>
          {errorMsg}
          <div style={{ marginTop: 12 }}>
            <button type="button" style={styles.refreshButton} onClick={fetchBanners}>
              Tentar novamente
            </button>
          </div>
        </div>
      ) : null}

      <div className="gm-catalog-section">
        <CatalogToolbar
          title={`Banners cadastrados${loading ? ' · a carregar...' : ''}`}
          count={banners.length}
          addLabel="Adicionar banner"
          formOpen={formOpen}
          onAdd={() => {
            setEditingId(null);
            setForm(emptyForm);
            setProductQuery('');
            setImageFile(null);
            if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
            setPreviewUrl('');
            setFormOpen(true);
            window.setTimeout(() => {
              document.getElementById('banner-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          }}
          onCancel={resetForm}
        />
        {banners.length === 0 && !loading ? (
          <CatalogEmpty>Nenhum banner ainda. Clique em Adicionar banner.</CatalogEmpty>
        ) : (
          <CatalogGrid>
            {banners.map((banner) => {
              const productId = parseLinkedProductId(banner.link_url);
              const storeId = productId ? '' : parseLinkedStoreId(banner.link_url);
              const product = productId ? products.find((item) => item.id === productId) : null;
              const store = storeId ? stores.find((item) => item.id === storeId) : null;
              const destination = product?.titulo || store?.name || banner.link_url || 'Sem destino';
              return (
                <CatalogCard
                  key={banner.id}
                  image={banner.image_url}
                  faded={!banner.active}
                  title={banner.title || '—'}
                  subtitle={`${destination} · ordem ${banner.sort_order}${banner.subtitle ? ` · ${banner.subtitle}` : ''}`}
                  badges={(
                    <>
                      <CatalogBadge tone="info">{(SLOT_META[banner.slot] || SLOT_META.feed).badge}</CatalogBadge>
                      <CatalogBadge tone={banner.active ? 'ok' : 'danger'}>
                        {banner.active ? 'Ativo' : 'Inativo'}
                      </CatalogBadge>
                    </>
                  )}
                  actions={(
                    <>
                      <CatalogChip onClick={() => startEdit(banner)}>Editar</CatalogChip>
                      <CatalogChip
                        tone={banner.active ? 'ghost' : 'success'}
                        onClick={() => void toggleActive(banner)}
                      >
                        {banner.active ? 'Invisível' : 'Ativar'}
                      </CatalogChip>
                      <CatalogChip tone="danger" onClick={() => void handleDelete(banner.id)}>
                        <Trash2 size={14} /> Apagar
                      </CatalogChip>
                    </>
                  )}
                />
              );
            })}
          </CatalogGrid>
        )}
      </div>

      {formOpen ? (
      <form id="banner-form" onSubmit={handleSave} style={styles.propertyForm}>
        <h3 style={styles.formSectionTitle}>
          <PlusCircle size={18} /> {editingId ? 'Editar Banner' : 'Novo Banner'}
        </h3>

        <div style={styles.formGrid}>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Posição no app</label>
            <select
              style={styles.formInput}
              value={form.slot}
              onChange={(e) => setForm((prev) => ({ ...prev, slot: e.target.value as BannerSlot }))}
            >
              {(Object.keys(SLOT_META) as BannerSlot[]).map((slot) => (
                <option key={slot} value={slot}>
                  {SLOT_META[slot].label} (máx. {limits[slot]})
                </option>
              ))}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Título</label>
            <input
              style={styles.formInput}
              placeholder="Ex: IPHONES TODOS OS DIAS"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Subtítulo</label>
            <input
              style={styles.formInput}
              placeholder="Ex: Ganhe o seu 17 Pro ›"
              value={form.subtitle}
              onChange={(e) => setForm((prev) => ({ ...prev, subtitle: e.target.value }))}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Ordem</label>
            <input
              style={styles.formInput}
              type="number"
              min={0}
              value={form.sort_order}
              onChange={(e) => setForm((prev) => ({ ...prev, sort_order: e.target.value }))}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Ativo</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
              />
              Visível no aplicativo
            </label>
          </div>
        </div>

        <div
          style={{
            border: '1px solid #E5E7EB',
            borderRadius: 16,
            padding: 16,
            marginBottom: 16,
            background: '#fff',
          }}
        >
          <div style={{ ...styles.formSectionTitle, marginBottom: 4 }}>Destino ao tocar no banner</div>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: '#6B7280', lineHeight: 1.4 }}>
            Associe um produto do catálogo. No app, o toque abre a página desse produto.
          </p>

          {selectedProduct ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginBottom: 12,
                padding: '10px 12px',
                borderRadius: 12,
                background: '#E8F5E9',
                border: '1px solid #C8E6C9',
              }}
            >
              <img
                src={selectedProduct.image_urls?.[0] || selectedProduct.image_url || ''}
                alt=""
                style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, background: '#EEE' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{selectedProduct.titulo}</div>
                <div style={{ fontSize: 11, color: '#6B7280' }}>Produto associado</div>
              </div>
              <button
                type="button"
                onClick={() => applyProductLink('')}
                style={{ ...styles.editStoreBtn, backgroundColor: '#FFEBEE', color: '#C62828' }}
              >
                <X size={14} />
              </button>
            </div>
          ) : null}

          <input
            style={{ ...styles.formInput, marginBottom: 10 }}
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
            placeholder={catalogLoading ? 'A carregar produtos…' : 'Pesquisar produto para associar…'}
          />
          <div
            style={{
              maxHeight: 220,
              overflow: 'auto',
              border: '1px solid #E5E7EB',
              borderRadius: 12,
              padding: 8,
              background: '#FAFAFA',
            }}
          >
            {filteredProducts.map((product) => {
              const checked = form.product_id === product.id;
              const thumb = product.image_urls?.[0] || product.image_url || '';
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
                    cursor: 'pointer',
                    background: checked ? '#E3F2FD' : 'transparent',
                    borderRadius: 8,
                  }}
                >
                  <input
                    type="radio"
                    name="banner-product"
                    checked={checked}
                    onChange={() => applyProductLink(product.id)}
                  />
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 6, background: '#EEE' }}
                    />
                  ) : null}
                  <span style={{ fontWeight: checked ? 700 : 500 }}>{product.titulo || 'Sem título'}</span>
                </label>
              );
            })}
            {!catalogLoading && !filteredProducts.length ? (
              <p style={{ fontSize: 12, color: '#8E8E93', padding: 8, margin: 0 }}>
                {products.length
                  ? 'Nenhum produto corresponde à pesquisa.'
                  : 'Nenhum produto encontrado. Cadastre produtos no separador Produtos e volte aqui.'}
              </p>
            ) : null}
            {catalogLoading ? (
              <p style={{ fontSize: 12, color: '#8E8E93', padding: 8, margin: 0 }}>A carregar produtos…</p>
            ) : null}
          </div>
          <p style={{ fontSize: 12, color: '#6B7280', marginTop: 8 }}>
            {products.filter((p) => p.status !== 'inactive').length} produtos disponíveis
            {selectedStore ? ` · Loja: ${selectedStore.name}` : ''}
          </p>

          <div style={{ ...styles.inputGroup, marginTop: 14, marginBottom: 0 }}>
            <label style={styles.formLabel}>Ou escolher uma loja</label>
            <select
              style={styles.formInput}
              value={form.store_id}
              onChange={(e) => applyStoreLink(e.target.value)}
            >
              <option value="">Sem loja específica</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ ...styles.inputGroup, marginTop: 12, marginBottom: 0 }}>
            <label style={styles.formLabel}>Link manual (opcional)</label>
            <input
              style={styles.formInput}
              placeholder="/productDetail?id=… ou https://…"
              value={form.link_url}
              onChange={(e) => {
                const link = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  link_url: link,
                  product_id: parseLinkedProductId(link),
                  store_id: parseLinkedProductId(link) ? '' : parseLinkedStoreId(link),
                }));
              }}
            />
          </div>
        </div>

        <div style={{ ...styles.inputGroup, marginBottom: 16 }}>
          <label style={styles.formLabel}>Imagem do banner</label>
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
          <span style={styles.fileHint}>Máximo 5 MB. A imagem aparece no app conforme o slot escolhido.</span>
        </div>

        {previewUrl ? (
          <div style={{ ...styles.storeCoverPreviewWrap, maxWidth: 420, height: 160, marginBottom: 18 }}>
            <img src={previewUrl} alt="" style={styles.storeCoverPreview} />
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
              {SLOT_META[form.slot].badge}
            </span>
          </div>
        ) : null}

        <button type="submit" style={styles.submitFormBtn} disabled={saving}>
          {saving ? 'A guardar...' : editingId ? 'Atualizar Banner' : 'Publicar Banner'}
        </button>
      </form>
      ) : null}
    </div>
  );
}
