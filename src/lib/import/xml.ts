import { XMLParser } from 'fast-xml-parser';

const ARRAY_TAGS = new Set([
  'waypoint', 'dive', 'site', 'link', 'mix', 'tankdata', 'repetitiongroup', 'buddy', 'sample',
  'trip', 'cylinder', 'divecomputer', 'para', 'dives', 'divesite', 'divesites',
]);

export function parseXml(text: string): any {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true,
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    processEntities: true,
    isArray: (name) => ARRAY_TAGS.has(name),
  });
  return parser.parse(text);
}

/** Text content of a node that may be a string, a number or an object with #text. */
export function text(node: any): string | undefined {
  if (node === undefined || node === null) return undefined;
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim() || undefined;
  if (Array.isArray(node)) return text(node[0]);
  if (typeof node === 'object' && '#text' in node) return text(node['#text']);
  return undefined;
}

export function num(node: any): number | undefined {
  const t = text(node);
  if (t === undefined) return undefined;
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

export const arr = <T = any>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
