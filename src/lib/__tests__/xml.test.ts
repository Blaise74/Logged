/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { parseUddf } from '../import/uddf';
import { parseSubsurface, durationToSec } from '../import/subsurface';
import { importFile, isSameDive } from '../import/index';
import { FitWriter, FIT_EPOCH } from './fitWriter';

const UDDF = `<?xml version="1.0" encoding="utf-8"?>
<uddf xmlns="http://www.streit.cc/uddf/3.2/" version="3.2.0">
  <generator><name>Shearwater Cloud</name></generator>
  <diver>
    <owner id="me"><personal><firstname>Diver</firstname></personal>
      <equipment><divecomputer id="dc"><name>Perdix 2</name><model>Shearwater</model></divecomputer></equipment></owner>
    <buddy id="b1"><personal><firstname>Mika</firstname><lastname>R.</lastname></personal></buddy>
  </diver>
  <divesite><site id="s1"><name>Blue Corner &amp; Wall</name><geography><location>Palau</location><latitude>7.135</latitude><longitude>134.221</longitude></geography></site></divesite>
  <gasdefinitions><mix id="ean32"><name>EAN32</name><o2>0.32</o2><he>0.0</he></mix></gasdefinitions>
  <profiledata><repetitiongroup id="rg1">
    <dive id="d1">
      <informationbeforedive><link ref="s1"/><link ref="b1"/><divenumber>215</divenumber><datetime>2026-12-08T09:30:00</datetime>
        <surfaceintervalbeforedive><passedtime>64800</passedtime></surfaceintervalbeforedive></informationbeforedive>
      <tankdata><link ref="ean32"/><tankvolume>0.012</tankvolume><tankpressurebegin>20000000</tankpressurebegin><tankpressureend>6000000</tankpressureend></tankdata>
      <samples>
        <waypoint><depth>0</depth><divetime>0</divetime><temperature>301.15</temperature><tankpressure>20000000</tankpressure></waypoint>
        <waypoint><depth>18.3</depth><divetime>600</divetime><temperature>300.15</temperature></waypoint>
        <waypoint><depth>5</depth><divetime>2400</divetime></waypoint>
        <waypoint><depth>0</depth><divetime>2820</divetime></waypoint>
      </samples>
      <informationafterdive><greatestdepth>18.3</greatestdepth><diveduration>2820</diveduration><lowesttemperature>300.15</lowesttemperature>
        <notes><para>Mantas!</para><para>Strong current.</para></notes><rating><ratingvalue>9</ratingvalue></rating></informationafterdive>
    </dive>
  </repetitiongroup></profiledata>
</uddf>`;

const SSRF = `<divelog program='subsurface' version='3'>
<divesites><site uuid='4ab3' name='German Channel' gps='7.1500 134.2600'/></divesites>
<dives>
<trip date='2026-12-01' time='08:00:00' location='Palau'>
<dive number='210' rating='4' tags='boat, mantas' divesiteid='4ab3' date='2026-12-04' time='10:05:00' duration='61:00 min'>
  <buddy>Mika R.</buddy><notes>Cleaning station</notes>
  <cylinder size='12.0 l' workpressure='232.0 bar' o2='32.0%' start='210.0 bar' end='60.0 bar' />
  <divecomputer model='Suunto D5'>
  <depth max='22.1 m' mean='14.0 m' />
  <temperature water='27.0 C' />
  <sample time='0:00 min' depth='0.0 m' temp='28.0 C' pressure='210.0 bar' />
  <sample time='5:00 min' depth='20.5 m' />
  <sample time='30:00 min' depth='22.1 m' temp='27.0 C' />
  <sample time='1:01:00' depth='0.0 m' />
  </divecomputer>
</dive>
</trip>
<dive number='1' date='2019-03-02' time='14:00' duration='30 min'><location gps='64.2558 -21.1197'>Silfra</location>
  <divecomputer><depth max='12.0 m' /></divecomputer></dive>
</dives></divelog>`;

