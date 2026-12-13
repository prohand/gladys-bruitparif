// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen.
//
// Each key is declared in the `actions` field of the manifest; index.js
// registers every entry with `gladys.onAction(key, ...)`. The resolved message
// (a multi-language object) is displayed under the button, a thrown error is
// displayed too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { parseStationList } from './config.js';

const logger = createLogger({ name: 'actions' });

// Lines listed under the "Find a station" button, at most.
export const MAX_LISTED_STATIONS = 15;

// Compare texts without case nor accents: "periph" finds "Périphérique".
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** The stations matching a search text (identifier, name or address). */
export function searchSites(sites, search) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  return sites.filter((site) => {
    const haystack = fold(`${site.siteName} ${site.name} ${site.address}`);
    return words.every((word) => haystack.includes(word));
  });
}

export const ACTIONS = {
  async test_connection({ monitor }) {
    logger.info('Action test_connection -> live request to the Rumeur platform');
    const sites = await monitor.loadSites();
    const unknown = parseStationList(monitor.config.stations).filter(
      (siteName) => !monitor.sites.has(siteName),
    );
    const followed = monitor.stations.length;
    if (unknown.length > 0) {
      const list = unknown.join(', ');
      return {
        en: `Connection OK (${sites.length} stations), but unknown identifiers: ${list}.`,
        fr: `Connexion OK (${sites.length} stations), mais identifiants inconnus : ${list}.`,
        de: `Verbindung OK (${sites.length} Stationen), aber unbekannte Kennungen: ${list}.`,
        es: `Conexión OK (${sites.length} estaciones), pero identificadores desconocidos: ${list}.`,
      };
    }
    return {
      en: `Connection OK: ${sites.length} stations in the network, ${followed} followed.`,
      fr: `Connexion OK : ${sites.length} stations dans le réseau, ${followed} suivie(s).`,
      de: `Verbindung OK: ${sites.length} Stationen im Netz, ${followed} verfolgt.`,
      es: `Conexión OK: ${sites.length} estaciones en la red, ${followed} seguida(s).`,
    };
  },

  async find_stations({ monitor, fields }) {
    const search = typeof fields?.search === 'string' ? fields.search : '';
    logger.info('Action find_stations');
    const sites = await monitor.loadSites();
    const matches = searchSites(sites, search).sort((a, b) => b.active - a.active);
    if (matches.length === 0) {
      return {
        en: 'No station matches this search.',
        fr: 'Aucune station ne correspond à cette recherche.',
        de: 'Keine Station entspricht dieser Suche.',
        es: 'Ninguna estación coincide con esta búsqueda.',
      };
    }
    const lines = matches
      .slice(0, MAX_LISTED_STATIONS)
      .map((site) => `${site.siteName} — ${site.name}${site.active ? '' : ' (off)'}`)
      .join('\n');
    const more = matches.length - MAX_LISTED_STATIONS;
    const suffix = (text) => (more > 0 ? `\n${text}` : '');
    return {
      en: `${lines}${suffix(`… and ${more} more: refine the search.`)}`,
      fr: `${lines}${suffix(`… et ${more} de plus : affinez la recherche.`)}`,
      de: `${lines}${suffix(`… und ${more} weitere: Suche verfeinern.`)}`,
      es: `${lines}${suffix(`… y ${more} más: afine la búsqueda.`)}`,
    };
  },
};
