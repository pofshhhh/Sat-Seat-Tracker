// Seat data and plain logic, no page code, so test_web.mjs can run it in Node.

// Same public endpoint the College Board "Find a test center" page calls.
const API = 'https://aru-test-center-search.collegeboard.org/prod/test-centers';

export async function fetchCenters(date, country) {
  const r = await fetch(`${API}?${new URLSearchParams({ date, country })}`, { signal: AbortSignal.timeout(30000) });
  const data = await r.json();
  if (!Array.isArray(data)) throw new Error('Unexpected reply from College Board');
  return data; // [] means no SAT on that date in that country
}

export function saturdays(from, months) {
  // UTC arithmetic on the local calendar day, so clock changes cannot skip or repeat a week.
  const day = 86400000;
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const out = [];
  for (let d = start + ((6 - from.getDay()) % 7) * day; d <= start + 31 * months * day; d += 7 * day) {
    out.push(new Date(d).toISOString().slice(0, 10));
  }
  return out;
}

export const openCodes = (centers) => new Set(centers.filter((c) => c.seatAvailability).map((c) => c.code));

// [{ name, centers }], biggest group first, open centers first inside each group.
export function groupCenters(centers) {
  const clean = (s) => (s || '').split('/')[0].trim().toUpperCase();
  const cities = new Set(centers.map((c) => clean(c.city)));
  const cityOf = (c) => {
    const city = clean(c.city);
    const short = city.replace(/ CITY$/, ''); // "ULAANBAATAR CITY" joins "ULAANBAATAR"; "MEXICO CITY" stays
    return cities.has(short) ? short : city;
  };
  const byState = cities.size > 35; // one label per city is unreadable in the US, India or Canada
  const groups = new Map();
  for (const c of centers) {
    const name = (byState ? clean(c.state) || clean(c.region) : cityOf(c)) || 'OTHER';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(c);
  }
  return [...groups]
    .map(([name, list]) => ({
      name,
      centers: list.sort((a, b) => b.seatAvailability - a.seatAvailability || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.centers.length - a.centers.length || a.name.localeCompare(b.name));
}
