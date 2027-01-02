export type CatalogueImportRow = {
  name: string;
  category: string;
  description: string;
  image_url: string;
  price_ugx: number;
  compare_at_price_ugx: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_featured: boolean;
  manufacturer: string;
  ingredients: string;
  usage_instructions: string;
  suitability_notes: string;
  information_source: string;
  expected_timeframe: string;
  timeframe_source: string;
  categoryId?: string | null;
  errors: string[];
};

const headers = [
  'name', 'category', 'description', 'image_url', 'price_ugx', 'compare_at_price_ugx',
  'stock_quantity', 'is_active', 'is_featured', 'manufacturer', 'ingredients',
  'usage_instructions', 'suitability_notes', 'information_source',
] as const;
const optionalHeaders = ['expected_timeframe', 'timeframe_source'] as const;

function parseCsvRecords(source: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  const input = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.length === 0) quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((value) => value.trim())) records.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) throw new Error('Unclosed quoted CSV field.');
  row.push(field);
  if (row.some((value) => value.trim())) records.push(row);
  return records;
}

const integer = (value: string, fallback?: number): number | null => {
  if (!value.trim() && fallback !== undefined) return fallback;
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value.trim());
  return Number.isSafeInteger(number) ? number : null;
};
const boolean = (value: string, fallback: boolean): boolean | null => {
  if (!value.trim()) return fallback;
  if (/^(true|yes|1)$/i.test(value.trim())) return true;
  if (/^(false|no|0)$/i.test(value.trim())) return false;
  return null;
};

export function parseCatalogueCsv(source: string): CatalogueImportRow[] {
  const records = parseCsvRecords(source);
  if (!records.length) return [];
  const actualHeaders = records[0].map((value) => value.trim().toLowerCase());
  if (headers.some((header) => !actualHeaders.includes(header))) {
    throw new Error('CSV is missing one or more required template columns.');
  }
  const indexes = new Map(actualHeaders.map((header, index) => [header, index]));
  return records.slice(1).map((record) => {
    const get = (key: typeof headers[number] | typeof optionalHeaders[number]) => { const index = indexes.get(key); return index === undefined ? '' : record[index]?.trim() ?? ''; };
    const price = integer(get('price_ugx'));
    const compareAtRaw = get('compare_at_price_ugx');
    const compareAt = compareAtRaw ? integer(compareAtRaw) : null;
    const stock = integer(get('stock_quantity'), 0);
    const active = boolean(get('is_active'), true);
    const featured = boolean(get('is_featured'), false);
    const image = get('image_url');
    const errors: string[] = [];
    if (!get('name')) errors.push('Product name is required.');
    if (price === null) errors.push('Price must be a whole number in UGX.');
    if (compareAtRaw && compareAt === null) errors.push('Original price must be a whole number.');
    if (compareAt !== null && price !== null && compareAt <= price) errors.push('Original price must be greater than sale price.');
    if (stock === null) errors.push('Stock must be a whole number of zero or more.');
    if (active === null) errors.push('Visible must be true or false.');
    if (featured === null) errors.push('Featured must be true or false.');
    if (image && !/^https:\/\//i.test(image)) errors.push('Image URL must use HTTPS.');
    return {
      name: get('name'), category: get('category'), description: get('description'), image_url: image,
      price_ugx: price ?? 0, compare_at_price_ugx: compareAt, stock_quantity: stock ?? 0,
      is_active: active ?? true, is_featured: featured ?? false,
      manufacturer: get('manufacturer'), ingredients: get('ingredients'),
      usage_instructions: get('usage_instructions'), suitability_notes: get('suitability_notes'),
      information_source: get('information_source'), expected_timeframe: get('expected_timeframe'),
      timeframe_source: get('timeframe_source'), errors,
    };
  });
}
