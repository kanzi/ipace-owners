const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync('src/assets/js/journey-analysis.js', 'utf8'), context);
const {parse, analyse} = context.window.ipaceJourneys;
test('SoH suggestion uses published model-year median, then all-car aggregate, then illustration', () => {
  const suggest = context.window.ipaceJourneys.sohSuggestion;
  const snapshot = {vehiclesWithSoh:300, averageReportedSoh:88.5, medianReportedSoh:90.1, sohByModelYear:[
    {label:'2021',count:60,medianReportedSoh:91.2,averageReportedSoh:89},
    {label:'2022',count:9,medianReportedSoh:99},
    {label:'2020',count:50,medianReportedSoh:null,averageReportedSoh:88}
  ]};
  assert.equal(suggest(snapshot,'2021').value,91.2);
  assert.equal(suggest(snapshot,'2021').measure,'median');
  assert.equal(suggest(snapshot,'2022').scope,'all-model-years');
  assert.equal(suggest(snapshot,'2022').value,90.1);
  assert.equal(suggest(snapshot,'2020').value,88);
  assert.equal(suggest({vehiclesWithSoh:300,averageReportedSoh:88.5},'2021').value,88.5);
  assert.equal(suggest({vehiclesWithSoh:9,averageReportedSoh:90},'2021').value,95);
  assert.equal(suggest({vehiclesWithSoh:100,averageReportedSoh:null},'2021').value,95);
  assert.equal(suggest(null,'2021').scope,'illustrative');
});

const options = {unit:'mi', range:200, speed:50, consumption:35, capLimit:null};
const legacy = '1234567890123,"01/04/2025","22:00","02/04/2025","00:00","Secret, Lane","Private ""building""\nroad"';
const header = 'Start Date,Start Time,End Date,End Time,Distance (miles),Energy Used (kWh),GPS';
const measured = (date,start,end,mi,kwh) => [date,start,date,end,mi,kwh,'Private GPS'].join(',');

