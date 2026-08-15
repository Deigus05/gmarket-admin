import type { ProductDimension, ProductVariant } from '../types/catalog';

export function combinationKey(values: Record<string, string>, dimensions: ProductDimension[]) {
  return dimensions.map(dimension => `${dimension.key}:${values[dimension.key] || ''}`).join('|');
}

export function createSkuSuggestion(title: string, values: Record<string, string>) {
  const parts = [title, ...Object.values(values)]
    .map(value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .map(value => value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, ''))
    .filter(Boolean);
  return parts.join('-').slice(0, 64) || 'PRODUTO';
}

export function cartesianValues(dimensions: ProductDimension[]): Record<string, string>[] {
  return dimensions.reduce<Record<string, string>[]>(
    (rows, dimension) => rows.flatMap(row =>
      dimension.options.map(option => ({ ...row, [dimension.key]: option }))
    ),
    [{}],
  );
}

export function reconcileVariants(
  dimensions: ProductDimension[],
  current: ProductVariant[],
  title: string,
  defaults: Pick<ProductVariant, 'preco' | 'preco_gpay' | 'stock'>,
) {
  if (!dimensions.length || dimensions.some(dimension => !dimension.options.length)) return [];
  const previous = new Map(current.map(variant => [combinationKey(variant.option_values, dimensions), variant]));
  return cartesianValues(dimensions).map((optionValues, index) => {
    const existing = previous.get(combinationKey(optionValues, dimensions));
    if (existing) {
      return existing.autoSku
        ? { ...existing, sku: createSkuSuggestion(title, optionValues) }
        : existing;
    }
    return {
      sku: createSkuSuggestion(title, optionValues),
      option_values: optionValues,
      preco: defaults.preco,
      preco_gpay: defaults.preco_gpay,
      stock: defaults.stock,
      is_default: index === 0,
      autoSku: true,
    };
  });
}
