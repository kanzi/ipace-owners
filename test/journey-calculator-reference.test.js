const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {window: {}};
vm.runInNewContext(fs.readFileSync('src/assets/js/journey-analysis.js', 'utf8'), context);
const {compareReturns, fullRange, analyse, parse} = context.window.ipaceJourneys;

// Independent reference examples. All values are synthetic, with the exception of
// the published 84.7 kWh new usable-capacity specification. Expected values are
// literal, hand-checkable decimal arithmetic, not calculated by the code under test.
// Each scenario tuple is [available kWh, needs a top-up, newly needs a top-up,
// additional kWh relative to 100% including any pre-existing shortfall].
// Budget = new usable kWh × SoH × starting charge. With a 10% reserve, 90% of
// that budget is available for driving, so the 90% cap allows 81% of full usable
// energy for the trip. The extra kWh is the difference between the two shortfalls.
const options = {unit:'mi', range:200, speed:0, consumption:0, period:'unknown'};
const reference = [
  {name:'10% reserve: 1 Wh below capped threshold', energy:80.999, fraction:0.1,
    expected:[[100,0,0,0],[90,0,0,0],[80,1,1,8.999],[72,1,1,16.199]], warning:[1,0,0]},
  {name:'10% reserve: exactly fits 80% scenario', energy:72, fraction:0.1,
    expected:[[100,0,0,0],[90,0,0,0],[80,0,0,0],[72,1,1,7.2]], warning:[1,0,0]},
  {name:'10% reserve: exactly fits 72% scenario', energy:64.8, fraction:0.1,
    expected:[[100,0,0,0],[90,0,0,0],[80,0,0,0],[72,0,0,0]], warning:[1,0,0]},
  {name:'10% reserve: exactly at the capped 81 kWh threshold', energy:81, fraction:0.1,
    expected:[[100,0,0,0],[90,0,0,0],[80,1,1,9],[72,1,1,16.2]], warning:[1,0,0]},
  {name:'10% reserve: 1 Wh over capped threshold', energy:81.001, fraction:0.1,
    expected:[[100,0,0,0],[90,1,1,0.001],[80,1,1,9.001],[72,1,1,16.201]], warning:[1,0,1]},
  {name:'10% reserve: exactly at original 90 kWh threshold', energy:90, fraction:0.1,
    expected:[[100,0,0,0],[90,1,1,9],[80,1,1,18],[72,1,1,25.2]], warning:[1,0,1]},
  {name:'10% reserve: 1 Wh over original threshold is already affected', energy:90.001, fraction:0.1,
    expected:[[100,1,0,0],[90,1,0,9],[80,1,0,18],[72,1,0,25.2]], warning:[1,1,1]},
  {name:'10% reserve: full battery exhausted even before restriction', energy:100, fraction:0.1,
    expected:[[100,1,0,0],[90,1,0,9],[80,1,0,18],[72,1,0,25.2]], warning:[1,1,1]},
  {name:'20% reserve: exactly fits 72 kWh at 90%', energy:72, fraction:0.2,
    expected:[[100,0,0,0],[90,0,0,0],[80,1,1,8],[72,1,1,14.4]], warning:[1,0,0]},
  {name:'zero reserve: exactly exhausts capped battery', energy:90, fraction:0,
    expected:[[100,0,0,0],[90,0,0,0],[80,1,1,10],[72,1,1,18]], warning:[1,0,1]},
  {name:'zero reserve: already needs energy at full', energy:101, fraction:0,
    expected:[[100,1,0,0],[90,1,0,10],[80,1,0,20],[72,1,0,28]], warning:[1,1,1]},
  // Published fictional 88 + 88 mile return, 33.44 + 36.96 = 70.4 kWh.
  // At 95% SoH, 80.465 kWh is usable, 72.4185 kWh at the 90% cap;
  // 65.17665 kWh is available for driving with the 10% arrival reserve.
  {name:'Oxford–Littlehampton example at 95% SoH', capacity:84.7, health:95, fraction:0.1,
    legs:[{km:141.622272,energy:33.44,outing:1},{km:141.622272,energy:36.96,outing:1}],
    expected:[[80.465,0,0,0],[72.4185,1,1,5.22335],[64.372,1,1,12.4652],[57.9348,1,1,18.25868]], warning:[1,0,1]},
  {name:'same return at 90% SoH: already needs a top-up with reserve', capacity:84.7, health:90, fraction:0.1,
    legs:[{km:141.622272,energy:33.44,outing:1},{km:141.622272,energy:36.96,outing:1}],
    expected:[[76.23,1,0,0],[68.607,1,0,6.8607],[60.984,1,0,13.7214],[54.8856,1,0,19.20996]], warning:[1,1,1]},
  // 160 miles and 64 kWh = 0.4 kWh/mile; 20-mile reserve demands 8 kWh.
  {name:'fixed 20 mile reserve, exactly fits 90% charge', capacity:80, reserveKm:32.18688,
    legs:[{km:128.74752,energy:30,outing:1},{km:128.74752,energy:34,outing:1}],
    expected:[[80,0,0,0],[72,0,0,0],[64,1,1,8],[57.6,1,1,14.4]], warning:[1,0,0], counts:[1,1,0,0,0]},
  // Missing consumption: documented whole-return estimate of 40 kWh/100 miles.
  {name:'incomplete measured energy uses explicitly selected estimate', capacity:80, reserveKm:32.18688,
    options:{consumption:40}, legs:[{km:128.74752,energy:30,outing:1},{km:128.74752,energy:NaN,outing:1}],
    expected:[[80,0,0,0],[72,0,0,0],[64,1,1,8],[57.6,1,1,14.4]], warning:[1,0,0], estimated:1},
  {name:'no consumption: current range estimate, no second SoH deduction', capacity:100, health:80, fraction:0.1,
    legs:[{km:257.49504,energy:NaN}],
    expected:[[80,0,0,0],[72,0,0,0],[64,1,1,6.4],[57.6,1,1,12.16]], warning:[1,0,0], estimated:1},
  {name:'metric consumption 25 kWh/100 km', capacity:50, fraction:0.1,
    options:{unit:'km',consumption:25}, legs:[{km:160.9344,energy:NaN}],
    expected:[[50,0,0,0],[45,0,0,0],[40,1,1,4.2336],[36,1,1,7.8336]], warning:[1,0,0], estimated:1},
  {name:'equivalent imperial consumption 40.2336 kWh/100 mi', capacity:50, fraction:0.1,
    options:{consumption:40.2336}, legs:[{km:160.9344,energy:NaN}],
    expected:[[50,0,0,0],[45,0,0,0],[40,1,1,4.2336],[36,1,1,7.8336]], warning:[1,0,0], estimated:1},
  {name:'distance estimated from 2 hours at 50 mph, measured kWh retained', capacity:50, fraction:0.1,
    options:{speed:50}, legs:[{km:NaN,seconds:7200,energy:40}],
    expected:[[50,0,0,0],[45,0,0,0],[40,1,1,4],[36,1,1,7.6]], warning:[1,0,0], estimated:1},
  {name:'no velocity estimate: omit an entire linked outing with missing distance', capacity:80, fraction:0.1,
    legs:[{km:128.74752,energy:30,outing:1},{km:NaN,seconds:7200,energy:34,outing:1}],
    expected:[[80,0,0,0],[72,0,0,0],[64,0,0,0],[57.6,0,0,0]], warning:[0,0,0], omitted:1},
];
const decimal = n => Number(n.toFixed(6));
for (const row of reference) {
  test('reference calculation: ' + row.name, () => {
    const data = {trips:row.legs || [{km:160.9344,energy:row.energy}]};
    const actual = compareReturns(data,{...options,...row.options},row.capacity ?? 100,row.health ?? 100,
      row.reserveKm ?? 0,row.fraction ?? 0);
    assert.deepEqual(Array.from(actual.scenarios,s=>s.limit),[100,90,80,72]);
    assert.deepEqual(Array.from(actual.scenarios,s=>[decimal(s.budget),s.over,s.extra,decimal(s.added)]),row.expected);
    assert.deepEqual([...actual.arrivalCharge10],row.warning);
    assert.equal(actual.estimated,row.estimated ?? 0);
    assert.equal(actual.omitted,row.omitted ?? 0);
    if (row.counts) assert.deepEqual([...actual.counts],row.counts);
  });
}