test('InControl seven-column CSV keeps only day, elapsed time and numeric measurements in memory', () => {
  const data = parse(['\uFEFF'+legacy+'\r\n',legacy]);
  assert.equal(data.duplicates,1);
  assert.equal(data.trips.length,1);
  assert.equal(data.needsSpeed,true);
  assert.equal(data.trips[0].seconds,7200);
  assert.doesNotMatch(JSON.stringify(data),/Secret|Private|1234567890123/);
  const summary = analyse(data, options);
  assert.equal(summary.groups[0].bands[3].modelWh,35000);
  assert.equal(summary.groups[0].bands[3].energyCount,0);
  assert.doesNotMatch(JSON.stringify(summary), /Secret|Private|GPS|1234567890123|22:00|2025|day"|change/);
  assert.equal(analyse(data,{...options,speed:0}).groups.length,0);
  assert.equal(analyse(data,{...options,speed:undefined}).groups.length,0);
  assert.throws(() => analyse(data,{...options,speed:-1}),/speed/);
});

test('count a round trip once per driving day and do not compound an existing cap', () => {
  const rows = [header, measured('01/01/2025','01:00','03:00',70,30),measured('01/01/2025','12:00','14:00',100,34),
    measured('02/01/2025','06:00','10:00',160,61), measured('03/01/2025','06:00','10:00',180,68),
    measured('04/01/2025','06:00','10:00',201,69)];
  const summary = analyse(parse([rows.join('\n')]), {...options,capLimit:'split',change:'2025-01-02'});
  const [before,after] = summary.groups;
  assert.equal(summary.speed,0);
  assert.equal(before.capLimit,100);
  assert.equal(before.extraDays,1);
  assert.equal(before.extraTrips,0);
  assert.equal(before.bands[3].energyWh,64000);
  assert.equal(after.days,3);
  assert.equal(after.extraTrips,1);
  assert.equal(after.longDays,1);
  assert.equal(after.extraDays,1);
  assert.doesNotMatch(JSON.stringify(summary),/2025|Private|GPS|01:00/);
});

test('fixed bands include boundary values and equivalent metric exports', () => {
  const data = parse([[header,...[1,5,20,60,150].map((d,i)=>measured('01/01/2025','0'+i+':00','0'+(i+1)+':00',d,0))].join('\n')]);
  assert.equal(analyse(data,options).groups[0].bands.every(b=>b.count===1),true);
  const metric = parse(['Start;End;Distance (km);Energy (kWh)\n2025-03-04 13:00;2025-03-04 14:00;12,5;2,4']);
  const b = analyse(metric,{...options,unit:'km'}).groups[0].bands[1];
  assert.equal(b.metres,12500);
  assert.equal(b.energyWh,2400);
});

test('reject unusable files and impossible dates, prefer measured data for duplicates', () => {
  for(const bad of ['', 'x,y,z',legacy.replace('01/04','31/02'),legacy+'"',legacy.replace('02/04','01/04')]) {
    assert.throws(()=>parse([bad]));
  }
  const data = parse([legacy,[header,'01/04/2025,22:00,02/04/2025,00:00,50,15,x','bad'].join('\n')]);
  assert.equal(data.skipped,1);
  assert.equal(data.duplicates,1);
  assert.equal(data.needsSpeed,false);
  assert.equal(data.trips[0].energy,15);
  assert.throws(()=>analyse(data,{...options,capLimit:'split',change:''}),/date/);
});

test('time fields can precede dates or hold entire timestamps', () => {
  for (const csv of [
    'Start Time,End Time,Start Date,End Date\n06:00,07:20,01/04/2025,01/04/2025',
    'Start Time,End Time\n2025-04-01 06:00,2025-04-01 07:20',
    'Trip Start Time,Trip End Time,Trip Start Date,Trip End Date\n06:00,07:20,01/04/2025,01/04/2025'
  ]) assert.equal(parse([csv]).trips[0].seconds, 4800);
});

test('estimate blank distances alongside measured legs, but skip invalid values', () => {
  const csv = [header, measured('01/04/2025','06:00','07:30',70,30),
    measured('01/04/2025','13:00','15:00',' ',32),
    measured('01/04/2025','16:00','17:00','bad',10)].join('\n');
  const data = parse([csv]);
  assert.equal(data.skipped,1);
  assert.equal(data.needsSpeed,true);
  const summary = analyse(data,options);
  assert.equal(summary.speed,50);
  assert.equal(summary.groups[0].extraDays,1);
  assert.equal(summary.groups[0].extraTrips,0);
  assert.equal(summary.groups[0].bands[3].energyWh,62000);
});

test('app CSV and saved portal JSON overlap without leaking locations or double counting regeneration', () => {
  const app = '\uFEFFStart date,Start time,End date,End time,Start location,Start coordinates,End location,End coordinates,Duration (HH:MM),Distance(miles),Average speed(mph),Energy Regenerated(kWh),Efficiency(kWh/100miles)\n01/04/2025,22:00,02/04/2025,00:00,Secret,"51.23,-1.45",Private,"51.77,-1.88",02:00,100,50,3.5,38';
  const portal = JSON.stringify([{journeyId:9876543210123,startAddress:'Private',endAddress:'Secret',
    startDateInUserFormat:'01/04/2025',endDateInUserFormat:'02/04/2025',startTimeInUserFormat:'22:00',endTimeInUserFormat:'00:00',
    tripDistance:'100',distanceUnit:'miles',tripDurationFormatted:'02:00',tripAverageSpeed:'50',speedUnit:'mph',
    energyRegenerated:'3.5',energyRegeneratedUnit:'kWh',averageEnergyConsumption:'38',averageEnergyConsumptionUnit:'kWh/100miles',
    tripEfficiency:'0.0',efficiencyUnit:'mpg'}]);
  for (const files of [[app],[portal],[legacy,app,portal],[portal,legacy,app]]) {
    const data = parse(files);
    assert.equal(data.duplicates,files.length-1);
    assert.equal(data.trips.length,1);
    assert.equal(data.needsSpeed,false);
    const summary = analyse(data,{...options,consumption:0});
    assert.doesNotMatch(JSON.stringify([data,summary]), /Secret|Private|51\.23|9876543210123|2025|22:00/);
    const g = summary.groups[0];
    assert.equal(g.fast,1);
    assert.equal(g.bands[3].energyWh,38000);
    assert.equal(g.bands[3].regenWh,3500);
    assert.equal(g.bands[3].modelWh,0);
  }
});

test('metric consumption is per 100 km, zero rate is unavailable and malformed JSON stays private', () => {
  const data = parse(['Start;End;Distance (km);Average speed (km/h);Efficiency (kWh/100km)\n2025-01-01 10:00;2025-01-01 11:00;50;50;20,2\n2025-01-02 10:00;2025-01-02 11:00;26;26;0']);
  assert.equal(data.trips[0].energy,10.1);
  assert.ok(Number.isNaN(data.trips[1].energy));
  const g = analyse(data,{...options,unit:'km'}).groups[0];
  assert.equal(g.middle,1);
  assert.equal(g.slow,1);
  assert.throws(()=>parse(['[{"startAddress":"Private"']),/Could not read the JSON/);
  assert.throws(()=>parse(['{}']),/JSON list/);
});

test('overlapping exports merge across saves without exporting time, location or file data', async () => {
  context.crypto = require('node:crypto').webcrypto;
  context.TextEncoder = TextEncoder;
  const {tagTrips, mergeBatches, project} = context.window.ipaceJourneys;
  const first = parse([legacy]);
  const second = parse([[header,'01/04/2025,22:00,02/04/2025,00:00,50,15,Secret',
    '02/04/2025,11:00,02/04/2025,12:00,30,10,Secret'].join('\n')]);
  await tagTrips(first.trips, 'one');
  await tagTrips(second.trips, 'one');
  const saved = project(mergeBatches([], [first]), options);
  assert.equal(saved[0].metres, -1);
  const combined = mergeBatches(saved, [second]);
  assert.equal(combined.trips.length, 2);
  assert.equal(combined.overlap[0], 1);
  const rows = project(combined, {...options, capLimit:'split',change:'2025-04-02'});
  assert.equal(rows[0].key, saved[0].key);
  assert.equal(rows[0].capLimit, null);
  assert.equal(rows[1].capLimit, 90);
  assert.equal(rows[0].metres, 80467);
  assert.equal(rows[0].energyWh, 15000);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['capLimit','dayKey','energyWh','key','metres','regenWh','seconds','speedTenths']);
  assert.match(rows[0].dayKey, /^[a-f0-9]{32}$/);
  assert.notEqual(rows[0].dayKey, rows[1].dayKey);
  assert.equal(mergeBatches(rows,[second]).duplicates,2);
  await tagTrips(first.trips,'two');
  assert.notEqual(first.trips[0].key,rows[0].key);
  assert.notEqual(first.trips[0].dayKey,rows[0].dayKey);
});

