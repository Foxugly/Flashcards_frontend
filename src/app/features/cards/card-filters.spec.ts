import { convertToParamMap } from '@angular/router';

import { filtersFromQuery, filtersToQuery, filtersToRequest } from './card-filters';

describe('card filters', () => {
  it('reads repeated params for every criterion from the URL', () => {
    const f = filtersFromQuery(
      convertToParamMap({
        status: ['draft', 'validated'],
        category: ['7', 'none', 'x'],
        level: ['2', '3'],
        active: ['true'],
        missing: ['nl', 'en'],
        image: ['true', 'false'],
        illustration: ['done', 'x', 'todo'],
        q: 'faute',
        page: '3',
      }),
    );
    expect(f).toMatchObject({
      statuses: ['draft', 'validated'],
      categories: [7, 'none'],
      levels: [2, 3],
      active: [true],
      missing: ['nl', 'en'],
      image: [true, false],
      illustrations: ['todo', 'done'],
      q: 'faute',
      page: 3,
    });
  });

  it('the illustration state goes to the URL and to the API', () => {
    const f = filtersFromQuery(convertToParamMap({ illustration: 'review' }));
    expect(filtersToQuery(f)).toEqual({ illustration: ['review'] });
    expect(filtersToRequest('wp', f)).toEqual({ slug: 'wp', page: 1, illustration: ['review'] });
  });

  it('nothing selected means no filter', () => {
    const req = filtersToRequest('wp', filtersFromQuery(convertToParamMap({})));
    expect(req).toEqual({ slug: 'wp', page: 1 });
  });

  it('builds the API request with every selected value', () => {
    const f = filtersFromQuery(
      convertToParamMap({ status: ['draft'], category: ['7', 'none'], level: ['1', '3'], missing: ['nl'], image: ['false'], active: ['true', 'false'], archived: 'true' }),
    );
    expect(filtersToRequest('wp', f)).toEqual({
      slug: 'wp',
      status: ['draft'],
      category: ['7', 'none'],
      level: [1, 3],
      active: [true, false],
      missingLanguage: ['nl'],
      hasImage: [false],
      archived: true,
      page: 1,
    });
  });

  it('round-trips through the query string, dropping empty values', () => {
    const f = filtersFromQuery(convertToParamMap({ status: ['a', 'b'], level: ['2'], q: 'x' }));
    expect(filtersToQuery(f)).toEqual({ status: ['a', 'b'], level: ['2'], q: 'x' });
  });

  it('still reads an old single-value link', () => {
    const f = filtersFromQuery(convertToParamMap({ category: '7', active: 'false' }));
    expect(f.categories).toEqual([7]);
    expect(f.active).toEqual([false]);
  });
});
