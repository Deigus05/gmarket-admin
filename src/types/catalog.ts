export interface CategoryAttribute {
  id: string;
  category_id: string;
  key: string;
  label: string;
  kind: 'variant' | 'spec';
  input_type: 'text' | 'number' | 'select';
  required: boolean;
  options: string[];
  sort_order: number;
}

export interface CatalogCategory {
  id: string;
  slug: string;
  name: string;
  attributes: {
    variant: CategoryAttribute[];
    spec: CategoryAttribute[];
  };
}

export interface ProductDimension {
  attribute_id: string | null;
  key: string;
  label: string;
  options: string[];
}

export interface ProductVariant {
  id?: string;
  sku: string;
  option_values: Record<string, string>;
  preco: number | string;
  preco_gpay: number | string;
  stock: number | string;
  image_index?: number;
  image_url?: string;
  is_default: boolean;
  imageKey?: string;
  autoSku?: boolean;
}

export interface EnrichedProduct {
  id: string;
  titulo: string;
  preco: number;
  preco_gpay: number;
  stock: number;
  marca?: string | null;
  search_tags?: string[] | null;
  descricao?: string | null;
  description?: string | null;
  garantia?: string | null;
  delivery_fee?: number | null;
  delivery_time?: string | null;
  category_id?: string | null;
  store_id?: string | null;
  group_id?: string | null;
  group_label?: string | null;
  images?: string[];
  image_urls?: string[];
  video_urls?: string[];
  reel?: {
    id?: string;
    caption?: string | null;
    visible?: boolean;
    video_url?: string;
    thumbnail_url?: string | null;
  } | null;
  specifications?: Array<{
    attribute_id: string;
    key?: string;
    label?: string;
    value: string;
  }>;
  variants?: {
    dimensions?: ProductDimension[];
    combinations?: ProductVariant[];
  };
  group?: {
    id: string;
    label: string | null;
    members: Array<{
      id: string;
      titulo: string;
      image_url: string | null;
      group_label: string;
      preco: number;
      stock: number;
    }>;
  } | null;
}

export type GalleryImage =
  | { key: string; kind: 'existing'; url: string }
  | { key: string; kind: 'new'; file: File; url: string };

export type ProductVideo =
  | { kind: 'existing'; url: string }
  | { kind: 'new'; file: File; url: string };
