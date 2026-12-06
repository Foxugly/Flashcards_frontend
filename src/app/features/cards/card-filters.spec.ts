import { convertToParamMap } from '@angular/router';

import { filtersFromQuery, filtersToQuery, filtersToRequest } from './card-filters';

describe('card filters', () => {
  it('reads repeated status params and typed values from the URL', () => {
    const f = filtersFromQuery(
      convertToParamMap({ status: ['draft', 'validated'], level: '2', active: 'true', q: 'faute', page: '3' }),
    );
    expect(f).toMatchObject({ statuses: ['draft', 'validated'], level: 2, active: true, q: 'faute', page: 3 });
  });

  it('no status checked means no status filter', () => {
    const f = filtersFromQuery(convertToParamMap({}));
    expect(filtersToRequest('wp', f).status).toBeUndefined();
  });

  it('builds the API request with every set filter', () => {
    const f = filtersFromQuery(
      convertToParamMap({ status: ['draft'], category: '7', missing: 'nl', image: 'false', archived: 'true' }),
    );
    expect(filtersToRequest('wp', f)).toEqual({
      slug: 'wp',
      status: ['draft'],
      category: 7,
      missingLanguage: 'nl',
      hasImage: false,
      archived: true,
      page: 1,
    });
  });

  it('round-trips through the query string, dropping empty values', () => {
    const f = filtersFromQuery(convertToParamMap({ status: ['a', 'b'], q: 'x' }));
    expect(filtersToQuery(f)).toEqual({ status: ['a', 'b'], q: 'x' });
  });
});