test('70–80% SoH scales new range once and leaves current real range alone', () => {
  const {fullRange, compareReturns} = context.window.ipaceJourneys;
  for (const health of [70,75,80]) {
    assert.equal(fullRange(200,health,'new'),health * 2);
    assert.equal(fullRange(200,health,'current'),200);
    const values = compareReturns({trips:[{km:100,energy:65}]},options,100,health,0).scenarios;
    assert.equal(values[1].budget,health * 0.9);
    assert.equal(values[1].extra,health===70?1:0);
  }
});

test('optional speed never turns a partial return day into a short trip', () => {
  const data = parse([[header,measured('01/02/2025','08:00','10:00',170,60),
    measured('01/02/2025','12:00','13:00','',5),measured('02/02/2025','08:00','10:00',170,60)].join('\n')]);
  const opts = {...options,speed:0};
  const summary = analyse(data,opts);
  assert.equal(summary.groups[0].days,1);
  assert.equal(summary.groups[0].extraDays,1);
  assert.equal(summary.groups[0].extraTrips,1);
  assert.equal(analyse(data,options).groups[0].days,2);
});

const {compareReturns,mergeBatches,project,mile} = context.window.ipaceJourneys;
test('out-of-order overlapping imports link overnight returns, stopovers and separate same-day returns', async () => {
  context.crypto = require('node:crypto').webcrypto;
  context.TextEncoder = TextEncoder;
  const csv = header + ',Start location,End location';
  const a = measured('01/02/2025','16:00','18:00',80,30)+',Base,Away';
  const b = measured('02/02/2025','08:00','09:00',3,1)+',Away,Other';
  const c = measured('02/02/2025','09:30','11:00',80,31)+',Other,Base';
  const d = measured('02/02/2025','12:30','14:00',80,31)+',Base,Away';
  const e = measured('02/02/2025','15:30','17:00',83,31)+',Away,Base';
  const batches = [[csv,b,c,d,e],[csv,a,b]].map(rows=>parse([rows.join('\n')]));
  for (const batch of batches) await context.window.ipaceJourneys.tagTrips(batch.trips,'sample');
  const merged=mergeBatches([],batches);
  const rows=project(merged,options);
  assert.doesNotMatch(JSON.stringify(rows),/Base|Away|Other|GPS|2025-02/);
  assert.equal(rows.length,5);
  assert.equal(rows[0].outing,rows[4].outing);
  assert.notEqual(rows[0].outing,rows[2].outing);
  for (const data of [merged,mergeBatches(rows,[])]) {
    const model=compareReturns(data,options,84,85,20*mile);
    assert.deepEqual([...model.counts],[2,0,2,2,0]);
    assert.equal(model.scenarios[1].extra,2);
    assert.equal(model.scenarios[1].groups[0].total,2);
    assert.ok(Math.abs(model.scenarios[1].added-2*(62*183/163-64.26))<0.001);
    assert.equal(compareReturns(data,options,84,85,0).scenarios[1].extra,0);
  }
});

