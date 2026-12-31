(function () {
  'use strict';

  // Car Scanner v2 uses little-endian IDs, length-prefixed strings and doubles.
  // Read only recognised I-PACE sensor definitions and framed DTC records.
  var decoder = new TextDecoder();
  var names = new Map([
    ['Battery SoH Capacity', 'soh'], ['Battery SoH Capacity Minimum', 'min'],
    ['Battery SoH Capacity Maximum', 'max'], ['Odometer (EBCM)', 'km']
  ]);
  var flags = ['Failed', 'Failed this cycle', 'Pending', 'Confirmed', 'Incomplete since clear',
    'Failed since clear', 'Incomplete this cycle', 'Warning requested'];

  function check(condition) {
    if (!condition) throw new Error('Unsupported or damaged recording');
  }

  function recording(data, stamp) {
    var view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    check(data[0] === 16 && decoder.decode(data.subarray(1, 17)) === 'CARSCANNERRECORD' &&
      view.getUint32(17, true) === 2);
    var profile = 22 + data[21];
    profile += 1 + data[profile];
    check(decoder.decode(data.subarray(profile + 1, profile + 1 + data[profile])) === 'Jaguar I-Pace');
    var ids = new Map(), codes = new Map(), values = {};
    var count = 0, partial = false;
    for (var i = profile + 9 + data[profile]; i + 4 <= data.length; i++) {
      var tag = view.getUint32(i, true);
      if (tag === 0xd56190) {
        var length = data[i + 8];
        var key = names.get(decoder.decode(data.subarray(i + 9, i + 9 + length)));
        if (key) {
          var unit = i + 10 + length + data[i + 9 + length];
          check(view.getUint32(unit, true) === (key === 'km' ? 3 : 14));
          ids.set(view.getUint32(i + 4, true), key);
        }
      } else if (tag === 0x01274350) {
        if (i + 24 > data.length) { partial = true; break; }
        var field = ids.get(view.getUint32(i + 12, true));
        if (field) {
          var value = view.getFloat64(i + 16, true);
          if (Number.isFinite(value) && value > 0 && value <= (field === 'km' ? 804672 : 100)) {
            if (field !== 'km' || !values.km) values[field] = value;
          }
        }
        i += 23;
      } else if (tag === 0x16e13228) {
        var start = i + 12, size = 0, shift = 0;
        do {
          check(start < data.length && shift <= 14);
          size += (data[start] & 127) << shift;
          shift += 7;
        } while (data[start++] & 128);
        check(size > 0 && size <= 65536 && start + size <= data.length && ++count <= 20000);
        var item = JSON.parse(decoder.decode(data.subarray(start, start + size)));
        i = start + size - 1;
        if (!Array.isArray(item.Statuses) || !item.Statuses.some(function (s) {
          return [0, 1, 2, 3, 5, 7].includes(s);
        })) continue;
        check(typeof item.Code === 'string' && /^[PBCU][0-9A-F]{4}([0-9A-F]{2})?$/.test(item.Code) &&
          typeof item.ECU === 'string' && item.ECU.length <= 100 && typeof item.IsArchive === 'boolean' &&
          item.Statuses.length <= 8 && item.Statuses.every(function (s) { return Number.isInteger(s) && s >= 0 && s < 8; }));
        var code = item.Code.replace(/^(.{5})(..)$/,'$1-$2');
        var status = (item.IsArchive ? 'Archived · ' : '') + item.Statuses.map(function (s) { return flags[s]; }).join(', ');
        codes.set(JSON.stringify([item.ECU, code, status]), {ecu:item.ECU, code:code, status:status});
      }
    }
    return {stamp:stamp, partial:partial, values:values, codes:Array.from(codes.values())};
  }

  // Match charge and status only at identical timestamps, within one JLR export.
  function fullReadings(data) {
    var rows = JSON.parse(decoder.decode(data)), states = new Map(), full = new Set();
    check(Array.isArray(rows) && rows.length <= 200000);
    rows.forEach(function (row) {
      var t = row.EVENT_TIMESTAMP_MS;
      if (typeof t !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(t) || !Number.isFinite(Date.parse(t))) return;
      if (row.SIGNAL_LABEL === 'VHS-electricVehicleInformation-chargingStatus' && row.CANONICAL_VALUE === 'FULLY_CHARGED') full.add(t);
      if (row.SIGNAL_LABEL === 'VHS-electricVehicleInformation-batteryStatus-stateOfCharge') {
        var n = Number(row.CANONICAL_VALUE);
        if (n > 0 && n <= 100) states.set(t, n);
      }
    });
    var days = new Map();
    full.forEach(function (t) {
      var day = t.slice(0, 10);
      if (!states.has(t)) return;
      if (!days.has(day)) days.set(day, new Set());
      days.get(day).add(states.get(t));
    });
    return Array.from(days, function (pair) { return {stamp:pair[0], full:Array.from(pair[1])}; });
  }

  async function analyse(files) {
    var budget = 64000000, entries = 0, skipped = 0, totalCodes = 0;
    var scans = new Map(), charges = [];
    check(files.length && files.length <= 100 && files.reduce(function (n, f) { return n + f.size; }, 0) <= 25000000);
    async function consume(name, read) {
      var match = /^(\d{4}-\d\d-\d\d) (\d\d)-(\d\d)-(\d\d)\.brc$/i.exec(name);
      if (!match && !/^ev_.*\.json$/i.test(name)) { skipped++; return; }
      var data = await read();
      budget -= data.length;
      check(budget >= 0);
      if (!match) {
        check(!charges.length && data.length <= 20000000);
        charges = fullReadings(data);
        if (!charges.length) skipped++;
        return;
      }
      var stamp = match[1] + 'T' + match.slice(2).join(':');
      check(Number.isFinite(Date.parse(stamp + 'Z')) && new Date(stamp + 'Z').toISOString().slice(0, 19) === stamp);
      var scan = recording(data, stamp);
      if (!scan.values.soh && !scan.codes.length) { skipped++; return; }
      if (scans.has(stamp)) {
        check(JSON.stringify(scan) === JSON.stringify(scans.get(stamp)));
        return;
      }
      totalCodes += scan.codes.length;
      check(totalCodes <= 5000);
      scans.set(stamp, scan);
    }
    for (var file of files) {
      if (!/\.zip$/i.test(file.name)) {
        await consume(file.name, async function () { return new Uint8Array(await file.arrayBuffer()); });
        continue;
      }
      if (!self.JSZip) self.importScripts('/assets/js/vendor/jszip.min.js');
      var zip = await self.JSZip.loadAsync(await file.arrayBuffer());
      var members = Object.values(zip.files);
      entries += members.length;
      check(entries <= 500);
      for (let member of members) {
        if (member.dir || !/\.(brc|json)$/i.test(member.name)) continue;
        await consume(member.name.split('/').pop(), function () {
          // Stop decompression on actual output size, even if the ZIP metadata lies.
          return new Promise(function (resolve, reject) {
            var chunks = [], length = 0;
            var stream = member.internalStream('uint8array');
            stream.on('data', function (chunk) {
              length += chunk.length;
              if (length > budget) { stream.pause(); reject(new Error('Too large')); return; }
              chunks.push(chunk);
            }).on('error', reject).on('end', function () {
              var bytes = new Uint8Array(length), offset = 0;
              chunks.forEach(function (chunk) { bytes.set(chunk, offset); offset += chunk.length; });
              resolve(bytes);
            }).resume();
          });
        });
      }
    }
    check(scans.size > 0 && scans.size + charges.length <= 1000);
    return {skipped:skipped, rows:Array.from(scans.values()).concat(charges).sort(function (a,b) { return b.stamp.localeCompare(a.stamp); })};
  }

  self.onmessage = async function (event) {
    try { self.postMessage(await analyse(event.data)); }
    catch { self.postMessage(null); }
  };
})();
