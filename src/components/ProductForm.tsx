import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clapperboard, ImagePlus, Plus, PlusCircle, Trash2, Video, X } from 'lucide-react';
import type {
  CatalogCategory,
  EnrichedProduct,
  GalleryImage,
  ProductDimension,
  ProductVariant,
  ProductVideo,
} from '../types/catalog';
import { adminFetch as fetch } from '../lib/adminApi';
import { reconcileVariants } from '../utils/variants';
import './ProductForm.css';

interface StoreOption {
  id: string;
  name: string;
}

interface ProductOption {
  id: string;
  titulo: string;
  image_url?: string | null;
  image_urls?: string[] | null;
  group_id?: string | null;
  group_label?: string | null;
}

interface ExistingProductGroup {
  id: string;
  label: string;
  members: ProductOption[];
}

interface ProductFormProps {
  apiBaseUrl: string;
  editingProductId: string | null;
  stores: StoreOption[];
  products: ProductOption[];
  onSaved: (saved?: ProductOption) => void;
  onCancelEdit: () => void;
}

const emptyValues = {
  title: '',
  marca: '',
  searchTags: '',
  description: '',
  garantia: '',
  deliveryFee: '1500',
  deliveryTime: '',
  price: '',
  gpay: '',
  stock: '',
};

const VIDEO_MAX_SECONDS = 30;
const VIDEO_MAX_BYTES = 12 * 1024 * 1024;
const REEL_MAX_SECONDS = 30;
const REEL_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement('video');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const duration = Number.isFinite(el.duration) ? el.duration : 0;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler o vídeo.'));
    };
    el.src = url;
  });
}

