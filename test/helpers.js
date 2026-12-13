// Shared fixtures: a fake Rumeur API behind a mocked `fetch` (tests never
// touch the network).

export const TOKEN = 'test-token';
export const NOW = Date.parse('2026-12-13T20:00:00.000Z');

export const SITES = [
  {
    site_name: '75013-PERIPH-A',
    description: 'Paris 13e - Périphérique',
    address: 'Boulevard périphérique, Paris',
    latitude: 48.8205,
    longitude: 2.3631,
    status: 1,
  },
  {
    site_name: '77440-MARY-TANCROU',
    description: 'Mary-sur-Marne',
    address: 'Rue de Tancrou, Mary-sur-Marne',
    latitude: 49.0186,
    longitude: 3.0278,
    status: 1,
  },
  {
    site_name: '92000-OLD',
    description: 'Ancienne station',
    address: '',
    latitude: 48.89,
    longitude: 2.2,
    status: 0,
  },
];

/** `{ leqs: [...] }` rows ending at `last` (ISO), one per 15 minutes. */
export function leqBody(levels, last = '2026-12-13T19:45:00.000Z') {
  const end = Date.parse(last);
  return {
    leqs: levels.map((leq, i) => ({
      ts: new Date(end - (levels.length - 1 - i) * 900_000).toISOString(),
      leq,
      max: leq === null ? null : leq + 12,
      min: leq === null ? null : leq - 8,
    })),
  };
}

/**
 * Mock `fetch` with a router: `routes` maps an endpoint (`sites`, `leq`,
 * `harmonica`) to a body, a function `(siteName, url) => body`, or an HTTP
 * status number for an error. Returns the list of the requested URLs.
 */
export function mockRumeur(t, routes) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    calls.push(url);
    const [endpoint, siteName] = url.pathname
      .replace(/^\//, '')
      .split('/')
      .map((segment) => decodeURIComponent(segment));
    let route = routes[endpoint];
    if (typeof route === 'function') {
      route = route(siteName, url);
    }
    if (route === undefined) {
      return { ok: false, status: 404, json: async () => ({}) };
    }
    if (typeof route === 'number') {
      return { ok: false, status: route, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => route };
  });
  return calls;
}