// Independent boundary rows for 200-mile current full range and 180-mile cap.
// Two 90-mile trips on one day exactly fit; 181 miles on a day is newly affected;
// 201 exceeds the original range. Each trip and each driving day counted once.
const distanceRows = [
  {name:'90% exactly', legs:[180], expected:[0,0,0,0]},
  {name:'between cap and original', legs:[181], expected:[1,0,1,0]},
  {name:'100% exactly', legs:[200], expected:[1,0,1,0]},
  {name:'already over range', legs:[201], expected:[0,1,0,1]},
  {name:'sum of legs exactly at cap', legs:[90,90], expected:[0,0,0,0]},
  {name:'sum of legs newly affected', legs:[90,91], expected:[0,0,1,0]},
  {name:'sum of legs already affected', legs:[100,101], expected:[0,0,0,1]}
];
for (const row of distanceRows) {
  test('distance report: ' + row.name, () => {
    const csv = ['Start,End,Distance (miles)',...row.legs.map((d,i)=>`2025-01-01 0${i+1}:00,2025-01-01 0${i+2}:00,${d}`)].join('\n');
    const group = analyse(parse([csv]),options).groups[0];
    assert.deepEqual([group.extraTrips,group.longTrips,group.extraDays,group.longDays],row.expected);
  });
}

