const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const JSZip = require('jszip');
const fixture = require('./scanner-fixture.cjs');
const source = fs.readFileSync('src/assets/js/scanner-worker.js', 'utf8');
const filename = '2025-08-08 12-00-00.brc';
const scan = (bytes = fixture(), name = filename) => new File([bytes], name);

async function preview(...files) {
  let result;
  const self = {JSZip, postMessage(data) { result = JSON.parse(JSON.stringify(data)); }};
  vm.runInNewContext(source, {self, TextDecoder, Uint8Array, DataView});
  await self.onmessage({data:files});
  return result;
}

test('extracts capacity and km, retains archived status, drops incomplete-only codes and private payloads', async () => {
  const result = await preview(scan(), scan());
  assert.deepEqual(result.rows, [{
    stamp:'2025-08-08T12:00:00', partial:false, values:{soh:83.5, km:50000},
    codes:[{code:'P1B48-00', ecu:'Battery Energy Control Module', status:'Archived · Confirmed, Failed since clear'}]
  }]);
  assert.equal((await preview(scan(fixture(101)))).rows[0].values.soh, undefined);
});

test('combines compressed recordings and exact-time JLR full states by day', async () => {
  const rows = [];
  for (const [hour, value] of [[1,90], [2,90], [3,80], [4,100]]) {
    const time = {EVENT_TIMESTAMP_MS:'2025-08-07T0' + hour + ':00:00Z'};
    rows.push({...time, SIGNAL_LABEL:'VHS-electricVehicleInformation-batteryStatus-stateOfCharge', CANONICAL_VALUE:value});
    if (hour < 4) rows.push({...time, SIGNAL_LABEL:'VHS-electricVehicleInformation-chargingStatus', CANONICAL_VALUE:'FULLY_CHARGED'});
  }
  const zip = new JSZip();
  zip.file('scans/' + filename, fixture());
  zip.file('ev_example.json', JSON.stringify(rows));
  zip.file('locations.json', 'ignored');
  const result = await preview(scan(await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}), 'records.zip'));
  assert.equal(result.rows[0].values.soh, 83.5);
  assert.deepEqual(result.rows[1], {stamp:'2025-08-07',full:[90,80]});
  assert.equal(result.skipped, 1);
});

test('flags partial samples and rejects bad frames, ambiguous dates, mixed profiles and excessive input', async () => {
  const partial = Buffer.concat([fixture(), Buffer.from([0x50,0x43,0x27,1])]);
  assert.equal((await preview(scan(partial))).rows[0].partial, true);
  const version = fixture(), profile = fixture();
  version[17] = 3;
  profile[profile.indexOf('Jaguar')] = 65;
  for (const file of [scan(version), scan(profile), scan(fixture().subarray(0,-1)),
    scan(fixture(), '2025-02-30 12-00-00.brc'), scan(fixture(), 'renamed.brc'),
    {size:25000001}, scan('bad archive','bad.zip')]) {
    assert.equal(await preview(file), null);
  }
  assert.equal(await preview(scan(), scan(fixture(75))), null);
});
