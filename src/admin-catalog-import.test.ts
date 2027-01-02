import { describe, expect, it } from 'vitest';
import { parseCatalogueCsv } from './admin-catalog-import';

const header = 'name,category,description,image_url,price_ugx,compare_at_price_ugx,stock_quantity,is_active,is_featured,manufacturer,ingredients,usage_instructions,suitability_notes,information_source';

describe('parseCatalogueCsv', () => {
  it('parses quoted commas and multiline fields', () => {
    const rows = parseCatalogueCsv(`${header}\n"Glow, serum",Skincare,"Line one\nLine two",https://example.com/a.jpg,25000,,3,true,false,Brand,,,,Label`);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Glow, serum');
    expect(rows[0].description).toBe('Line one\nLine two');
    expect(rows[0].errors).toEqual([]);
  });

  it('reports invalid prices, stock, booleans and non-HTTPS images', () => {
    const rows = parseCatalogueCsv(`${header}\nItem,Skincare,Desc,http://example.com/a.jpg,12.5,,-1,maybe,nope,,,,,`);
    expect(rows[0].errors).toHaveLength(5);
  });

  it('requires all template columns', () => {
    expect(() => parseCatalogueCsv('name,price_ugx\nItem,100')).toThrow(/missing/i);
  });

  it('accepts optional timeframe columns and preserves legacy CSV templates', () => {
    const timeframeHeader = `${header},expected_timeframe,timeframe_source`;
    const timeframeRow = ['Item', '', '', '', '100', '', '', '', '', '', '', '', '', '', 'Several weeks when stated by manufacturer', 'Official product leaflet'].join(',');
    const rows = parseCatalogueCsv(`${timeframeHeader}\n${timeframeRow}`);
    expect(rows[0]).toMatchObject({ expected_timeframe: 'Several weeks when stated by manufacturer', timeframe_source: 'Official product leaflet' });
    const legacyRows = parseCatalogueCsv(`${header}\nItem,,,,100,,,,,,,,,`);
    expect(legacyRows[0]).toMatchObject({ expected_timeframe: '', timeframe_source: '' });
  });

  it('uses safe defaults for blank optional stock and visibility fields', () => {
    const rows = parseCatalogueCsv(`${header}\nItem,,,,100,,,,,,,,,`);
    expect(rows[0]).toMatchObject({ stock_quantity: 0, is_active: true, is_featured: false, errors: [] });
  });
});