test('distance reserve compares each threshold independently, including exact equality and kilometre inputs', () => {
  const data={trips:[{km:80*mile,energy:80},{km:96*mile,energy:96}]};
  for (const unit of ['mi','km']) {
    const model=compareReturns(data,{...options,unit},100,100,10*mile);
    assert.equal(model.linked,false);
    assert.deepEqual([...model.counts],[2,0,1,0,1]);
    assert.deepEqual([...model.distanceFull],[2,1,1,0]);
    assert.deepEqual(Array.from(model.distanceFull,(n,i)=>n+model.counts[i+1]),[2,2,1,1]);
    assert.equal(model.scenarios[1].over,1);
    assert.equal(model.scenarios[1].extra,0);
    assert.equal(model.scenarios[1].added,10);
  }
});

test('10% of each scenario budget preserves the warning reserve; fixed counts are independent of selected option', () => {
  const data = {trips:[81,82,90,91,100].map(energy=>({km:energy*mile,energy}))};
  const result=compareReturns(data,options,100,100,0,0.1);
  assert.deepEqual([...result.arrivalCharge10],[5,2,4]);
  assert.equal(result.scenarios[0].over,2);
  assert.equal(result.scenarios[1].over,4);
  assert.equal(result.scenarios[1].extra,2);
  assert.equal(result.scenarios[1].added,28);
  const distance=compareReturns(data,options,100,100,20*mile);
  assert.deepEqual([...distance.arrivalCharge10],[5,2,4]);
  const conservative=compareReturns(data,options,100,100,0,0.2);
  assert.equal(conservative.scenarios[0].over,5);
  assert.equal(conservative.scenarios[1].extra,0);
  assert.deepEqual([...conservative.arrivalCharge10],[5,2,4]);
  const sample=compareReturns({trips:[{km:88*mile,energy:33.44,outing:1},{km:88*mile,energy:36.96,outing:1}]},options,84.7,95,0,0.1);
  assert.deepEqual([...sample.arrivalCharge10],[1,0,1]);
  assert.equal(sample.scenarios[1].extra,1);
  assert.equal(sample.scenarios[1].added.toFixed(1),'5.2');
});

