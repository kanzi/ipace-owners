(function () {
  'use strict';

  var mile = 1.609344;
  var limits = [5, 20, 60, 150];
  var maxRows = 100000;

  // Quoted commas, line breaks and doubled quotes occur in location fields.
  // Project each row immediately. Never send a file or a row to the server.
  function readCSV(text, consume) {
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var first = text.slice(0,4096).split('\n', 1)[0];
    var separator = first.includes('\t') ? '\t' : (/^[^",;]*;|^"[^"]*";/.test(first) ? ';' : ',');
    var row = [], field = '', quoted = false, closed = false;
    for (var i = 0; i <= text.length; i++) {
      if (field.length > 4096 || row.length > 128) throw new Error('This does not look like an InControl journey CSV.');
      var ch = i === text.length ? '\n' : text[i];
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === separator || ch === '\n') {
        row.push(field.trim());
        field = '';
        closed = false;
        if (ch === '\n') {
          if (row.some(Boolean)) consume(row);
          row = [];
        }
      } else if (ch === '"' && !field && !closed) quoted = true;
      else if (closed || ch === '"') throw new Error('Check the CSV quotation marks. Try a fresh export.');
      else field += ch;
    }
    if (quoted) throw new Error('The CSV ends inside a quoted field. Try a fresh export.');
  }

  function instant(date, time) {
    var parts = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})[ T](\d{1,2}):(\d\d)(?::(\d\d))?$/.exec(date + (time ? ' ' + time : ''));
    if (!parts) return NaN;
    var iso = parts[1].length === 4;
    var year = Number(parts[iso ? 1 : 3]), month = Number(parts[2]), day = Number(parts[iso ? 3 : 1]);
    var value = Date.UTC(year, month - 1, day, +parts[4], +parts[5], +(parts[6] || 0));
    var check = new Date(value);
    if (year < 2000 || year > 2100 || check.getUTCDate() !== day || check.getUTCMonth() !== month - 1 ||
        +parts[4] > 23 || +parts[5] > 59 || +parts[6] > 59) return NaN;
    return value;
  }

  function number(field) {
    var raw = typeof field === 'number' || typeof field === 'string' ? String(field).trim() : '';
    return /^\d+(?:[.,]\d+)?$/.test(raw) ? Number(raw.replace(',', '.')) : NaN;
  }

  // Temporary matching hints never become enumerable trip or submission fields.
  var endpoints = new WeakMap();
  var tripTimes = new WeakMap();
  var addresses = new WeakMap();
  function address(value) {
    return typeof value === 'string' ? value.toLowerCase().trim().replace(/\s+/g,' ') : '';
  }
  function area(value) {
    if (typeof value !== 'string') return '';
    var parts = value.trim().toLowerCase().split(',');
    var name = parts.length >= 3 ? parts[parts.length - 2] : parts[0];
    return name.replace(/^\s*[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}\s+/,'').trim();
  }

  var countries = new Map();
  var regions = typeof Intl.DisplayNames === 'function' && new Intl.DisplayNames(['en-GB'], {type:'region'});
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ').forEach(function (code) {
    if (code === 'GB' || code === 'US') countries.set(code,code);
    if (regions) countries.set(regions.of(code).toUpperCase(), code);
  });
  ['UK','UNITED KINGDOM','GREAT BRITAIN','ENGLAND','WALES','SCOTLAND','NORTHERN IRELAND'].forEach(name => countries.set(name,'GB'));
  function tripCountry(value) {
    if (typeof value !== 'string') return '';
    var suffix = value.split(',').pop().trim().toUpperCase();
    return countries.get(suffix) || '';
  }

  function columns(row) {
    var headers = row.map(function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); });
    function find(pattern) { return headers.findIndex(function (s) { return pattern.test(s); }); }
    var from = find(/^(?:journey |trip )?start time$/);
    var to = find(/^(?:journey |trip )?(?:end|finish) time$/);
    var start = find(/^(?:journey |trip )?start(?: date(?: (?:and )?time)?)?$/);
    var end = find(/^(?:journey |trip )?(?:end|finish)(?: date(?: (?:and )?time)?)?$/);
    return {
      start: start < 0 ? from : start, end: end < 0 ? to : end, from: from, to: to,
      origin: find(/^start location$/), destination: find(/^end location$/),
      km: find(/^(?:(?:journey|trip) )?distance (km|kilometres|kilometers)$/),
      mi: find(/^(?:(?:journey|trip) )?distance (mi|miles)$/),
      energy: find(/^(?:total )?energy(?: used| consumed| consumption)? kwh$/),
      regen: find(/^energy regenerated kwh$/),
      mph: find(/^average speed mph$/), kph: find(/^average speed (km h|kmh|kph)$/),
      rateMi: find(/^(efficiency|average energy consumption) kwh 100 ?(mi|miles)$/),
      rateKm: find(/^(efficiency|average energy consumption) kwh 100 ?km$/),
      temperature: find(/^(?:average |outside |ambient )?temperature c$/),
      gain: find(/^elevation gain m$/), loss: find(/^elevation loss m$/),
      duration: find(/^duration hh mm$/)
    };
  }

  function portalRows(text, accept) {
    var records;
    try { records = JSON.parse(text); }
    catch { throw new Error('Could not read the JSON. Choose the original InControl journey export.'); }
    if (!Array.isArray(records)) throw new Error('Choose a JSON list of InControl journeys.');
    records.forEach(function (item) {
      if (!item || typeof item !== 'object') { accept({}); return; }
      var unit = String(item.distanceUnit).toLowerCase();
      var rateUnit = String(item.averageEnergyConsumptionUnit).toLowerCase().replace(/\s/g, '');
      var speedUnit = String(item.speedUnit).toLowerCase();
      accept({
        start: instant(item.startDateInUserFormat, item.startTimeInUserFormat),
        end: instant(item.endDateInUserFormat, item.endTimeInUserFormat),
        startAddress:item.startAddress, endAddress:item.endAddress,
        origin:item.startCity || item.startAddress, destination:item.endCity || item.endAddress,
        temperature:item.temperatureC, gain:item.elevationGainM, loss:item.elevationLossM,
        duration: item.tripDurationFormatted,
        distance: item.tripDistance,
        factor: /^(mi|miles)$/.test(unit) ? mile : /^(km|kilometres|kilometers)$/.test(unit) ? 1 : NaN,
        rate: number(item.averageEnergyConsumption),
        rateFactor: /^kwh\/100(mi|miles)$/.test(rateUnit) ? mile : rateUnit === 'kwh/100km' ? 1 : NaN,
        regen: String(item.energyRegeneratedUnit).toLowerCase() === 'kwh' ? number(item.energyRegenerated) : NaN,
        speed: number(item.tripAverageSpeed) * (speedUnit === 'mph' ? mile : /^(km\/h|kmh|kph)$/.test(speedUnit) ? 1 : NaN)
      });
    });
  }

  function csvRows(text, accept) {
    var cols, length;
    readCSV(text, function (row) {
      if (!cols) {
        length = row.length;
        if (length === 7 && /^\d+$/.test(row[0])) cols = { start: 1, from: 2, end: 3, to: 4, origin:5, destination:6 };
        else {
          cols = columns(row);
          if (cols.start < 0 || cols.end < 0) throw new Error('Choose an InControl journey CSV with start and end dates and times.');
          return;
        }
      }
      if (length !== row.length) { accept({}); return; }
      accept({
        start: instant(row[cols.start], cols.from === cols.start ? '' : row[cols.from]),
        end: instant(row[cols.end], cols.to === cols.end ? '' : row[cols.to]),
        startAddress:row[cols.origin], endAddress:row[cols.destination],
        origin:row[cols.origin], destination:row[cols.destination],
        temperature:row[cols.temperature], gain:row[cols.gain], loss:row[cols.loss],
        duration: row[cols.duration],
        distance: row[cols.km >= 0 ? cols.km : cols.mi],
        factor: cols.km >= 0 ? 1 : mile,
        rate: number(row[cols.rateKm >= 0 ? cols.rateKm : cols.rateMi]),
        rateFactor: cols.rateKm >= 0 ? 1 : mile,
        energy: number(row[cols.energy]),
        regen: number(row[cols.regen]),
        speed: cols.kph >= 0 ? number(row[cols.kph]) : number(row[cols.mph]) * mile
      });
    });
  }

  function parse(texts, jlrItems) {
    var firstUnit, seen = new Map(), trips = [], skipped = 0, duplicates = 0, count = 0;
    function accept(record) {
      if (++count > maxRows) throw new Error('Choose exports containing up to 100,000 journeys in total.');
      var seconds = (record.end - record.start) / 1000;
      var elapsed = /^(\d{1,2}):([0-5]\d)$/.exec(record.duration);
      if (elapsed && (+elapsed[1] || +elapsed[2])) seconds = +elapsed[1] * 3600 + +elapsed[2] * 60;
      var km = number(record.distance) * record.factor;
      if (!Number.isFinite(record.start) || !Number.isFinite(record.end) || record.end < record.start ||
          !(seconds > 0 && seconds <= 86400) ||
          (record.distance != null && record.distance !== '' && !(km > 0 && km <= 3000))) { skipped++; return; }
      if (!firstUnit && km > 0) firstUnit = record.factor === 1 ? 'km' : 'mi';
      var key = record.start + '/' + record.end;
      var trip = seen.get(key);
      if (!trip) {
        trip = {start:record.start, end:record.end, day: Math.floor(record.start / 86400000), seconds: seconds, km: NaN, energy: NaN, regen: NaN, speed: NaN, rate: NaN};
        seen.set(key, trip);
        trips.push(trip);
      } else duplicates++;
      var start = address(record.startAddress), finish = address(record.endAddress);
      if (start && finish) addresses.set(trip, {start:start, finish:finish});
      var from = area(record.origin), to = area(record.destination);
      if (from && to) endpoints.set(trip, {from:from, to:to});
      trip.country = trip.country || tripCountry(record.startAddress);
      trip.endCountry = trip.endCountry || tripCountry(record.endAddress);
      var temp = String(record.temperature).trim();
      if (!isFinite(trip.temperature) && /^-?\d+(?:[.,]\d+)?$/.test(temp)) trip.temperature = Number(temp.replace(',', '.'));
      if (!isFinite(trip.gain)) trip.gain = number(record.gain);
      if (!isFinite(trip.loss)) trip.loss = number(record.loss);
      if (!isFinite(trip.km)) trip.km = km;
      if (!isFinite(trip.speed) && record.speed <= 350) trip.speed = record.speed;
      if (!isFinite(trip.energy) && record.energy <= 500) trip.energy = record.energy;
      if (!isFinite(trip.regen) && record.regen <= 500) trip.regen = record.regen;
      if (!isFinite(trip.rate) && record.rate > 0) trip.rate = record.rate / record.rateFactor;
    }
    // Use local wall time to match InControl exports and their day keys.
    (jlrItems || []).forEach(function (item) {
      function measure(field, unit) {
        return field && field.unit === unit ? number(field.value) : NaN;
      }
      // Apply the same offset at both ends so a clock change preserves elapsed time.
      var start = new Date(item.startTime);
      var offset = start.getTimezoneOffset() * 60000;
      accept({
        start: Math.floor(start.getTime() / 1000) * 1000 - offset,
        end: Math.floor(Date.parse(item.endTime) / 1000) * 1000 - offset,
        distance: measure(item.distance, 'km'), factor: 1,
        speed: measure(item.averageSpeed, 'km/h'), energy: measure(item.energyUsed, 'kWh')
      });
    });
    texts.forEach(function (text) {
      var content = text.trimStart();
      if (content.startsWith('[') || content.startsWith('{')) portalRows(content, accept);
      else csvRows(content, accept);
    });
    if (!trips.length) throw new Error('No usable journeys. Choose an InControl export with day-first or ISO dates and 24-hour times.');
    trips.forEach(function (trip) {
      // kWh per 100 distance units is a rate. Regeneration is a separate
      // reading and must not be deducted again.
      var calculated = trip.km * trip.rate / 100;
      if (!isFinite(trip.energy) && calculated <= 500) trip.energy = calculated;
    });
    return { unit: firstUnit, trips: trips, skipped: skipped, duplicates: duplicates, needsSpeed: trips.some(function (t) { return !isFinite(t.km); }) };
  }

  // These tags allow later batches to overlap without publishing a timeline.
  // The owner-only key is stable across devices and separate from stored rows.
  async function tagTrips(trips, secret) {
    var encoder = new TextEncoder();
    var key = await crypto.subtle.importKey('raw', encoder.encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
    var days = new Map();
    async function tag(value) {
      var bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
      return Array.from(new Uint8Array(bytes, 0, 16), function (n) { return n.toString(16).padStart(2, '0'); }).join('');
    }
    for (var i = 0; i < trips.length; i += 128) {
      await Promise.all(trips.slice(i, i + 128).map(async function (trip) {
        if (!days.has(trip.day)) days.set(trip.day, tag('day/' + trip.day));
        trip.dayKey = await days.get(trip.day);
        trip.key = await tag('trip/' + trip.start + '/' + trip.end);
      }));
    }
  }

  function capLimitFor(trip, options, change) {
    if (trip.savedCap !== undefined) return trip.savedCap;
    return options.capLimit === 'split' ? ((trip.localDay == null ? trip.day : trip.localDay) < change ? 100 : 90) : Number(options.capLimit) || null;
  }

  // Link consecutive legs back to the most frequent departure area. A gap
  // in place continuity, overlapping timestamps or a missing endpoint breaks a chain.
  function linkReturns(local, trips) {
    var starts = new Map(), indices = new Map();
    trips.forEach(function (t,i) { indices.set(t.key,i+1); });
    var legs = Array.from(local.values()).sort(function (a,b) { return a.start-b.start; });
    legs.forEach(function (t) {
      var pair = endpoints.get(t);
      if (pair) starts.set(pair.from, (starts.get(pair.from) || 0)+1);
    });
    var base, highest = 0;
    starts.forEach(function (n,place) {
      if (n > highest) { highest = n; base = place; }
    });
    var chain = [], last, end;
    legs.forEach(function (t) {
      var pair = endpoints.get(t);
      if (pair && pair.from === base) t.record.departure = pair.to === base ? 'local' : 'outward';
      if (!pair || t.record.outing || pair.from !== last || t.start < end || pair.from === base) chain = [];
      if (!pair || t.record.outing) return;
      if (pair.from === base || chain.length) chain.push(t.record);
      last = pair.to;
      end = t.end;
      if (last === base && chain.length > 1) {
        var index = indices.get(chain[0].key);
        chain.forEach(function (record) { record.outing = index; });
        chain = [];
      }
    });
  }

  function mergeBatches(rows, batches) {
    var local = new Map();
    var seen = new Map(), capLimits = new Map(), duplicates = 0, skipped = 0;
    function unpack(n, factor) { return n < 0 ? NaN : n / factor; }
    rows.forEach(function (row) {
      capLimits.set(row.dayKey, row.capLimit);
      seen.set(row.key, {key:row.key, day:row.dayKey, outing:row.outing, seconds:row.seconds, savedCap:row.capLimit,
        km:unpack(row.metres,1000), energy:unpack(row.energyWh,1000), regen:unpack(row.regenWh,1000), speed:unpack(row.speedTenths,10)});
    });
    var overlap = batches.map(function (batch) {
      skipped += batch.skipped;
      var matches = batch.duplicates;
      batch.trips.forEach(function (trip) {
        var previous = seen.get(trip.key);
        if (previous) {
          matches++;
          ['km','energy','regen','speed'].forEach(function (field) {
            if (!isFinite(previous[field]) && isFinite(trip[field])) previous[field] = trip[field];
          });
        } else {
          seen.set(trip.key, {key:trip.key, day:trip.dayKey, localDay:trip.day, savedCap:capLimits.get(trip.dayKey),
            seconds:trip.seconds, km:trip.km, energy:trip.energy, regen:trip.regen, speed:trip.speed});
        }
        var merged = seen.get(trip.key);
        merged.country = merged.country || trip.country;
        merged.endCountry = merged.endCountry || trip.endCountry;
        ['temperature','gain','loss'].forEach(function (field) {
          if (!isFinite(merged[field])) merged[field] = trip[field];
        });
        if (addresses.has(trip)) addresses.set(seen.get(trip.key), addresses.get(trip));
        if (!local.has(trip.key) || endpoints.has(trip)) {
          var leg = {start:trip.start, end:trip.end, record:seen.get(trip.key)};
          tripTimes.set(leg.record, {start:trip.start, end:trip.end});
          endpoints.set(leg,endpoints.get(trip));
          local.set(trip.key,leg);
        }
      });
      duplicates += matches;
      return matches;
    });
    var trips = Array.from(seen.values());
    linkReturns(local,trips);
    return {trips:trips, duplicates:duplicates, overlap:overlap, skipped:skipped,
      needsSpeed:trips.some(function (t) { return !isFinite(t.km); })};
  }

  // Seasons are month groups across all years, independent of hemisphere.
  function research(data, options, health) {
    var groups = new Map(), change = instant(options.change, '00:00') / 86400000;
    data.trips.forEach(function (trip) {
      var time = tripTimes.get(trip);
      var season = time ? ['DJF','MAM','JJA','SON'][Math.floor(((new Date(time.start).getUTCMonth()+1)%12)/3)] : 'unknown';
      var capLimit = capLimitFor(trip, options, change);
      var country = trip.country || 'unknown';
      var crossBorder = trip.country && trip.endCountry ? trip.country !== trip.endCountry : null;
      var key = [country,crossBorder,season,capLimit].join('/');
      if (!groups.has(key)) groups.set(key, {country, crossBorder, season, capLimit, trips:0, seconds:0});
      var g = groups.get(key);
      g.trips++;
      g.seconds += Math.round(trip.seconds);
      function add(name, value, min, max) {
        if (!Number.isFinite(value) || value < min || value > max) return;
        if (!g[name]) g[name] = {sum:0, count:0};
        g[name].sum += Math.round(value);
        g[name].count++;
      }
      add('metres',trip.km*1000,0,3000000);
      add('energyWh',trip.energy*1000,0,500000);
      add('regenWh',trip.regen*1000,0,500000);
      add('speedKmh',trip.speed,0,350);
      add('temperatureC',trip.temperature,-80,70);
      add('gainM',trip.gain,0,50000);
      add('lossM',trip.loss,0,50000);
    });
    var profiles = Array.from(groups.values()).filter(g => g.trips >= 5);
    profiles.forEach(function (g) {
      Object.keys(g).forEach(k => { if (g[k] && g[k].count < 5) delete g[k]; });
    });
    if (!profiles.length) return undefined;
    var result = {profiles};
    if (Number.isFinite(health) && health >= 0 && health <= 100) result.latestSohBand = Math.floor(health/5)*5;
    return result;
  }

  // Allowlist the wire format. Index is the one-based position in this array.
  function project(data, options) {
    var change = instant(options.change, '00:00') / 86400000;
    function pack(n, factor) { return isFinite(n) ? Math.round(n * factor) : -1; }
    return data.trips.map(function (trip) {
      return {...(trip.outing ? {outing:trip.outing} : {}), key:trip.key, dayKey:trip.day, seconds:trip.seconds, capLimit:capLimitFor(trip, options, change),
        metres:pack(trip.km,1000), energyWh:pack(trip.energy,1000), regenWh:pack(trip.regen,1000), speedTenths:pack(trip.speed,10)};
    });
  }

  // Work from distinct, merged journeys. Only pair measurements from the same trip.
  function journeyAverages(trips) {
    var distance = 0, seconds = 0, energy = 0, measured = 0;
    trips.forEach(function (trip) {
      if (trip.km > 0 && trip.energy > 0) {
        energy += trip.energy;
        measured += trip.km;
      }
      if (trip.seconds > 0 && (trip.km > 0 || trip.speed > 0)) {
        distance += trip.km > 0 ? trip.km : trip.speed * trip.seconds / 3600;
        seconds += trip.seconds;
      }
    });
    var rate = energy / measured, speed = distance * 3600 / seconds;
    return {
      kwhPerKm: rate >= 0.01 && rate <= 0.99 ? rate : null,
      kmh: speed >= mile && speed <= 199 ? speed : null
    };
  }

  function fullRange(range, health, basis) {
    return basis === 'new' ? Math.round(range * health / 100) : range;
  }

  // Never interpret a missing leg as zero distance on a return journey.
  function rangeTrips(data, speed) {
    if (speed) return data.trips;
    var incomplete = new Set();
    data.trips.forEach(function (t) { if (!isFinite(t.km)) incomplete.add(t.day); });
    return data.trips.filter(function (t) { return !incomplete.has(t.day); });
  }

  // The most frequent departure address is only a proxy for home. Never
  // include the addresses or inferred routes in projected or saved data.
  function dailyReserve(options) {
    var pct = options.dailyReserve;
    return Number.isInteger(pct) && pct >= 5 && pct <= 30 ? pct : 10;
  }
  function homeReturns(trips, usable, options) {
    var starts = new Map(), destinations = new Map();
    trips.forEach(function (trip) {
      var pair = addresses.get(trip);
      if (pair) starts.set(pair.start, (starts.get(pair.start) || 0) + 1);
    });
    var home, highest = 1;
    starts.forEach(function (n, place) {
      if (n > highest) { home = place; highest = n; }
      else if (n === highest) home = null;
    });
    if (!home || !(usable > 0)) return null;
    // Set aside the same energy for local travel at either starting charge.
    var arrivalReserve = usable * dailyReserve(options) / 100;
    function counts() { return {total:0, full:0, capped:0}; }
    function record(group, energy) {
      group.total++;
      if (2 * energy + arrivalReserve > usable + 1e-8) group.full++;
      if (2 * energy + arrivalReserve > usable * 0.9 + 1e-8) group.capped++;
    }
    var long = counts(), visits = counts(), measured = 0;
    trips.forEach(function (trip) {
      var pair = addresses.get(trip);
      if (!pair || pair.start !== home || pair.finish === home || !(trip.energy > 0)) return;
      var place = destinations.get(pair.finish) || {peak:0, longPeak:0, visits:counts()};
      destinations.set(pair.finish, place);
      place.peak = Math.max(place.peak, trip.energy);
      if (!Number.isFinite(trip.km) || trip.km <= 0) return;
      measured++;
      if (trip.km <= 50 * mile) return;
      place.longPeak = Math.max(place.longPeak, trip.energy);
      record(place.visits, trip.energy);
      record(visits, trip.energy);
    });
    if (!destinations.size) return null;
    var all = counts(), frequent = null, maxVisits = 1;
    destinations.forEach(function (place) {
      record(all, place.peak);
      if (!place.longPeak) return;
      record(long, place.longPeak);
      // Only single out a clear favourite with repeat visits.
      if (place.visits.total > maxVisits) {
        maxVisits = place.visits.total;
        frequent = place.visits;
      } else if (place.visits.total === maxVisits) frequent = null;
    });
    return {all:all, long:long, visits:visits, frequent:frequent, measured:measured};
  }

  // Illustrative I-PACE DC bands, rounded from the EVKX EV400 curve.
  // Integrate through each band, limiting both power and available space.
  var dcBands = [[0.1,60],[0.4,100],[0.5,80],[0.6,70],[0.7,60],[0.8,50],[0.9,35],[1,20]];
  function chargeGain(kw, hours, remaining, usable, ceiling) {
    var room = Math.max(0, ceiling - remaining);
    if (kw <= 11) return Math.min(room, kw * hours * 0.9);
    // Linear ramp from zero to the permitted power over two minutes.
    var ramp = 2 / 60;
    hours = hours < ramp ? hours * hours / (2 * ramp) : hours - ramp / 2;
    var added = 0;
    for (var i = 0; i < dcBands.length && hours > 0 && added < room; i++) {
      var band = dcBands[i];
      var space = Math.min(room, usable * band[0] - remaining) - added;
      if (space <= 0) continue;
      var power = Math.min(kw, band[1]) * 0.9;
      var gain = Math.min(space, hours * power);
      added += gain;
      hours -= gain / power;
    }
    return added;
  }

  function chargingBreaks(usable) {
    return {assessed:0, newlyAffected:0, missing:0, stops:0, rates:[2.3,7,11,50,100].map(function (kw) {
      return {kw:kw, example:chargeGain(kw,0.25,usable*0.2,usable,usable*0.9), covered:0, newlyCovered:0};
    })};
  }
  function assessBreaks(report, legs, usable, budget, reserve, rate, measured, newlyAffected, minimum) {
    if (legs.length < 2 || legs.some(function (leg) { return !leg.time; })) {
      report.missing++;
      return;
    }
    legs.sort(function (a,b) { return a.time.start - b.time.start; });
    var gaps = [];
    for (var i = 1; i < legs.length; i++) {
      var gap = (legs[i].time.start - legs[i-1].time.end) / 3600000;
      if (gap < 0) { report.missing++; return; }
      gaps.push(gap);
    }
    report.assessed++;
    if (newlyAffected) report.newlyAffected++;
    report.stops += gaps.filter(function (gap) { return gap > 0; }).length;
    report.rates.forEach(function (charger) {
      var remaining = budget;
      for (var n = 0; n < legs.length; n++) {
        if (n) {
          var gain = chargeGain(charger.kw, gaps[n-1], remaining, usable, budget);
          if (gain + 1e-8 >= minimum) remaining += gain;
        }
        remaining -= measured ? legs[n].energy : legs[n].km * rate;
        if (remaining < -1e-8) return;
      }
      if (remaining + 1e-8 >= reserve) {
        charger.covered++;
        if (newlyAffected) charger.newlyCovered++;
      }
    });
  }

  // Similar distances are a clue, not evidence of a shared destination.
  // Distances inside the model are in km. Apply one reserve per outing,
  // using the outing’s distance-weighted energy consumption, or a fraction of each scenario’s available charge.
  function compareReturns(data, options, capacity, health, reserveKm, reserveFraction, minimumPercent) {
    reserveFraction = reserveFraction || 0;
    var unit = options.unit === 'mi' ? mile : 1;
    var usable = capacity * health / 100;
    var linked = data.trips.some(function (t) { return t.outing; });
    var minimum = usable * (minimumPercent || 0) / 100;
    var breaks = chargingBreaks(usable);
    var journeys = new Map(), unmatched = 0;
    // Preview only. Never project inferred directions or hypothetical trips into saved records.
    var coverage = {local:0, outward:0, assessed:0, already:0, extra:0};
    function assessDeparture(t) {
      if (t.departure === 'local') coverage.local++;
      if (t.departure !== 'outward') return;
      coverage.outward++;
      if (!(usable > 0 && t.energy > 0 && isFinite(t.energy)) || (reserveKm && !(t.km > 0))) return;
      coverage.assessed++;
      var demand = 2 * t.energy + (reserveKm ? reserveKm * t.energy / t.km : 0);
      var available = usable * (1 - reserveFraction);
      if (demand > available + 1e-8) coverage.already++;
      else if (demand > available * 0.9 + 1e-8) coverage.extra++;
    }
    data.trips.forEach(function (t,i) {
      if (linked && !t.outing) { unmatched++; assessDeparture(t); return; }
      var key = linked ? t.outing : i;
      var j = journeys.get(key) || {km:0, energy:0, estimated:false, legs:[]};
      var km = isFinite(t.km) ? t.km : options.speed ? options.speed * unit * t.seconds / 3600 : NaN;
      if (linked) j.legs.push({time:tripTimes.get(t), energy:t.energy, km:km});
      j.km += km;
      j.estimated = j.estimated || !isFinite(t.km);
      j.energy += t.energy;
      journeys.set(key,j);
    });
    var complete = Array.from(journeys.values()).filter(function (j) { return j.km > 0; });
    var thresholds = [40*mile,20*mile,10*mile,0];
    var counts = [complete.length,0,0,0,0], distanceFull = [0,0,0,0];
    // Fixed comparison: total, below 10% at full charge, below 10% at 90%.
    var arrivalCharge10 = [complete.length,0,0];
    var estimated = 0;
    function arrivalBand(km) {
      if (km < -1e-8) return 4;
      if (km <= 10*mile + 1e-8) return 3;
      if (km < 20*mile - 1e-8) return 2;
      return km < 40*mile - 1e-8 ? 1 : 0;
    }
    var scenarios = [100,90,80,72].map(function (limit) {
      var arrivals = [0,0,0,0,0];
      var budget = usable * limit / 100;
      var buckets = new Map(), over = 0, extra = 0, added = 0;
      complete.forEach(function (j) {
        var measured = j.energy > 0 && isFinite(j.energy);
        var rate = measured ? j.energy / j.km : options.consumption ? options.consumption / (100*unit) : usable / (options.range*unit);
        var energy = measured ? j.energy : j.km * rate;
        arrivals[arrivalBand((budget-energy)/rate)]++;
        var demandBefore = energy + (reserveFraction ? usable * reserveFraction : reserveKm * rate);
        var demandAfter = energy + (reserveFraction ? budget * reserveFraction : reserveKm * rate);
        var before = demandBefore > usable + 1e-8, after = demandAfter > budget + 1e-8;
        // Apply the same charging preference to both sides of the comparison.
        var original = before ? Math.max(minimum, demandBefore - usable) : 0;
        var planned = after ? Math.max(Math.min(minimum, budget), demandAfter - budget) : 0;
        var delta = Math.max(0, planned - original);
        if (limit === 100 && energy > usable * 0.9 + 1e-8) arrivalCharge10[1]++;
        if (limit === 90) {
          if (linked && after) assessBreaks(breaks, j.legs, usable, budget, demandAfter - energy, rate, measured, !before, minimum);
          if (energy > budget * 0.9 + 1e-8) arrivalCharge10[2]++;
          if (!measured || j.estimated) estimated++;
          thresholds.forEach(function (km,i) {
            var need = energy + km * rate;
            if (need > usable + 1e-8) distanceFull[i]++;
            else if (need > budget + 1e-8) counts[i+1]++;
          });
        }
        if (after) over++;
        if (after && !before) extra++;
        added += delta;
        var distance = j.km / unit, bucket = Math.round(distance / 10);
        var g = buckets.get(bucket) || {total:0,affected:0,already:0,extra:0,min:Infinity,max:0};
        g.total++;
        g.min = Math.min(g.min,distance);
        g.max = Math.max(g.max,distance);
        if (before) g.already++;
        else if (after) g.affected++;
        g.extra += delta;
        buckets.set(bucket,g);
      });
      var groups = Array.from(buckets.values()).filter(function (g) {
        return g.total >= 2 && (g.affected || g.already);
      }).sort(function (a,b) { return b.affected-a.affected || b.extra-a.extra; });
      return {arrivals:arrivals,limit:limit,budget:budget,over:over,extra:extra,added:added,groups:groups};
    });
    return {linked:linked, home:homeReturns(data.trips,usable,options), breaks:breaks, coverage:coverage, unmatched:unmatched, omitted:journeys.size-complete.length,
      estimated:estimated, counts:counts, distanceFull:distanceFull, arrivalCharge10:arrivalCharge10, scenarios:scenarios};
  }

  function group(capLimit) {
    return { capLimit: capLimit, slow: 0, middle: 0, fast: 0, days: 0, extraDays: 0, longDays: 0, extraTrips: 0, longTrips: 0,
      bands: [0,1,2,3,4].map(function () {
        return { count: 0, metres: 0, seconds: 0, regenWh: 0, regenCount: 0, energyWh: 0, energyCount: 0, modelWh: 0 };
      }) };
  }

  function analyse(data, options) {
    var factor = options.unit === 'mi' ? mile : 1;
    var fullMetres = options.range * factor * 1000;
    var reserve = dailyReserve(options);
    var range = Math.round(fullMetres * (100 - reserve) / 100);
    var limited = Math.round(fullMetres * (90 - reserve) / 100);
    var speed = options.speed * factor;
    var change = instant(options.change, '00:00') / 86400000;
    if (options.capLimit === 'split' && !isFinite(change)) throw new Error('Choose the date the limit started.');
    if (!(Math.round(fullMetres) >= 10000 && Math.round(fullMetres) <= 1000000)) throw new Error('Enter your typical range before the limit.');
    if (data.needsSpeed && options.speed && !(speed > 0 && speed <= 200)) throw new Error('Enter a realistic overall average speed.');
    var groups = new Map(), days = new Map();
    function classify(g, metres, suffix) {
      if (metres > range) g['long' + suffix]++;
      else if (metres > limited) g['extra' + suffix]++;
    }
    rangeTrips(data, options.speed).forEach(function (trip) {
      var capLimit = capLimitFor(trip, options, change);
      if (!groups.has(capLimit)) groups.set(capLimit, group(capLimit));
      var g = groups.get(capLimit);
      var exactMetres = 1000 * (isFinite(trip.km) ? trip.km : speed * trip.seconds / 3600);
      var metres = Math.round(exactMetres);
      var index = limits.filter(function (n) { return metres >= Math.round(n * mile * 1000); }).length;
      var band = g.bands[index];
      if (isFinite(trip.speed)) {
        if (trip.speed < 20 * mile) g.slow++;
        else if (trip.speed < 45 * mile) g.middle++;
        else g.fast++;
      }
      if (isFinite(trip.regen)) { band.regenWh += Math.round(trip.regen * 1000); band.regenCount++; }
      band.count++;
      band.seconds += trip.seconds;
      band.metres += metres;
      if (isFinite(trip.energy)) { band.energyWh += Math.round(trip.energy * 1000); band.energyCount++; }
      else if (options.consumption) band.modelWh += Math.round(metres * options.consumption / (factor * 100));
      classify(g, metres, 'Trips');
      days.set(trip.day, {group: g, metres: (days.get(trip.day) || {metres: 0}).metres + exactMetres});
    });
    days.forEach(function (day) { day.group.days++; classify(day.group, Math.round(day.metres), 'Days'); });
    return { version: 1, dailyReserve:reserve, consumptionTenths: Math.round((options.consumption || 0) * 10), unit: options.unit, range: options.range, speed: data.needsSpeed ? options.speed || 0 : 0,
      groups: Array.from(groups.values()).sort(function (a,b) { return (b.capLimit || 0) - (a.capLimit || 0); }) };
  }
  // Only published, thresholded aggregates are eligible; do not infer the
  // condition of an individual battery from its model year.
  function sohSuggestion(stats, modelYear) {
    function valid(value) { return typeof value === 'number' && isFinite(value) && value >= 0 && value <= 100; }
    function point(row, count, scope) {
      if (!row || !Number.isInteger(count) || count < 10) return null;
      var median = row.medianReportedSoh, mean = row.averageReportedSoh;
      if (valid(median)) return {value:Math.round(median*10)/10, count:count, scope:scope, measure:'median'};
      if (valid(mean)) return {value:Math.round(mean*10)/10, count:count, scope:scope, measure:'mean'};
      return null;
    }
    if (stats && Array.isArray(stats.sohByModelYear) && /^20[0-9]{2}$/.test(String(modelYear))) {
      var cohort = stats.sohByModelYear.find(function (row) { return row && row.label === String(modelYear); });
      var suggestion = cohort && point(cohort, cohort.count, 'model-year');
      if (suggestion) return suggestion;
    }
    return stats && point(stats, stats.vehiclesWithSoh, 'all-model-years') || {value:95, scope:'illustrative'};
  }

  window.ipaceJourneys = {research:research,chargeGain:chargeGain, journeyAverages:journeyAverages, sohSuggestion:sohSuggestion, fullRange:fullRange, tagTrips:tagTrips, mergeBatches:mergeBatches, project:project, compareReturns:compareReturns, parse: parse, analyse: analyse, limits: limits, mile: mile};
}());
