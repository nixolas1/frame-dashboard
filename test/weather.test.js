import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPrecipitation } from '../lib/weather.js';

test('only announce the first wet hour later on the current Oslo day', () => {
  const row = (time, symbol, amount = 0) => ({ time: '2026-11-29T' + time + ':00Z',
    data: { next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: amount } } } });
  const dry = row('15:00', 'cloudy');
  const rain = row('17:00', 'lightrainshowers_night', 1);
  const snow = row('20:00', 'snow', 2);
  const midnight = row('23:00', 'sleet');
  const notice = (current, ...future) => nextPrecipitation([current, ...future], current, 'Europe/Oslo');
  assert.equal(notice(dry, rain, snow), 'Rain around 18:00');
  assert.equal(notice(dry, snow), 'Snow around 21:00');
  assert.equal(notice(dry, midnight), null);
  assert.equal(notice(rain, snow), null);
  assert.equal(notice(dry), null);
});