test('a missing distance excludes the whole return and a broken chain cannot become a return', () => {
  const trips=[{km:80*mile,energy:33,outing:1},{km:NaN,seconds:7200,energy:34,outing:1},{km:8,energy:3}];
  const model=compareReturns({trips},{...options,speed:0},84,85,0);
  assert.equal(model.omitted,1);
  assert.equal(model.unmatched,1);
  assert.equal(model.counts[0],0);
  const csv=[header+',Start location,End location',measured('01/02/2025','08:00','10:00',85,34)+',Base,Away',
    measured('01/02/2025','16:00','18:00',85,34)+',Elsewhere,Base'];
  const batch=parse([csv.join('\n')]);
  batch.trips.forEach(t=>{t.key=t.start;});
  assert.equal(compareReturns(mergeBatches([],[batch]),options,84,85,0).linked,false);
});

test('arrival distances put 40 and 20 in the higher bands, exactly 10 in critical and a deficit in charging required', () => {
  const trips = [60,80,85,90,100,101].map(mi=>({km:mi*mile,energy:mi}));
  const result=compareReturns({trips},options,100,100,20*mile);
  assert.deepEqual([...result.scenarios[0].arrivals],[1,1,1,2,1]);
  assert.deepEqual([...result.scenarios[1].arrivals],[0,1,0,3,2]);
});

test('automatic assumptions weight energy by distance and speed by time without treating gaps as zero', () => {
  const averages = context.window.ipaceJourneys.journeyAverages;
  const measured = averages([
    {km: 10, seconds: 600, energy: 4},
    {km: 90, seconds: 6600, energy: 16},
    {km: 50, seconds: 3600, energy: NaN},
    {km: NaN, seconds: 1800, energy: 20},
  ]);
  assert.equal(measured.kwhPerKm, 0.2);
  assert.equal(measured.kmh, 50);
  assert.equal(averages([{seconds: 600, speed: 35}]).kmh, 35);
  assert.equal(averages([{seconds: 600}]).kmh, null);
  assert.equal(averages([{km: 1, energy: 100}]).kwhPerKm, null);
});

test('local legs and possible returns stay separate from recorded returns and saved data', async () => {
  context.crypto = require('node:crypto').webcrypto;
  context.TextEncoder = TextEncoder;
  const batch = parse([[header + ',Start location,End location',
    measured('01/02/2025','08:00','09:00',20,8)+',Base,Away',
    measured('01/02/2025','09:30','10:00',20,8)+',Away,Base',
    measured('01/02/2025','10:30','11:00',2,1)+',Base,Base',
    measured('01/02/2025','12:30','14:00',80,38)+',Base,Away',
    measured('02/02/2025','12:30','14:00',80,41)+',Base,Other'
  ].join('\n')]);
  await context.window.ipaceJourneys.tagTrips(batch.trips,'sample');
  const data = mergeBatches([], [batch]);
  const model = compareReturns(data,options,80,100,0,0);
  assert.equal(model.counts[0],1);
  assert.deepEqual({...model.coverage},{local:1,outward:2,assessed:2,already:1,extra:1});
  assert.equal(compareReturns(data,options,80,100,0,0.1).coverage.already,2);
  assert.doesNotMatch(JSON.stringify(project(data,options)),/departure|coverage|outward|local/);
});

