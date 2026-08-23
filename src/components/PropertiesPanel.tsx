import React, { useEffect, useState } from 'react';
import { Building2, PlusCircle, ShieldCheck } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';
import { CatalogBadge, CatalogCard, CatalogChip, CatalogEmpty, CatalogGrid, CatalogToolbar } from './catalog/CatalogBrowser';

type Property = {
  id: string;
  title: string;
  type?: string;
  category?: string;
  subcategory_slug?: string;
  purpose?: string;
  location?: string;
  bairro?: string;
  region?: string;
  price: number | string;
  advertiser?: string;
  agency_name?: string;
  owner_name?: string;
  owner?: { id: string; display_name: string; telefone?: string } | null;
  status?: string;
  image_url?: string;
};

type Agency = {
  id: string;
  nome: string;
  telefone?: string | null;
  email?: string | null;
  verified: boolean;
};

type PropertyType = {
  slug: string;
  name: string;
};

const PURPOSES = [
  { value: 'venda', label: 'Venda' },
  { value: 'arrendamento', label: 'Arrendamento' },
  { value: 'reserva', label: 'Reserva' },
  { value: 'temporada', label: 'Temporada' },
];

const STATUSES = [
  { value: 'disponivel', label: 'Disponível' },
  { value: 'reservado', label: 'Reservado' },
  { value: 'vendido', label: 'Vendido' },
  { value: 'arrendado', label: 'Arrendado' },
];

