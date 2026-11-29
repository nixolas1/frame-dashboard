// Locationforecast is shared by the live panel and every Art Mode render.
let series = [];
let expires = 0;
let modified;
let pending;

function condition(code) {
  if (!code) return '';
  const base = code.split('_')[0];
  const skies = { clearsky: 'Clear', fair: 'Mostly clear', partlycloudy: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog' };
  if (skies[base]) return skies[base];
  const kind = ['sleet', 'snow', 'rain'].find(word => base.includes(word));
  if (!kind) return '';
  const intensity = base.startsWith('light') ? 'Light ' : base.startsWith('heavy') ? 'Heavy ' : '';
  const words = intensity + kind + (base.includes('showers') ? ' showers' : '') + (base.includes('thunder') ? ' and thunder' : '');
  return words[0].toUpperCase() + words.slice(1);
}

async function refresh(lat, lon) {
  try {
    const url = new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');
    url.search = new URLSearchParams({ lat, lon });
    const headers = { 'User-Agent': 'FrameDashboard/1.0 github.com/nixolas1/frame-dashboard' };
    if (modified) headers['If-Modified-Since'] = modified;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(4000) });
    if (res.status !== 304) {
      if (!res.ok) throw Error('MET returned ' + res.status);
      const rows = (await res.json()).properties.timeseries;
      if (!Array.isArray(rows) || !rows.length) throw Error('Empty forecast');
      series = rows;
      modified = res.headers.get('last-modified');
    }
    expires = Math.max(Date.now() + 1800000, Date.parse(res.headers.get('expires')) || 0);
  } catch {
    expires = Date.now() + 1800000;
  }
}

function precipitation(row) {
  const hour = row.data.next_1_hours;
  const symbol = hour?.summary?.symbol_code || '';
  if (symbol.includes('sleet')) return 'Sleet';
  if (symbol.includes('snow')) return 'Snow';
  if (symbol.includes('rain')) return 'Rain';
  return hour?.details?.precipitation_amount > 0 ? 'Precipitation' : null;
}

export function nextPrecipitation(rows, current, timeZone) {
  if (!current.data.next_1_hours || precipitation(current)) return null;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = day.format(new Date(current.time));
  for (const row of rows) {
    if (row.time <= current.time) continue;
    const at = new Date(row.time);
    if (day.format(at) !== today) break;
    const kind = precipitation(row);
    if (kind) {
      const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
      return kind + ' around ' + clock.format(at);
    }
  }
  return null;
}

export async function weather() {
  const { WEATHER_LAT, WEATHER_LON, WEATHER_PLACE: place } = process.env;
  if (!place || !WEATHER_LAT || !WEATHER_LON) return null;
  if (Date.now() >= expires) {
    pending ??= refresh(WEATHER_LAT, WEATHER_LON).finally(() => { pending = null; });
    await pending;
  }
  const now = Date.now();
  const row = series.find(item => {
    const age = now - Date.parse(item.time);
    return age >= 0 && age < 3600000;
  });
  const temp = row?.data.instant.details.air_temperature;
  if (!Number.isFinite(temp)) return null;
  const symbol = row.data.next_1_hours?.summary.symbol_code;
  return { place, temperature: Math.round(temp), symbol, condition: condition(symbol),
    notice: nextPrecipitation(series, row, process.env.DASHBOARD_TZ || 'Europe/Oslo'),
    validUntil: Date.parse(row.time) + 3600000 };
}