test('UDDF from Shearwater Cloud', () => {
  const [d] = parseUddf(UDDF, 'perdix.uddf');
  assert.equal(d.number, 215);
  assert.equal(d.start, '2026-12-08T09:30:00');
  assert.equal(d.site, 'Blue Corner & Wall');
  assert.equal(d.lat, 7.135);
  assert.equal(d.buddy, 'Mika R.');
  assert.equal(d.maxDepth, 18.3);
  assert.equal(d.durationSec, 2820);
  assert.equal(d.minTemp, 27);
  assert.deepEqual(d.tanks?.[0], { sizeL: 12, startBar: 200, endBar: 60, gas: { o2: 32, he: 0 } });
  assert.equal(d.notes, 'Mantas!\nStrong current.');
  assert.equal(d.samples.length, 4);
  assert.equal(d.samples[0].temp, 28);
  assert.equal(d.samples[0].pressure, 200);
  assert.equal(d.surfaceIntervalSec, 64800);
  assert.equal(d.source.device, 'Perdix 2 Shearwater');
});

test('Subsurface XML with trips and old-style locations', () => {
  const dives = parseSubsurface(SSRF, 'log.ssrf');
  assert.equal(dives.length, 2);
  const [b, a] = dives; // sorted oldest first
  assert.equal(a.start, '2026-12-04T10:05:00');
  assert.equal(a.durationSec, 3660);
  assert.equal(a.site, 'German Channel');
  assert.equal(a.lon, 134.26);
  assert.equal(a.maxDepth, 22.1);
  assert.equal(a.avgDepth, 14);
  assert.deepEqual(a.tags, ['boat', 'mantas', 'Palau']);
  assert.equal(a.tanks?.[0].startBar, 210);
  assert.equal(a.samples[1].temp, 28); // carried forward
  assert.equal(a.samples[3].t, 3660);
  assert.equal(a.source.device, 'Suunto D5');
  assert.equal(b.site, 'Silfra');
  assert.equal(b.lat, 64.2558);
  assert.equal(b.start, '2019-03-02T14:00:00');
  assert.equal(b.durationSec, 1800);
});

test('durations', () => {
  assert.equal(durationToSec('52:30 min'), 3150);
  assert.equal(durationToSec('1:02:03'), 3723);
  assert.equal(durationToSec('45 min'), 2700);
});

test('Garmin zip export with a FIT inside, plus format detection', () => {
  const start = Date.UTC(2026, 11, 7, 13, 12) / 1000 - FIT_EPOCH;
  const w = new FitWriter();
  w.def(0, 20, [{ num: 253, size: 4, bt: 0x86 }, { num: 92, size: 4, bt: 0x86 }]);
  w.data(0, [{ num: 253, size: 4, bt: 0x86, value: start }, { num: 92, size: 4, bt: 0x86, value: 0 }]);
  w.data(0, [{ num: 253, size: 4, bt: 0x86, value: start + 600 }, { num: 92, size: 4, bt: 0x86, value: 15000 }]);
  const zip = zipSync({ '123456789_ACTIVITY.fit': w.build(), 'readme.txt': strToU8('hi') });
  const res = importFile(zip, 'export.zip');
  assert.equal(res.dives.length, 1);
  assert.equal(res.dives[0].maxDepth, 15);
  assert.equal(res.errors.length, 1); // readme.txt is not a dive
  assert.equal(importFile(new TextEncoder().encode(UDDF), 'x.uddf').dives.length, 1);
  assert.equal(importFile(new TextEncoder().encode(SSRF), 'x.xml').dives.length, 2);
});

test('duplicate detection across sources', () => {
  assert.ok(isSameDive({ start: '2026-12-07T15:12:00+02:00', maxDepth: 28.4 }, { start: '2026-12-07T15:13:00', maxDepth: 28.1 }));
  assert.ok(!isSameDive({ start: '2026-12-07T15:12:00+02:00', maxDepth: 28.4 }, { start: '2026-12-07T17:12:00', maxDepth: 28.4 }));
});