export default function PropertiesPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
}) {
  const [properties, setProperties] = useState<Property[]>([]);
  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [types, setTypes] = useState<PropertyType[]>([]);

  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('arrendamento');
  const [subcategory, setSubcategory] = useState('casa');
  const [region, setRegion] = useState('Bissau');
  const [bairro, setBairro] = useState('');
  const [price, setPrice] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('disponivel');
  const [images, setImages] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);
  const [propertyFormOpen, setPropertyFormOpen] = useState(false);
  const [agencyFormOpen, setAgencyFormOpen] = useState(false);

  const [agencyNome, setAgencyNome] = useState('');
  const [agencyPhone, setAgencyPhone] = useState('');
  const [agencyEmail, setAgencyEmail] = useState('');
  const [agencyVerified, setAgencyVerified] = useState(false);
  const [agencyCustomerId, setAgencyCustomerId] = useState('');
  const [savingAgency, setSavingAgency] = useState(false);

  const fetchAll = async () => {
    try {
      const [propsRes, agenciesRes, typesRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/properties?status=`),
        fetch(`${apiBaseUrl}/api/agencies`),
        fetch(`${apiBaseUrl}/api/property-types`),
      ]);
      const propsJson = await propsRes.json();
      const agenciesJson = await agenciesRes.json();
      const typesJson = await typesRes.json();
      if (propsJson.success) setProperties(propsJson.data || []);
      if (agenciesJson.success) setAgencies(agenciesJson.data || []);
      if (typesJson.success) setTypes(typesJson.data || []);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [apiBaseUrl]);

  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !bairro || !price || !ownerName || !phone) {
      alert('Preencha título, bairro, preço, proprietário e telefone.');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('purpose', purpose);
      form.append('subcategory_slug', subcategory);
      form.append('region', region);
      form.append('bairro', bairro);
      form.append('price', String(parseFloat(price) || 0));
      form.append('owner_name', ownerName);
      form.append('agency_name', agencyName);
      form.append('phone', phone);
      form.append('whatsapp', phone);
      form.append('description', description);
      form.append('status', status);
      form.append('country', 'Guiné-Bissau');
      form.append('negotiable', 'false');
      form.append('show_on_map', 'true');
      form.append('attributes', JSON.stringify([]));
      // Legacy admin path: also send advertiser so unauthenticated create works
      form.append('advertiser', agencyName || ownerName);
      form.append('type', purpose === 'venda' ? 'Venda' : 'Alugar');
      form.append('category', types.find((t) => t.slug === subcategory)?.name || subcategory);
      form.append('location', `${bairro}, ${region}`);

      if (images) {
        Array.from(images).forEach((file) => form.append('images', file));
      }

      // Admin create without user token uses enriched fields when purpose+subcategory present
      const response = await fetch(`${apiBaseUrl}/api/properties`, {
        method: 'POST',
        body: form,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        // Fallback legacy JSON create for admin without auth
        const legacy = await fetch(`${apiBaseUrl}/api/properties`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            type: purpose === 'venda' ? 'Venda' : 'Alugar',
            category: types.find((t) => t.slug === subcategory)?.name || 'Casa',
            location: bairro,
            price: parseFloat(price) || 0,
            advertiser: agencyName || ownerName,
          }),
        });
        const legacyResult = await legacy.json();
        if (!legacy.ok || !legacyResult.success) {
          throw new Error(result.message || legacyResult.message || 'Erro ao publicar.');
        }
      }
      alert('Imóvel gravado na nuvem!');
      setTitle('');
      setBairro('');
      setPrice('');
      setOwnerName('');
      setAgencyName('');
      setPhone('');
      setDescription('');
      setImages(null);
      setPropertyFormOpen(false);
      fetchAll();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao salvar imóvel.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agencyNome.trim()) {
      alert('Nome da agência é obrigatório.');
      return;
    }
    setSavingAgency(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/agencies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: agencyNome.trim(),
          telefone: agencyPhone.trim() || null,
          email: agencyEmail.trim() || null,
          verified: agencyVerified,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Erro ao criar agência.');
      }
      if (agencyCustomerId.trim()) {
        await fetch(`${apiBaseUrl}/api/agencies/${result.data.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customer_id: agencyCustomerId.trim(), verified: agencyVerified }),
        });
      }
      alert('Agência criada!');
      setAgencyNome('');
      setAgencyPhone('');
      setAgencyEmail('');
      setAgencyCustomerId('');
      setAgencyVerified(false);
      setAgencyFormOpen(false);
      fetchAll();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao criar agência.');
    } finally {
      setSavingAgency(false);
    }
  };

  const toggleVerified = async (agency: Agency) => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/agencies/${agency.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: !agency.verified }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message);
      fetchAll();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erro ao atualizar selo.');
    }
  };

  return (
    <div style={{ animation: 'fadeIn 0.2s' }}>
      <header style={styles.topHeader}>
        <div>
          <h1 style={styles.headerTitle}>Central de Imóveis & Agências</h1>
          <p style={styles.headerSubtitle}>
            Guiné-Bissau · tipos dinâmicos · selo verificado libera anúncios ilimitados
          </p>
        </div>
      </header>

      <div className="gm-catalog-section">
        <CatalogToolbar
          title="Imóveis ativos"
          count={properties.length}
          addLabel="Adicionar imóvel"
          formOpen={propertyFormOpen}
          onAdd={() => {
            setPropertyFormOpen(true);
            window.setTimeout(() => {
              document.getElementById('property-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          }}
          onCancel={() => setPropertyFormOpen(false)}
        />
        {properties.length === 0 ? (
          <CatalogEmpty>Nenhum imóvel ainda. Clique em Adicionar imóvel.</CatalogEmpty>
        ) : (
          <CatalogGrid>
            {properties.map((p) => (
              <CatalogCard
                key={p.id}
                image={p.image_url}
                title={p.title}
                subtitle={`${p.bairro || p.location || '—'} · ${p.owner?.display_name || p.owner_name || p.advertiser || '—'}`}
                badges={(
                  <>
                    <CatalogBadge tone="info">{p.purpose || p.type || '—'}</CatalogBadge>
                    <CatalogBadge>{p.category || p.subcategory_slug || '—'}</CatalogBadge>
                    <CatalogBadge tone="ok">{p.status || 'disponivel'}</CatalogBadge>
                    <CatalogBadge tone="purple">{parseFloat(String(p.price)).toLocaleString()} CFA</CatalogBadge>
                  </>
                )}
                actions={(
                  <CatalogBadge tone="info">
                    <Building2 size={14} /> {p.agency_name || 'Sem agência'}
                  </CatalogBadge>
                )}
              />
            ))}
          </CatalogGrid>
        )}
      </div>

      <div className="gm-catalog-section">
        <CatalogToolbar
          title="Agências imobiliárias"
          count={agencies.length}
          addLabel="Adicionar agência"
          formOpen={agencyFormOpen}
          onAdd={() => {
            setAgencyFormOpen(true);
            window.setTimeout(() => {
              document.getElementById('agency-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          }}
          onCancel={() => setAgencyFormOpen(false)}
        />
        {agencies.length === 0 ? (
          <CatalogEmpty>Nenhuma agência ainda.</CatalogEmpty>
        ) : (
          <CatalogGrid>
            {agencies.map((agency) => (
              <CatalogCard
                key={agency.id}
                title={agency.nome}
                subtitle={agency.telefone || agency.email || 'Sem contacto'}
                badges={(
                  <CatalogBadge tone={agency.verified ? 'ok' : 'warn'}>
                    {agency.verified ? 'Verificada' : 'Sem selo'}
                  </CatalogBadge>
                )}
                actions={(
                  <CatalogChip onClick={() => void toggleVerified(agency)}>
                    {agency.verified ? 'Remover selo' : 'Verificar'}
                  </CatalogChip>
                )}
              />
            ))}
          </CatalogGrid>
        )}
      </div>

      {agencyFormOpen ? (
      <form id="agency-form" onSubmit={handleAddAgency} style={{ ...styles.propertyForm, marginBottom: 20 }}>
        <h3 style={styles.formSectionTitle}>
          <ShieldCheck size={18} /> Nova agência imobiliária
        </h3>
        <div style={styles.formGrid}>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Nome da agência</label>
            <input style={styles.formInput} value={agencyNome} onChange={(e) => setAgencyNome(e.target.value)} placeholder="Ex: Bissau Imóveis Lda" />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Telefone</label>
            <input style={styles.formInput} value={agencyPhone} onChange={(e) => setAgencyPhone(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Email</label>
            <input style={styles.formInput} value={agencyEmail} onChange={(e) => setAgencyEmail(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>ID do cliente (associar conta app)</label>
            <input style={styles.formInput} value={agencyCustomerId} onChange={(e) => setAgencyCustomerId(e.target.value)} placeholder="uuid do customer" />
          </div>
          <div style={{ ...styles.inputGroup, display: 'flex', alignItems: 'center', gap: 8, marginTop: 22 }}>
            <input type="checkbox" checked={agencyVerified} onChange={(e) => setAgencyVerified(e.target.checked)} id="agency-verified" />
            <label htmlFor="agency-verified" style={styles.formLabel}>Selo verificado (anúncios ilimitados)</label>
          </div>
        </div>
        <button type="submit" style={styles.submitFormBtn} disabled={savingAgency}>
          {savingAgency ? 'A guardar...' : 'Criar agência'}
        </button>
      </form>
      ) : null}

      {propertyFormOpen ? (
      <form id="property-form" onSubmit={handleAddProperty} style={styles.propertyForm}>
        <h3 style={styles.formSectionTitle}>
          <PlusCircle size={18} /> Lançar propriedade
        </h3>
        <div style={styles.formGrid}>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Título</label>
            <input style={styles.formInput} value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Finalidade</label>
            <select style={styles.formInput} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {PURPOSES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Subcategoria</label>
            <select style={styles.formInput} value={subcategory} onChange={(e) => setSubcategory(e.target.value)}>
              {(types.length
                ? types
                : [
                    { slug: 'casa', name: 'Casa' },
                    { slug: 'apartamento', name: 'Apartamento' },
                    { slug: 'hotel', name: 'Hotel' },
                    { slug: 'terreno', name: 'Terreno' },
                  ]
              ).map((t) => (
                <option key={t.slug} value={t.slug}>{t.name}</option>
              ))}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Estado</label>
            <select style={styles.formInput} value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Região</label>
            <input style={styles.formInput} value={region} onChange={(e) => setRegion(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Bairro</label>
            <input style={styles.formInput} value={bairro} onChange={(e) => setBairro(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Preço (CFA)</label>
            <input style={styles.formInput} type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Proprietário</label>
            <input style={styles.formInput} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Agência</label>
            <input style={styles.formInput} value={agencyName} onChange={(e) => setAgencyName(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Telefone</label>
            <input style={styles.formInput} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.formLabel}>Fotos</label>
            <input style={styles.formInput} type="file" accept="image/*" multiple onChange={(e) => setImages(e.target.files)} />
          </div>
          <div style={{ ...styles.inputGroup, gridColumn: '1 / -1' }}>
            <label style={styles.formLabel}>Descrição</label>
            <textarea
              style={{ ...styles.formInput, minHeight: 80 }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" style={styles.submitFormBtn} disabled={saving}>
          {saving ? 'A publicar...' : 'Publicar imóvel'}
        </button>
      </form>
      ) : null}
    </div>
  );
}