test('charging breaks respect timing, usable headroom, arrival reserve and saved privacy', async () => {
  context.crypto = require('node:crypto').webcrypto;
  context.TextEncoder = TextEncoder;
  async function compare(out, back, date='01/02/2025', reserve=0, minimum=0) {
    const batch = parse([[header + ',Start location,End location',
      measured(date,'09:15','10:15',70,back)+',Away,Base',
      measured('01/02/2025','08:00','09:00',70,out)+',Base,Away'
    ].join('\n')]);
    await context.window.ipaceJourneys.tagTrips(batch.trips,'test');
    const data = mergeBatches([],[batch]);
    const saved = project(data,options);
    assert.doesNotMatch(JSON.stringify(saved),/start|end|break|time|gap/i);
    assert.equal(compareReturns(mergeBatches(saved,[]),options,100,100,0,reserve).breaks.missing,1);
    return compareReturns(data,options,100,100,0,reserve,minimum).breaks;
  }
  const short = await compare(42,42,undefined,0.1);
  assert.equal(short.newlyAffected,1);
  assert.deepEqual(Array.from(short.rates,r=>r.newlyCovered),[0,0,0,1,1]);
  const threshold = await compare(42,42,undefined,0.1,25);
  assert.equal(threshold.rates[4].covered,0);
  const data = {trips:[{km:100,energy:94},{km:100,energy:105}]};
  const plan = compareReturns(data,options,100,100,0,0,25);
  assert.equal(plan.scenarios[1].added,25);
  assert.equal(plan.scenarios[1].extra,1);
  const overnight = await compare(55,55,'02/02/2025');
  assert.equal(overnight.newlyAffected,0);
  assert.equal(overnight.rates[0].covered,1);
  for (const report of [await compare(91,4),await compare(4,91)]) {
    assert.equal(report.rates[4].covered,0);
  }
});

test('home estimates use direct journeys, distinct addresses and the highest demand per destination', async () => {
  context.crypto = require('node:crypto').webcrypto;
  context.TextEncoder = TextEncoder;
  const rows = [['House','Shop',40],['House','School',15],['House','School',40.2],['HOUSE','Clinic',45],['House','Park',46],['Clinic','Work',60]];
  const batch = parse([[header + ',Start location,End location', ...rows.map(([a,b,n],i) =>
    measured('0'+(i+1)+'/02/2025','08:00','09:00',80,n)+','+a+','+b)].join('\n')]);
  await context.window.ipaceJourneys.tagTrips(batch.trips,'test');
  const data = mergeBatches([],[batch]);
  // A fixed 10% on arrival allows exactly 80 or 90 kWh of travel on a 100 kWh battery.
  const result = compareReturns(data,options,100,100,0);
  assert.equal(compareReturns(data,{...options,dailyReserve:5},100,100,0).home.all.capped,2);
  assert.deepEqual({...result.home.all},{total:4,full:1,capped:3});
  assert.deepEqual({...result.home.long},{total:4,full:1,capped:3});
  assert.deepEqual({...result.home.visits},{total:5,full:1,capped:3});
  assert.deepEqual({...result.home.frequent},{total:2,full:0,capped:1});
  assert.doesNotMatch(JSON.stringify(result.home),/House|Shop|School|Clinic/);
  assert.deepEqual({...compareReturns(data,{...options,unit:'km',range:200*mile},100,100,0,0.1).home},{...result.home});
  assert.deepEqual({...compareReturns(data,{...options,range:100},100,100,0).home},{...result.home});
  assert.doesNotMatch(JSON.stringify(data),/House|Shop|School|Clinic/);
  assert.equal(compareReturns(mergeBatches(project(data,options),[]),options,100,100,0).home,null);
});

