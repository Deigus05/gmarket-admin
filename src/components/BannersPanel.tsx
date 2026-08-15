import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Megaphone, PlusCircle, Trash2 } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';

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
  link_url: '',
  sort_order: '0',
  active: true,
};

export default function BannersPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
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
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Falha ao carregar banners.');
      }
      setBanners(result.data || []);
      if (result.limits) setLimits(result.limits);
    } catch (error) {
      console.error(error);
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao carregar banners.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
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
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
  };

  const startEdit = (banner: Banner) => {
    setEditingId(banner.id);
    setForm({
      slot: banner.slot,
      title: banner.title || '',
      subtitle: banner.subtitle || '',
      link_url: banner.link_url || '',
      sort_order: String(banner.sort_order ?? 0),
      active: Boolean(banner.active),
    });
    setImageFile(null);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(banner.image_url || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    try {
      const body = new FormData();
      body.append('slot', form.slot);
      body.append('title', form.title.trim());
      body.append('subtitle', form.subtitle.trim());
      body.append('link_url', form.link_url.trim());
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
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível salvar o banner.');
      }

      alert(editingId ? 'Banner atualizado!' : 'Banner publicado no app!');
      resetForm();
      fetchBanners();
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : 'Erro ao salvar banner.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remover este banner?')) return;
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/banners/${id}`, { method: 'DELETE' });
      const result = await response.json();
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
      const result = await response.json();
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
        {editingId && (
          <button type="button" style={styles.refreshButton} onClick={resetForm}>
            Novo banner
          </button>
        )}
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

      <form onSubmit={handleSave} style={styles.propertyForm}>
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
            <label style={styles.formLabel}>Link (opcional)</label>
            <input
              style={styles.formInput}
              placeholder="https://..."
              value={form.link_url}
              onChange={(e) => setForm((prev) => ({ ...prev, link_url: e.target.value }))}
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

      <div style={styles.chartBox}>
        <h4 style={styles.chartTitle}>
          Banners cadastrados ({banners.length}){loading ? ' · a carregar...' : ''}
        </h4>
        <table style={styles.adminTable}>
          <thead>
            <tr style={styles.tableThRow}>
              <th style={styles.tableTh}>Imagem</th>
              <th style={styles.tableTh}>Slot</th>
              <th style={styles.tableTh}>Título</th>
              <th style={styles.tableTh}>Ordem</th>
              <th style={styles.tableTh}>Status</th>
              <th style={styles.tableTh}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {banners.map((banner) => (
              <tr key={banner.id} style={styles.tableTdRow}>
                <td style={styles.tableTd}>
                  <img
                    src={banner.image_url}
                    alt=""
                    style={{ width: 72, height: 44, objectFit: 'cover', borderRadius: 8, background: '#EEE' }}
                  />
                </td>
                <td style={styles.tableTd}>
                  <span
                    style={{
                      ...styles.typeBadge,
                      backgroundColor: '#E3F2FD',
                      color: '#0D47A1',
                    }}
                  >
                    {(SLOT_META[banner.slot] || SLOT_META.feed).badge}
                  </span>
                </td>
                <td style={{ ...styles.tableTd, fontWeight: 700 }}>
                  {banner.title || '—'}
                  {banner.subtitle ? (
                    <div style={{ fontWeight: 500, color: '#8E8E93', fontSize: 12, marginTop: 2 }}>
                      {banner.subtitle}
                    </div>
                  ) : null}
                </td>
                <td style={styles.tableTd}>{banner.sort_order}</td>
                <td style={styles.tableTd}>
                  <button
                    type="button"
                    style={{
                      ...styles.typeBadge,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: banner.active ? '#E8F5E9' : '#FFEBEE',
                      color: banner.active ? '#2E7D32' : '#C62828',
                    }}
                    onClick={() => toggleActive(banner)}
                  >
                    {banner.active ? 'Ativo' : 'Inativo'}
                  </button>
                </td>
                <td style={styles.tableTd}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" style={styles.editStoreBtn} onClick={() => startEdit(banner)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      style={{ ...styles.editStoreBtn, backgroundColor: '#FFEBEE', color: '#C62828' }}
                      onClick={() => handleDelete(banner.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!banners.length && !loading ? (
              <tr>
                <td colSpan={6} style={{ ...styles.tableTd, color: '#8E8E93' }}>
                  Nenhum banner ainda. Publique o primeiro acima.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