export default function ProductForm({
  apiBaseUrl,
  editingProductId,
  stores,
  products,
  onSaved,
  onCancelEdit,
}: ProductFormProps) {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [categoriesError, setCategoriesError] = useState('');
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [values, setValues] = useState(emptyValues);
  const [categoryId, setCategoryId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [groupLabel, setGroupLabel] = useState('');
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupSearch, setGroupSearch] = useState('');
  const [specValues, setSpecValues] = useState<Record<string, string>>({});
  const [dimensions, setDimensions] = useState<ProductDimension[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [optionDrafts, setOptionDrafts] = useState<Record<string, string>>({});
  const [gallery, setGallery] = useState<GalleryImage[]>([]);
  const [video, setVideo] = useState<ProductVideo | null>(null);
  const [reelVideo, setReelVideo] = useState<ProductVideo | null>(null);
  const [reelCaption, setReelCaption] = useState('');
  const [reelVisible, setReelVisible] = useState(true);
  const [addingField, setAddingField] = useState(false);
  const galleryRef = useRef<GalleryImage[]>([]);
  const videoRef = useRef<ProductVideo | null>(null);
  const reelVideoRef = useRef<ProductVideo | null>(null);
  const onCancelEditRef = useRef(onCancelEdit);

  const selectedCategory = categories.find(category => category.id === categoryId);
  const activeDimensions = useMemo(
    () => dimensions.filter(dimension => dimension.options.length > 0),
    [dimensions],
  );

  const existingGroups = useMemo(() => {
    const byGroup = new Map<string, ProductOption[]>();
    for (const product of products) {
      if (!product.group_id) continue;
      const list = byGroup.get(product.group_id) || [];
      list.push(product);
      byGroup.set(product.group_id, list);
    }

    const query = groupSearch.trim().toLocaleLowerCase();
    const groups: ExistingProductGroup[] = [];
    for (const [id, members] of byGroup.entries()) {
      if (members.length < 2) continue;
      const label =
        members.find(member => member.group_label?.trim())?.group_label?.trim()
        || members[0]?.titulo
        || 'Grupo';
      if (query) {
        const matches = members.some(member =>
          member.titulo.toLocaleLowerCase().includes(query)
          || (member.group_label || '').toLocaleLowerCase().includes(query)
        ) || label.toLocaleLowerCase().includes(query);
        if (!matches) continue;
      }
      groups.push({ id, label, members });
    }
    return groups;
  }, [products, groupSearch]);

  const groupCandidateProducts = useMemo(() => {
    const query = groupSearch.trim().toLocaleLowerCase();
    return products
      .filter(product => product.id !== editingProductId)
      .filter(product => !product.group_id)
      .filter(product => !groupMemberIds.includes(product.id))
      .filter(product => !query || product.titulo.toLocaleLowerCase().includes(query))
      .slice(0, 12);
  }, [products, editingProductId, groupMemberIds, groupSearch]);

  const selectedGroupMembers = useMemo(
    () => groupMemberIds
      .map(id => products.find(product => product.id === id))
      .filter((product): product is ProductOption => Boolean(product)),
    [groupMemberIds, products],
  );

  function joinExistingGroup(group: ExistingProductGroup) {
    const memberIds = group.members
      .map(member => member.id)
      .filter(id => id !== editingProductId);
    setSelectedGroupId(group.id);
    setGroupMemberIds(memberIds);
    setGroupSearch('');
  }

  function clearGroupSelection() {
    setSelectedGroupId(null);
    setGroupMemberIds([]);
  }

  async function fetchCategories() {
    const response = await fetch(`${apiBaseUrl}/api/categories`);
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Falha ao carregar categorias.');
    setCategories(result.data || []);
    setCategoriesError('');
    return result.data as CatalogCategory[];
  }

  useEffect(() => {
    fetchCategories().catch(error => {
      console.error('Erro ao carregar categorias:', error);
      setCategoriesError('Não foi possível carregar as categorias dinâmicas.');
    });
  }, [apiBaseUrl]);

  useEffect(() => {
    galleryRef.current = gallery;
  }, [gallery]);

  useEffect(() => {
    videoRef.current = video;
  }, [video]);

  useEffect(() => {
    reelVideoRef.current = reelVideo;
  }, [reelVideo]);

  useEffect(() => {
    onCancelEditRef.current = onCancelEdit;
  }, [onCancelEdit]);

  useEffect(() => () => {
    galleryRef.current.forEach(image => {
      if (image.kind === 'new') URL.revokeObjectURL(image.url);
    });
    if (videoRef.current?.kind === 'new') URL.revokeObjectURL(videoRef.current.url);
    if (reelVideoRef.current?.kind === 'new') URL.revokeObjectURL(reelVideoRef.current.url);
  }, []);

  useEffect(() => {
    if (!editingProductId) return;
    let cancelled = false;
    setLoadingDetail(true);
    fetch(`${apiBaseUrl}/api/products/${editingProductId}?include_inactive=true`)
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Falha ao carregar produto.');
        if (!cancelled) populateForEdit(result.data as EnrichedProduct);
      })
      .catch(error => {
        if (!cancelled) {
          console.error('Erro ao carregar produto:', error);
          alert(error instanceof Error ? error.message : 'Erro ao carregar produto.');
          onCancelEditRef.current();
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, editingProductId]);

  useEffect(() => {
    setVariants(current => reconcileVariants(activeDimensions, current, values.title, {
      preco: values.price,
      preco_gpay: values.gpay,
      stock: values.stock,
    }));
  }, [activeDimensions, values.title, values.price, values.gpay, values.stock]);

  useEffect(() => {
    if (!selectedCategory) return;
    setDimensions(current => {
      const existingIds = new Set(current.map(item => item.attribute_id));
      const missing = selectedCategory.attributes.variant
        .filter(attribute => !existingIds.has(attribute.id))
        .map(attribute => ({
          attribute_id: attribute.id,
          key: attribute.key,
          label: attribute.label,
          options: [...(attribute.options || [])],
        }));
      return missing.length ? [...current, ...missing] : current;
    });
  }, [selectedCategory]);

  function releaseNewMedia() {
    galleryRef.current.forEach(image => {
      if (image.kind === 'new') URL.revokeObjectURL(image.url);
    });
    if (videoRef.current?.kind === 'new') URL.revokeObjectURL(videoRef.current.url);
    if (reelVideoRef.current?.kind === 'new') URL.revokeObjectURL(reelVideoRef.current.url);
  }

  function resetForm(notifyCancel = false) {
    releaseNewMedia();
    setValues(emptyValues);
    setCategoryId('');
    setStoreId('');
    setGroupLabel('');
    setGroupMemberIds([]);
    setSelectedGroupId(null);
    setGroupSearch('');
    setSpecValues({});
    setDimensions([]);
    setVariants([]);
    setOptionDrafts({});
    setGallery([]);
    setVideo(null);
    setReelVideo(null);
    setReelCaption('');
    setReelVisible(true);
    if (notifyCancel) onCancelEdit();
  }

  function populateForEdit(product: EnrichedProduct) {
    releaseNewMedia();
    setValues({
      title: product.titulo || '',
      marca: product.marca || '',
      searchTags: Array.isArray(product.search_tags) ? product.search_tags.join(', ') : '',
      description: product.descricao || product.description || '',
      garantia: product.garantia || '',
      deliveryFee:
        product.delivery_fee === null || product.delivery_fee === undefined
          ? '1500'
          : String(product.delivery_fee),
      deliveryTime: product.delivery_time || '',
      price: String(product.preco ?? ''),
      gpay: String(product.preco_gpay ?? ''),
      stock: String(product.stock ?? ''),
    });
    setCategoryId(product.category_id || '');
    setStoreId(product.store_id || '');
    setGroupLabel(product.group_label || product.group?.label || '');
    const siblingIds = (product.group?.members || [])
      .map(member => member.id)
      .filter(id => id !== product.id);
    setGroupMemberIds(siblingIds);
    setSelectedGroupId(product.group_id || product.group?.id || null);
    setGroupSearch('');
    setSpecValues(Object.fromEntries(
      (product.specifications || []).map(spec => [spec.attribute_id, spec.value || '']),
    ));
    const loadedDimensions = (product.variants?.dimensions || []).map(dimension => ({
      attribute_id: dimension.attribute_id,
      key: dimension.key,
      label: dimension.label,
      options: [...dimension.options],
    }));
    setDimensions(loadedDimensions);
    setVariants((product.variants?.combinations || [])
      .filter(variant => !('legacy' in variant))
      .map(variant => ({
        ...variant,
        preco: String(variant.preco),
        preco_gpay: String(variant.preco_gpay),
        stock: String(variant.stock),
        imageKey: variant.image_url ? `existing:${variant.image_url}` : undefined,
      })));
    setGallery((product.images || product.image_urls || []).map(url => ({
      key: `existing:${url}`,
      kind: 'existing' as const,
      url,
    })));
    const existingVideo = (product.video_urls || []).find(Boolean);
    setVideo(existingVideo ? { kind: 'existing', url: existingVideo } : null);
    setReelVideo(product.reel?.video_url ? { kind: 'existing', url: product.reel.video_url } : null);
    setReelCaption(product.reel?.caption || '');
    setReelVisible(product.reel?.visible !== false);
  }

  function handleCategoryChange(nextId: string) {
    setCategoryId(nextId);
    const category = categories.find(item => item.id === nextId);
    setSpecValues({});
    setVariants([]);
    setDimensions((category?.attributes.variant || []).map(attribute => ({
      attribute_id: attribute.id,
      key: attribute.key,
      label: attribute.label,
      options: [...(attribute.options || [])],
    })));
  }

  function updateDimensionOptions(attributeId: string | null, options: string[]) {
    setDimensions(current => current.map(dimension =>
      dimension.attribute_id === attributeId ? { ...dimension, options } : dimension
    ));
  }

  function addDimensionOption(dimension: ProductDimension) {
    const draft = (optionDrafts[dimension.key] || '').trim();
    if (!draft) return;
    if (dimension.options.some(option => option.toLocaleLowerCase() === draft.toLocaleLowerCase())) {
      alert(`A opção "${draft}" já existe em ${dimension.label}.`);
      return;
    }
    updateDimensionOptions(dimension.attribute_id, [...dimension.options, draft]);
    setOptionDrafts(current => ({ ...current, [dimension.key]: '' }));
  }

  async function addCategoryField(kind: 'spec' | 'variant') {
    if (!categoryId) {
      alert('Selecione uma categoria primeiro.');
      return;
    }
    const label = window
      .prompt(
        kind === 'spec'
          ? 'Nome do novo campo de especificação (ex: Peso, Garantia):'
          : 'Nome da nova opção/variação (ex: Cor, Tamanho):',
      )
      ?.trim();
    if (!label) return;

    setAddingField(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/categories/${categoryId}/attributes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, kind, input_type: 'text' }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Não foi possível adicionar o campo.');
      }
      await fetchCategories();
      if (kind === 'variant' && result.data) {
        const attr = result.data as { id: string; key: string; label: string; options?: string[] };
        setDimensions(current => {
          if (current.some(item => item.attribute_id === attr.id)) return current;
          return [
            ...current,
            {
              attribute_id: attr.id,
              key: attr.key,
              label: attr.label,
              options: [...(attr.options || [])],
            },
          ];
        });
      }
    } catch (error) {
      console.error('Erro ao adicionar campo:', error);
      alert(error instanceof Error ? error.message : 'Erro ao adicionar campo.');
    } finally {
      setAddingField(false);
    }
  }

  function handleImages(files: FileList | null) {
    if (!files) return;
    const slots = 8 - gallery.length;
    if (files.length > slots) alert('É permitido manter no máximo 8 imagens.');
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const additions: GalleryImage[] = [];
    Array.from(files).slice(0, slots).forEach(file => {
      if (!allowed.has(file.type)) {
        alert(`${file.name}: use JPEG, PNG ou WebP.`);
      } else if (file.size > 5 * 1024 * 1024) {
        alert(`${file.name}: a imagem deve ter no máximo 5 MB.`);
      } else {
        additions.push({
          key: `new:${crypto.randomUUID()}`,
          kind: 'new',
          file,
          url: URL.createObjectURL(file),
        });
      }
    });
    setGallery(current => [...current, ...additions]);
  }

  async function pickMediaVideo(
    files: FileList | null,
    kind: 'product' | 'reel',
  ) {
    const file = files?.[0];
    if (!file) return;
    const maxBytes = kind === 'reel' ? REEL_MAX_BYTES : VIDEO_MAX_BYTES;
    const maxSeconds = kind === 'reel' ? REEL_MAX_SECONDS : VIDEO_MAX_SECONDS;
    if (!VIDEO_MIME.has(file.type)) {
      alert(`${file.name}: use MP4, WebM ou MOV.`);
      return;
    }
    if (file.size > maxBytes) {
      alert(`${file.name}: o ${kind === 'reel' ? 'Reel' : 'vídeo'} deve ter no máximo ${kind === 'reel' ? '10' : '12'} MB.`);
      return;
    }
    try {
      const duration = await readVideoDuration(file);
      if (duration > maxSeconds) {
        alert(kind === 'reel'
          ? 'O Reel deve ter no máximo 30 segundos.'
          : 'O vídeo do produto deve ter no máximo 30 segundos.');
        return;
      }
    } catch {
      alert('Não foi possível ler a duração do vídeo.');
      return;
    }
    const next = {
      kind: 'new' as const,
      file,
      url: URL.createObjectURL(file),
    };
    if (kind === 'reel') {
      if (reelVideoRef.current?.kind === 'new') URL.revokeObjectURL(reelVideoRef.current.url);
      setReelVideo(next);
      return;
    }
    if (videoRef.current?.kind === 'new') URL.revokeObjectURL(videoRef.current.url);
    setVideo(next);
  }

  function removeVideo() {
    if (videoRef.current?.kind === 'new') URL.revokeObjectURL(videoRef.current.url);
    setVideo(null);
  }

  function removeReelVideo() {
    if (reelVideoRef.current?.kind === 'new') URL.revokeObjectURL(reelVideoRef.current.url);
    setReelVideo(null);
  }

  function removeImage(index: number) {
    setGallery(current => {
      const removed = current[index];
      if (removed.kind === 'new') URL.revokeObjectURL(removed.url);
      setVariants(rows => rows.map(row => row.imageKey === removed.key ? { ...row, imageKey: undefined } : row));
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  }

  function moveImage(index: number, direction: -1 | 1) {
    setGallery(current => {
      const target = index + direction;
      if (target < 0 || target >= current.length || current[target].kind !== current[index].kind) return current;
      const reordered = [...current];
      [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
      return reordered;
    });
  }

  function validate(): string | null {
    // Obrigatórios: nome, preço normal, preço GCoin e descrição
    if (!values.title.trim() || values.price === '' || values.gpay === '') {
      return 'Informe o nome e os dois preços do produto.';
    }
    if (!values.description.trim()) {
      return 'A descrição do produto é obrigatória.';
    }
    if ([values.price, values.gpay].some(value => !Number.isFinite(Number(value)) || Number(value) < 0)) {
      return 'Preço normal e preço GCoin devem ser números não negativos.';
    }
    if (values.stock !== '') {
      if (!Number.isFinite(Number(values.stock)) || Number(values.stock) < 0) {
        return 'O stock deve ser um número não negativo.';
      }
      if (!Number.isInteger(Number(values.stock))) return 'O stock deve ser um número inteiro.';
    }
    if (
      values.deliveryFee === ''
      || !Number.isFinite(Number(values.deliveryFee))
      || Number(values.deliveryFee) < 0
    ) {
      return 'A taxa de entrega deve ser um número ≥ 0 (use 0 para grátis).';
    }
    // Variantes só são validadas se o admin as tiver preenchido (opcional)
    if (variants.length) {
      const normalizedSkus = variants.map(variant => variant.sku.trim().toLocaleLowerCase());
      if (normalizedSkus.some(sku => !sku)) return 'Todas as combinações precisam de SKU.';
      if (new Set(normalizedSkus).size !== normalizedSkus.length) return 'Cada combinação deve ter um SKU único.';
      for (const variant of variants) {
        if ([variant.preco, variant.preco_gpay, variant.stock].some(value =>
          value === '' || !Number.isFinite(Number(value)) || Number(value) < 0
        )) return `Revise preços e stock da combinação ${variant.sku || 'sem SKU'}.`;
        if (!Number.isInteger(Number(variant.stock))) return `O stock de ${variant.sku} deve ser inteiro.`;
      }
    }
    return null;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setStatusMsg(null);
    const validationError = validate();
    if (validationError) {
      setStatusMsg({ type: 'error', text: validationError });
      return;
    }

    const formData = new FormData();
    formData.append('titulo', values.title.trim());
    formData.append('marca', values.marca.trim());
    formData.append('search_tags', values.searchTags);
    formData.append('descricao', values.description.trim());
    formData.append('garantia', values.garantia.trim());
    formData.append('delivery_fee', values.deliveryFee.trim() || '0');
    formData.append('delivery_time', values.deliveryTime.trim());
    formData.append('preco', values.price);
    formData.append('preco_gpay', values.gpay);
    formData.append('stock', values.stock || '0');
    if (categoryId) formData.append('category_id', categoryId);
    if (storeId) formData.append('store_id', storeId);
    formData.append('group_label', groupLabel.trim());
    formData.append('group_product_ids', JSON.stringify(groupMemberIds));

    const newImages = gallery.filter((image): image is Extract<GalleryImage, { kind: 'new' }> => image.kind === 'new');
    newImages.forEach(image => formData.append('images', image.file));
    if (editingProductId) {
      formData.append('kept_image_urls', JSON.stringify(
        gallery.filter(image => image.kind === 'existing').map(image => image.url),
      ));
    }
    if (video?.kind === 'new') formData.append('videos', video.file);
    if (editingProductId) {
      formData.append('kept_video_urls', JSON.stringify(video?.kind === 'existing' ? [video.url] : []));
    }
    if (reelVideo?.kind === 'new') formData.append('reel', reelVideo.file);
    formData.append('kept_reel_url', reelVideo?.kind === 'existing' ? reelVideo.url : '');
    formData.append('reel_caption', reelCaption.trim());
    formData.append('reel_visible', reelVisible ? 'true' : 'false');

    if (selectedCategory) {
      // Só grava especificações preenchidas — campos vazios não aparecem no app
      formData.append(
        'specs',
        JSON.stringify(
          selectedCategory.attributes.spec
            .map(attribute => ({
              attribute_id: attribute.id,
              key: attribute.key,
              label: attribute.label,
              value: (specValues[attribute.id] || '').trim(),
            }))
            .filter(spec => spec.value.length > 0),
        ),
      );
      formData.append('dimensions', JSON.stringify(activeDimensions));
      formData.append('variants', JSON.stringify(variants.map((variant, index) => {
        const image = gallery.find(item => item.key === variant.imageKey);
        const newImageIndex = image?.kind === 'new'
          ? newImages.findIndex(item => item.key === image.key)
          : undefined;
        return {
          ...(variant.id ? { id: variant.id } : {}),
          sku: variant.sku.trim(),
          option_values: variant.option_values,
          preco: Number(variant.preco),
          preco_gpay: Number(variant.preco_gpay),
          stock: Number(variant.stock),
          ...(image?.kind === 'existing' ? { image_url: image.url } : {}),
          ...(newImageIndex !== undefined && newImageIndex >= 0 ? { image_index: newImageIndex } : {}),
          is_default: index === 0,
        };
      })));
    }

    setSaving(true);
    setStatusMsg({ type: 'info', text: `A guardar em ${apiBaseUrl}...` });
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      const url = editingProductId
        ? `${apiBaseUrl}/api/products/${editingProductId}`
        : `${apiBaseUrl}/api/products`;
      const response = await fetch(url, {
        method: editingProductId ? 'PATCH' : 'POST',
        body: formData,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      const rawText = await response.text();
      let result: { success?: boolean; message?: string; detail?: string; data?: any } = {};
      try {
        result = JSON.parse(rawText);
      } catch {
        throw new Error(
          rawText.trimStart().startsWith('<')
            ? `O servidor devolveu HTML (${response.status}). Use o admin em http://localhost:5174 e confirme o backend em ${apiBaseUrl}.`
            : `Resposta inválida (${response.status}). Backend ativo em ${apiBaseUrl}?`,
        );
      }

      if (!response.ok || !result.success) {
        throw new Error(result.detail || result.message || `Erro ${response.status} ao guardar produto.`);
      }

      const saved = result.data as ProductOption | undefined;
      setStatusMsg({
        type: 'ok',
        text: editingProductId
          ? `Guardado com sucesso: “${saved?.titulo || values.title}”`
          : `Produto publicado: “${saved?.titulo || values.title}”`,
      });
      resetForm();
      onSaved(saved);
    } catch (error) {
      console.error('Erro ao salvar produto:', error);
      const raw = error instanceof Error ? error.message : '';
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'Tempo esgotado. Verifique se o backend está a correr (porta 3001).'
        : /failed to fetch|fetch failed|networkerror|load failed/i.test(raw)
          ? `Não foi possível contactar ${apiBaseUrl}. Confirme o backend na porta 3001 (use http://127.0.0.1:3001 se localhost falhar).`
          : (raw || 'Erro ao salvar produto.');
      setStatusMsg({ type: 'error', text: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="catalog-form">
      <div className="catalog-title-row">
        <h3><PlusCircle size={18} /> {editingProductId ? 'Editar Produto do Catálogo' : 'Lançar Novo Produto no Catálogo'}</h3>
        {editingProductId && (
          <button type="button" className="catalog-secondary-button" onClick={() => resetForm(true)}>
            Cancelar edição
          </button>
        )}
      </div>

      <p style={{ margin: '0 0 12px', fontSize: 12, color: '#0284c7', fontWeight: 700 }}>
        API: {apiBaseUrl || '(proxy local → :3001)'}
      </p>

      {statusMsg ? (
        <div
          role="status"
          style={{
            marginBottom: 14,
            padding: '12px 14px',
            borderRadius: 12,
            fontWeight: 700,
            fontSize: 14,
            background:
              statusMsg.type === 'ok' ? '#ecfdf5'
                : statusMsg.type === 'error' ? '#fef2f2'
                  : '#eff6ff',
            color:
              statusMsg.type === 'ok' ? '#047857'
                : statusMsg.type === 'error' ? '#b91c1c'
                  : '#1d4ed8',
            border: `1px solid ${
              statusMsg.type === 'ok' ? '#a7f3d0'
                : statusMsg.type === 'error' ? '#fecaca'
                  : '#bfdbfe'
            }`,
          }}
        >
          {statusMsg.text}
        </div>
      ) : null}

      {editingProductId ? (
        <div className="catalog-form-actions" style={{ marginBottom: 16, position: 'sticky', top: 12, zIndex: 5, background: '#fff', padding: '10px 0' }}>
          <button type="submit" className="catalog-submit" disabled={saving || loadingDetail}>
            {saving ? 'A guardar...' : 'Atualizar Produto'}
          </button>
          <button type="button" className="catalog-secondary-button" onClick={() => resetForm(true)}>Cancelar</button>
        </div>
      ) : null}

      {loadingDetail ? <div className="catalog-loading">A carregar dados completos do produto...</div> : (
        <>
          <section className="catalog-section">
            <h4>1. Informações principais</h4>
            <div className="catalog-grid">
              <label>Nome do Produto *
                <input placeholder="Ex: iPhone 15 Pro Max" value={values.title}
                  onChange={event => setValues(current => ({ ...current, title: event.target.value }))} />
              </label>
              <label>Marca
                <input placeholder="Ex: Apple, Samsung, Nike"
                  value={values.marca}
                  onChange={event => setValues(current => ({ ...current, marca: event.target.value }))} />
              </label>
              <label className="catalog-span-full">Tags de pesquisa
                <input
                  placeholder="Digite palavras-chave que os clientes podem usar para encontrar este produto"
                  value={values.searchTags}
                  onChange={event => setValues(current => ({ ...current, searchTags: event.target.value }))}
                />
                <small className="catalog-help">
                  Adicione palavras que os clientes podem pesquisar para encontrar este produto. Separe por vírgulas. Ex: zara, perfume, red vanilla, fragrância, feminino
                </small>
              </label>
              <label>Categoria
                <select value={categoryId} onChange={event => handleCategoryChange(event.target.value)}>
                  <option value="">Sem categoria dinâmica</option>
                  {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
                {categoriesError && <small className="catalog-error">{categoriesError}</small>}
              </label>
              <label>Loja (opcional)
                <select value={storeId} onChange={event => setStoreId(event.target.value)}>
                  <option value="">Nenhuma loja vinculada</option>
                  {stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
                </select>
              </label>
              <label>Preço normal (CFA) *
                <input type="number" min="0" value={values.price}
                  onChange={event => setValues(current => ({ ...current, price: event.target.value }))} />
              </label>
              <label>Preço GCoin / GPay *
                <input type="number" min="0" value={values.gpay}
                  onChange={event => setValues(current => ({ ...current, gpay: event.target.value }))} />
              </label>
              <label>Stock total
                <input type="number" min="0" step="1" value={values.stock}
                  onChange={event => setValues(current => ({ ...current, stock: event.target.value }))} />
              </label>
              <label>Taxa de entrega (CFA)
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="0 = grátis"
                  value={values.deliveryFee}
                  onChange={event => setValues(current => ({ ...current, deliveryFee: event.target.value }))}
                />
                <small className="catalog-help">0 = entrega grátis. Valor cobrado no checkout se o cliente escolher entrega.</small>
              </label>
              <label>Tempo de entrega
                <input
                  placeholder="Ex: 1–2 horas · 30–60 min"
                  value={values.deliveryTime}
                  onChange={event => setValues(current => ({ ...current, deliveryTime: event.target.value }))}
                />
              </label>
              <label className="catalog-span-full">Descrição *
                <textarea
                  rows={4}
                  placeholder="Descreva o produto, estado, conteúdo da embalagem e outras informações importantes."
                  value={values.description}
                  onChange={event => setValues(current => ({ ...current, description: event.target.value }))}
                />
              </label>
              <label className="catalog-span-full">Garantia & Condições
                <textarea
                  rows={3}
                  placeholder="Ex: Garantia de 12 meses. Trocas em 7 dias com embalagem intacta."
                  value={values.garantia}
                  onChange={event => setValues(current => ({ ...current, garantia: event.target.value }))}
                />
              </label>
            </div>
          </section>

          <section className="catalog-section">
            <h4>Grupo de produtos (mesmo item, versões diferentes)</h4>
            <p className="catalog-help">
              Escolha um grupo já existente com um clique, ou junte produtos soltos para criar um novo.
              No app aparecem miniaturas; ao tocar, mudam as fotos e as informações.
            </p>
            <div className="catalog-grid">
              <label>Rótulo desta versão no grupo
                <input
                  placeholder="Ex: branco, violeta · 42 · 128GB"
                  value={groupLabel}
                  onChange={event => setGroupLabel(event.target.value)}
                />
              </label>
              <label className="catalog-span-full">Pesquisar grupos ou produtos
                <input
                  placeholder="Pesquisar por nome..."
                  value={groupSearch}
                  onChange={event => setGroupSearch(event.target.value)}
                />
              </label>
            </div>

            {existingGroups.length > 0 && (
              <div className="existing-groups-block">
                <div className="existing-groups-heading">
                  <strong>Grupos já criados</strong>
                  {selectedGroupId && (
                    <button type="button" className="catalog-secondary-button" onClick={clearGroupSelection}>
                      Limpar seleção
                    </button>
                  )}
                </div>
                <div className="existing-groups-list">
                  {existingGroups.map(group => {
                    const selected = selectedGroupId === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        className={`existing-group-card${selected ? ' is-selected' : ''}`}
                        onClick={() => joinExistingGroup(group)}
                      >
                        <div className="existing-group-thumbs">
                          {group.members.slice(0, 4).map(member => (
                            <img
                              key={member.id}
                              src={member.image_urls?.[0] || member.image_url || ''}
                              alt=""
                            />
                          ))}
                        </div>
                        <div className="existing-group-meta">
                          <span className="existing-group-title">{group.label}</span>
                          <span className="existing-group-count">{group.members.length} versões</span>
                        </div>
                        {selected ? <span className="existing-group-badge">Selecionado</span> : <Plus size={15} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedGroupMembers.length > 0 && (
              <div className="group-member-list">
                {selectedGroupMembers.map(member => (
                  <div key={member.id} className="group-member-chip">
                    <img
                      src={member.image_urls?.[0] || member.image_url || ''}
                      alt=""
                    />
                    <span>{member.titulo}</span>
                    <button
                      type="button"
                      aria-label={`Remover ${member.titulo} do grupo`}
                      onClick={() => {
                        setSelectedGroupId(null);
                        setGroupMemberIds(current => current.filter(id => id !== member.id));
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="existing-groups-heading" style={{ marginTop: 14 }}>
              <strong>Produtos sem grupo</strong>
            </div>
            {groupCandidateProducts.length > 0 ? (
              <div className="group-picker-list">
                {groupCandidateProducts.map(product => (
                  <button
                    key={product.id}
                    type="button"
                    className="group-picker-item"
                    onClick={() => {
                      setSelectedGroupId(null);
                      setGroupMemberIds(current => [...current, product.id]);
                      setGroupSearch('');
                    }}
                  >
                    <img
                      src={product.image_urls?.[0] || product.image_url || ''}
                      alt=""
                    />
                    <span>{product.titulo}</span>
                    <Plus size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="catalog-help">
                {products.filter(product => !product.group_id && product.id !== editingProductId).length === 0
                  ? 'Não há produtos soltos. Clique num grupo acima para juntar este produto.'
                  : groupSearch.trim()
                    ? 'Nenhum produto solto encontrado com essa pesquisa.'
                    : groupMemberIds.length
                      ? 'Os produtos soltos elegíveis já foram adicionados.'
                      : 'Pesquise ou escolha produtos soltos para criar um grupo novo.'}
              </p>
            )}
          </section>

          {selectedCategory && (
            <section className="catalog-section">
              <div className="catalog-section-header">
                <h4>2. Especificações de {selectedCategory.name}</h4>
                <button
                  type="button"
                  className="catalog-secondary-button"
                  disabled={addingField}
                  onClick={() => void addCategoryField('spec')}
                >
                  <Plus size={15} /> Adicionar campo
                </button>
              </div>
              <p className="catalog-help">
                Preencha só o que quiser mostrar no app. Campos vazios não aparecem nos detalhes do produto.
              </p>
              {selectedCategory.attributes.spec.length > 0 ? (
                <div className="catalog-grid">
                  {selectedCategory.attributes.spec.map(attribute => (
                    <label key={attribute.id}>{attribute.label}
                      {attribute.input_type === 'select' ? (
                        <select value={specValues[attribute.id] || ''}
                          onChange={event => setSpecValues(current => ({ ...current, [attribute.id]: event.target.value }))}>
                          <option value="">Selecione</option>
                          {attribute.options.map(option => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input type={attribute.input_type === 'number' ? 'number' : 'text'}
                          value={specValues[attribute.id] || ''}
                          onChange={event => setSpecValues(current => ({ ...current, [attribute.id]: event.target.value }))} />
                      )}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="catalog-help">Ainda não há campos. Use “Adicionar campo” para criar um.</p>
              )}
            </section>
          )}

          {selectedCategory && (
            <section className="catalog-section">
              <div className="catalog-section-header">
                <h4>3. Opções e variações</h4>
                <button
                  type="button"
                  className="catalog-secondary-button"
                  disabled={addingField}
                  onClick={() => void addCategoryField('variant')}
                >
                  <Plus size={15} /> Adicionar campo
                </button>
              </div>
              <p className="catalog-help">Escolha os valores vendidos. As combinações serão geradas automaticamente.</p>
              {dimensions.length > 0 ? (
                <div className="dimension-list">
                  {dimensions.map(dimension => (
                    <div key={dimension.key} className="dimension-editor">
                      <strong>{dimension.label}</strong>
                      <div className="option-tags">
                        {dimension.options.map(option => (
                          <span key={option}>{option}
                            <button type="button" aria-label={`Remover ${option}`}
                              onClick={() => updateDimensionOptions(dimension.attribute_id, dimension.options.filter(item => item !== option))}>
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="option-add">
                        <input placeholder={`Adicionar ${dimension.label.toLocaleLowerCase()}`}
                          value={optionDrafts[dimension.key] || ''}
                          onChange={event => setOptionDrafts(current => ({ ...current, [dimension.key]: event.target.value }))}
                          onKeyDown={event => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              addDimensionOption(dimension);
                            }
                          }} />
                        <button type="button" onClick={() => addDimensionOption(dimension)}><Plus size={15} /> Adicionar</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="catalog-help">Ainda não há opções. Use “Adicionar campo” para criar uma variação (ex: Cor, Tamanho).</p>
              )}
            </section>
          )}

          <section className="catalog-section">
            <h4>{selectedCategory ? '4' : '2'}. Galeria do produto ({gallery.length}/8)</h4>
            <label className="catalog-file-picker">
              <ImagePlus size={20} /> Selecionar imagens JPEG, PNG ou WebP
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
                onChange={event => {
                  handleImages(event.target.files);
                  event.currentTarget.value = '';
                }} />
            </label>
            <small>Máximo de 8 imagens e 5 MB por arquivo. A primeira será a capa.</small>
            {gallery.length > 0 && (
              <div className="catalog-gallery">
                {gallery.map((image, index) => (
                  <div key={image.key} className="catalog-image-card">
                    <img src={image.url} alt={`Imagem ${index + 1}`} />
                    <span>{index === 0 ? 'Capa' : index + 1} · {image.kind === 'existing' ? 'Atual' : 'Nova'}</span>
                    <div>
                      <button type="button" title="Mover para a esquerda" onClick={() => moveImage(index, -1)}
                        disabled={index === 0 || gallery[index - 1]?.kind !== image.kind}><ChevronUp size={15} /></button>
                      <button type="button" title="Mover para a direita" onClick={() => moveImage(index, 1)}
                        disabled={index === gallery.length - 1 || gallery[index + 1]?.kind !== image.kind}><ChevronDown size={15} /></button>
                      <button type="button" title="Remover" className="danger" onClick={() => removeImage(index)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="catalog-section" id="adicionar-video">
            <h4>{selectedCategory ? '5' : '3'}. Adicionar vídeo ({video ? 1 : 0}/1)</h4>
            <p className="catalog-help">Vídeo da página do produto. Não aparece no feed de Reels.</p>
            <label className="catalog-file-picker">
              <Video size={20} /> {video ? 'Substituir vídeo' : 'Adicionar vídeo'} MP4, WebM ou MOV
              <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden
                onChange={event => {
                  void pickMediaVideo(event.target.files, 'product');
                  event.currentTarget.value = '';
                }} />
            </label>
            <small>Máximo de 30 segundos e 12 MB.</small>
            {video && (
              <div className="catalog-gallery">
                <div className="catalog-image-card catalog-video-card">
                  <video src={video.url} controls muted playsInline />
                  <span>{video.kind === 'existing' ? 'Atual' : 'Novo'}</span>
                  <div>
                    <button type="button" title="Remover" className="danger" onClick={removeVideo}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="catalog-section catalog-reel-section" id="colocar-reel">
            <h4>Colocar Reel sobre o produto</h4>
            <p className="catalog-help">
              Este vídeo vai para o carrossel de Reels, a grelha da home e o separador Vídeo da loja.
              É independente do vídeo da página do produto.
            </p>
            <label className="catalog-file-picker catalog-video-picker">
              <Clapperboard size={20} /> {reelVideo ? 'Substituir Reel' : 'Colocar Reel sobre o produto'}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden
                onChange={event => {
                  void pickMediaVideo(event.target.files, 'reel');
                  event.currentTarget.value = '';
                }} />
            </label>
            <small>Vídeo vertical, máximo de 30 segundos e 10 MB.</small>
            {reelVideo && (
              <div className="catalog-gallery">
                <div className="catalog-image-card catalog-video-card">
                  <video src={reelVideo.url} controls muted playsInline />
                  <span>{reelVideo.kind === 'existing' ? 'Reel atual' : 'Novo Reel'}</span>
                  <div>
                    <button type="button" title="Remover Reel" className="danger" onClick={removeReelVideo}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )}
            <label className="catalog-span-full" style={{ display: 'block', marginTop: 12 }}>
              Legenda do Reel
              <input
                placeholder="Texto que aparece no Reel (opcional)"
                value={reelCaption}
                onChange={event => setReelCaption(event.target.value)}
              />
            </label>
            <label className="catalog-check" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <input
                type="checkbox"
                checked={reelVisible}
                onChange={event => setReelVisible(event.target.checked)}
              />
              Mostrar este Reel no app
            </label>
          </section>

          {activeDimensions.length > 0 && (
            <section className="catalog-section">
              <h4>6. Matriz de combinações ({variants.length})</h4>
              <div className="variant-table-wrap">
                <table className="variant-table">
                  <thead><tr>
                    <th>Combinação</th><th>SKU</th><th>Preço normal</th><th>GCoin</th><th>Stock</th><th>Imagem</th>
                  </tr></thead>
                  <tbody>
                    {variants.map((variant, index) => (
                      <tr key={Object.entries(variant.option_values).map(([key, value]) => `${key}:${value}`).join('|')}>
                        <td>{activeDimensions.map(dimension => variant.option_values[dimension.key]).join(' / ')}</td>
                        <td><input value={variant.sku} onChange={event => setVariants(current =>
                          current.map((row, rowIndex) => rowIndex === index ? { ...row, sku: event.target.value, autoSku: false } : row)
                        )} /></td>
                        {(['preco', 'preco_gpay', 'stock'] as const).map(field => (
                          <td key={field}><input type="number" min="0" step={field === 'stock' ? '1' : 'any'}
                            value={variant[field]} onChange={event => setVariants(current =>
                              current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: event.target.value } : row)
                            )} /></td>
                        ))}
                        <td><select value={variant.imageKey || ''} onChange={event => setVariants(current =>
                          current.map((row, rowIndex) => rowIndex === index ? { ...row, imageKey: event.target.value || undefined } : row)
                        )}>
                          <option value="">Usar capa</option>
                          {gallery.map((image, imageIndex) => <option key={image.key} value={image.key}>Imagem {imageIndex + 1}</option>)}
                        </select></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="catalog-form-actions">
            <button type="submit" className="catalog-submit" disabled={saving}>
              {saving ? 'A guardar...' : editingProductId ? 'Atualizar Produto' : 'Publicar Produto na Nuvem'}
            </button>
            {editingProductId && <button type="button" className="catalog-secondary-button" onClick={() => resetForm(true)}>Cancelar</button>}
          </div>
        </>
      )}
    </form>
  );
}