test('range basis: only new-car range is adjusted by battery wear', () => {
  for (const [range,health,basis,expected] of [[250,100,'new',250],[250,95,'new',238],[250,85,'new',213],[200,85,'current',200],[200,72,'current',200]]) {
    assert.equal(fullRange(range,health,basis),expected);
  }
});

test('aggregate shortfalls, additional top-ups and repeated trips use journeys, not legs', () => {
  // 3 returns at 100 mi; energy totals 80, 85, 95 kWh. At 10% reserve,
  // one already requires 5 kWh at full; at the cap, deficits are 0,4,14 kWh.
  const legs = [40,40,40,45,45,50].map((energy,i)=>({km:80.4672,energy,outing:Math.floor(i/2)+1}));
  const result = compareReturns({trips:legs},options,100,100,0,0.1);
  assert.deepEqual(Array.from(result.scenarios,s=>[decimal(s.budget),s.over,s.extra,decimal(s.added)]),
    [[100,1,0,0],[90,2,1,13],[80,3,2,39],[72,3,2,60.6]]);
  assert.deepEqual([...result.arrivalCharge10],[3,1,2]);
  const group = result.scenarios[1].groups[0];
  assert.deepEqual([group.total,group.affected,group.already,decimal(group.extra)],[3,1,1,13]);
});

// Test the actual downloadable fictional CSV through the same parse, tag and
// merge path as the member widget. It must continue to substantiate the article.
// Literal expected values for the 176-mile, 70.4 kWh example at each SoH.
const workedArticle = [
  [100,76.23,0,1,1.793],
  [95,72.4185,0,1,5.22335],
  [90,68.607,1,0,6.8607],
  [88.5,67.46355,1,0,6.746355],
  [85,64.7955,1,0,6.47955]
];
for (const [health,cappedBudget,fullOver,newlyAffected,additional] of workedArticle) {
  test('downloadable example at ' + health + '% SoH', async () => {
    context.crypto = require('node:crypto').webcrypto;
    context.TextEncoder = TextEncoder;
    const {tagTrips,mergeBatches} = context.window.ipaceJourneys;
    const data = parse([fs.readFileSync('public/downloads/oxford-littlehampton.csv','utf8')]);
    await tagTrips(data.trips,'fictional-reference-key');
    const linked = mergeBatches([], [data]);
    assert.equal(linked.trips.length,2);
    const model = compareReturns(linked,options,84.7,health,0,0.1);
    assert.equal(model.linked,true);
    assert.equal(model.counts[0],1);
    assert.equal(model.estimated,0);
    assert.equal(model.scenarios[0].over,fullOver);
    assert.equal(model.scenarios[1].over,1);
    assert.equal(model.scenarios[1].extra,newlyAffected);
    assert.equal(decimal(model.scenarios[1].budget),cappedBudget);
    assert.equal(decimal(model.scenarios[1].added),additional);
  });
}