test('DC charging ramps up, tapers at higher charge and stops at the cap', () => {
  const gain = context.window.ipaceJourneys.chargeGain;
  const low = gain(100,0.25,16,80,72);
  assert.ok(low < 22.5 && low > 16);
  assert.ok(gain(100,0.25,52,80,72) < low);
  assert.equal(gain(150,0.25,16,80,72),low);
  assert.equal(gain(100,0.25,71,80,72),1);
  assert.equal(gain(100,0,16,80,72),0);
  assert.equal(gain(7,0.25,16,80,72),1.575);
});

test('long drives exclude unknown distances and exactly 50 miles, and handle tied favourites', () => {
  const rows = [['Park',50,48],['School',51,39],['School',80,43],['Park',60,20],['Park',61,25],['Shop','',47]];
  const data = parse([[header + ',Start location,End location', ...rows.map(([place,mi,kwh],i) =>
    measured('0'+(i+1)+'/02/2025','08:00','09:00',mi,kwh)+',House,'+place)].join('\n')]);
  const home = compareReturns(data,options,100,100,0).home;
  assert.deepEqual({...home.all},{total:3,full:2,capped:3});
  assert.deepEqual({...home.long},{total:2,full:0,capped:1});
  assert.deepEqual({...home.visits},{total:4,full:0,capped:1});
  assert.equal(home.frequent,null);
});

test('research deduplicates overlapping exports and only groups country, season and cap', () => {
  const e = context.window.ipaceJourneys;
  const csv = ['Start date,Start time,End date,End time,Start location,End location,Distance(km),Energy Regenerated(kWh),Efficiency(kWh/100km),Temperature C,Elevation gain m,Elevation loss m',
    ...Array.from({length:6},(_,i)=> (i+1)+'/12/2024,08:00,' + (i+1)+'/12/2024,09:00,"Private road, France","Secret place, Germany",40,1,20,-2,50,30')].join('\n');
  const batch = parse([csv]);
  batch.trips.forEach(t=>{ t.key = String(t.start); t.dayKey = t.day; });
  const data = e.mergeBatches([], [batch,batch]);
  const result = e.research(data,{capLimit:'90'},87);
  assert.equal(result.latestSohBand,85);
  const g = result.profiles[0];
  assert.equal(g.country,'FR');
  assert.equal(g.crossBorder,true);
  assert.equal(g.season,'DJF');
  assert.equal(g.trips,6);
  assert.equal(g.seconds,21600);
  assert.equal(g.temperatureC.sum,-12);
  assert.equal(g.gainM.sum,300);
  assert.equal(g.lossM.sum,180);
  assert.equal(g.energyWh.sum,48000);
  assert.equal(g.regenWh.sum,6000);
  assert.doesNotMatch(JSON.stringify(result),/Private|Secret|2024|key|address|vehicle|user/i);
  assert.equal(e.research({trips:data.trips.slice(0,4)}, {}, 90),undefined);
});

test('JLR imports energy totals once and excludes locations, IDs and unsupported units', () => {
  const trip = {journeyId:'private',startLocation:{latitude:123},startTime:'2026-03-29T00:30:00.100Z',
    endTime:'2026-03-29T01:30:00.200Z',distance:{value:45,unit:'km'},
    energyUsed:{value:12,unit:'kWh'},averageSpeed:{value:45,unit:'km/h'}};
  const batch = parse([], [trip, trip]);
  assert.equal(batch.duplicates,1);
  assert.equal(batch.trips[0].energy,12);
  assert.equal(batch.trips[0].speed,45);
  assert.equal(batch.trips[0].seconds,3600);
  assert.equal(batch.trips[0].km,45);
  assert.doesNotMatch(JSON.stringify(batch), /latitude|private/);
  trip.energyUsed.unit = 'Wh';
  assert.ok(Number.isNaN(parse([], [trip]).trips[0].energy));
  trip.distance.unit = 'mi';
  assert.throws(() => parse([], [trip]), /No usable/);
});
