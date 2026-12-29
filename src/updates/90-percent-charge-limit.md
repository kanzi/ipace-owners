---
title: "What does a 90% charge limit mean for a regular family journey?"
date: 2026-12-25
summary: "Would you now need to stop for a charge on a regular visit to a retired relative in Littlehampton? We use two illustrative journeys in InControl format to show how our H570, H571 and H572 impact calculator works."
description: "Follow a fictional Oxford to Littlehampton return journey through the I-PACE impact calculator and download the sample InControl CSV."
layout: update.njk
eyebrow: High-voltage battery campaigns
seoType: article
heroImage: /images/seaside-journey.jpg
heroImageAlt: "Vintage travel-poster-style illustration of an orange Jaguar I-PACE beside a seaside pier."
---

Imagine you live in Oxford and regularly drive to visit a relative who has retired to Littlehampton, on the Sussex coast. You want to get home with at least 10% of the available charge left, before Jaguar’s first low-charge warning. Do you now need to spend some of that visit finding a charger?

Even with a relatively healthy battery at 95% State of Health, our example leaves **about 25 miles (12.5%) on an unrestricted full charge, but only 5 miles (2.8%) with the 90% limit**. At 90% State of Health, the capped estimate falls short of home by about 4.5 miles. Either way, you need to plan a charging stop with the cap.

That’s the question we built the impact calculator to answer. We compare the same journey at 100% and 90% for owners affected by [H570, H571 or H572](/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls). We apply the limit once, even if your car has had more than one of these campaigns. H572 is the latest stage in a much longer [history of high-voltage battery campaigns and recalls](/updates/jlr-hv-filings-around-the-globe/#from-h264-to-h572), starting with H264 in 2019 and including H441 and H484. Earlier campaigns did not all impose the same restriction or address the same defect.

## Try the impact calculator: early access

See how the 90% restriction could affect the regular journeys you actually make, using your own InControl exports and an adjustable battery State of Health.

1. [Join the group](/join/) if you have not already done so.
2. Sign in to [your Account](/member/account/), choose **Edit preferences**, tick **I want to try new member features before wider release**, and save your changes.
3. Once approved, sign out and back in to refresh your access.

<h2 id="how-to-use">How to use the Journey Impact Calculator</h2>

1. **Export your journeys.** In the InControl app, choose a date range and request an export. InControl emails you a file containing up to **300 journeys**. Save the attachment.
2. **Check the date range.** If the file has 300 journeys, split that period into shorter ranges and export again. Overlap the dates by a day, for example 1–15 January and 15–31 January. The calculator automatically counts trips with the same start and end times once.
3. **Analyse your trips.** [Open the calculator](/member/dashboard/#journey-impact-calculator), select your car and drop in the files for that car. Choose **Analyse**. The headline shows how many extra return journeys would need a top-up with the 90% limit.
4. **Come back later.** Choose **Save Privately**. Next time, select the same car and choose **View saved results** or **Add journeys**. After adding files, analyse and save again. **Share my results** is optional and separate from saving privately.

The calculator estimates full-charge range from battery health, usable capacity and energy use. Where the files can’t give us an average, we assume 40 kWh per 100 miles for energy use or 30 mph for trips with only times. Choose **Adjust assumptions** to enter your own figures, then **Analyse again**.

Your original files, locations and precise journey times remain on your device. You can preview your results without submitting them; saving journeys privately and contributing to group statistics are separate choices. Use the slider to change SoH, including an initial same-model-year estimate when enough members have reported readings and you have not supplied your own. Estimates do not override vehicle-specific recall or safety advice.

<a class="btn btn--primary" href="/member/account/">Register interest in early access</a>

## What does InControl tell us?

These are two fictional entries in the format of an InControl journey export, not a member's actual journey. Oxford to Littlehampton is [about 87 miles by road](https://www.rome2rio.com/s/Oxford/Littlehampton); we allow 88 miles each way for the specific start and destination.

- **Oxford to Littlehampton, 9 am to 11.15 am.** The car covers 88 miles at 38 kWh per 100 miles. It uses 88 × 38 ÷ 100 = **33.44 kWh**.
- **Littlehampton to Oxford, 4 pm to 6.15 pm.** The car covers 88 miles at 42 kWh per 100 miles. It uses 88 × 42 ÷ 100 = **36.96 kWh**.

[Download the two sample journeys (CSV)](/downloads/oxford-littlehampton.csv)

The calculator looks for consecutive trips that take you back to your most frequent starting area. Here, that’s Oxford. It links the two legs and adds them together. We’ve used **70.4 kWh over 176 miles**, or 70.4 ÷ 176 = **0.4 kWh per mile**. This averages 40 kWh per 100 miles, within [Jaguar’s own published combined WLTP figure of 35.4–40.6 kWh per 100 miles](https://www.jaguar.com/en-gb/jdx/electric-cars/public-charging.html). Actual consumption varies with conditions; the example is not a measured WLTP test.

## How much charge do we need?

We use Jaguar’s [first low-charge warning at 10%](https://www.jaguar.com/en-us/jdx/all-models/i-pace/electric-vehicles/faqs.html) as the planning benchmark. We aim to return with at least 10% of the energy available in each scenario, not to rely on the last part of the battery. The reserve is applied once, at home.

Jaguar’s [technical specification](https://www.jaguar.com/content/dam/jdx/pdfs/uk/wltp/Jaguar-I-PACE-TD-Insert-1X5902400000GBEN01P.pdf#page=2) distinguishes 90 kWh gross battery capacity from 84.7 kWh usable when new. That is before accounting for battery ageing or a recall restriction. Start with an optimistic 95% State of Health (SoH) and the same consumption and battery health in both cases.

- **Unrestricted full charge:** 84.7 × 0.95 = 80.465 kWh. After the drive, 10.065 kWh remains, equivalent to **about 25 miles left (12.5%)** at our example consumption. That meets our 10% reserve of 8.05 kWh.
- **With the 90% limit:** 80.465 × 0.90 = 72.4185 kWh. After the drive, just over 2 kWh remains, equivalent to **about 5 miles left (2.8%)** on paper. It falls short of our 10% reserve of 7.24 kWh.

To arrive home with at least 10% of the capped battery available, we’d need to add **about 5.2 kWh** along the way (70.4 − 0.9 × 72.4185), before allowing for charging losses. With no cap, we could do the same trip without an additional stop and finish above the warning threshold.

The same principle applies to any regular journey: if the outward leg used 45% of the unrestricted usable charge, it now uses half the capped energy. The same energy on the way back leaves **zero reserve**. If the return needs more energy, you cannot complete it without charging. At a 10% arrival reserve, the maximum comparable round-trip energy falls from 90% to 81% of the unrestricted usable charge. A same-energy outward leg above 40.5% can therefore consume too much to retain that reserve under the cap; actual recorded returns are a fairer measure than assuming both legs use the same energy.

## Why can a larger reserve mean fewer additional top-ups?

Suppose you’d get back with 30 miles left from a full charge and 15 miles from a 90% charge. With a 20-mile reserve, only the 90% start requires a top-up. With a 40-mile reserve, both starts require one. The table counts that journey in both totals, so it adds nothing to the **Additional top-ups** column at 40 miles.

## How far could I drive in a day?

The Daily Distance Check adds up all trips starting on the same calendar day. It assumes you don’t charge between trips. Under **Adjust assumptions**, the daily and home reserve slider shows how many miles or kilometres you’re setting aside. It starts at 10% of your car’s estimated full range.

For example, with a 200-mile range, you’d keep 20 miles in reserve. That leaves **180 miles from a full charge** or **160 miles from a 90% start**. Our 176-mile day would need a top-up only with the limit. The check for recorded return journeys uses its own arrival reserve and energy readings.

Your slider setting stays on your device. If you share results, we use a standard 10% reserve for everyone’s daily distance figures.

## What if I needed to get home?

We use your most frequent starting address as a guess for home. We look at direct trips from there and count each destination once. We show drives over 50 miles from home separately, using the recorded one-way distance. For each destination, we use the drive that took the most energy in that group.

We also count each longer visit using the energy you used that time. If one destination stands out as your most frequent repeat visit, we show how often you’d need to charge on that round trip. These figures stay on your device.

We assume you turned straight back and used the same energy coming home. By default, we aim to get you home with **10% charge left** to ease range anxiety and leave enough for an essential local trip or two. That leaves 80 percentage points for the round trip if you start at 90%, or 90 if you start at 100%. With a full-charge range of 200 miles, the remaining 10% represents about 20 miles. This calculation stays on your device and uses its own reserve.

## Could you charge during a stop you already make?

For return journeys that need a top-up at 90%, we check the time between trips. Starting at 20%, a 15-minute stop could add about 0.5 kWh at 2.3 kW, 1.6 kWh at 7 kW or 10.5 kWh at 50 kW. We allow 10% for losses and stop adding energy at 90%. We also check you could reach each stop and finish with your chosen reserve.

Under **Charging Costs**, the minimum top-up starts at 25% of your battery’s current usable capacity. For example, if you have 60 kWh available, a stop must allow you to add at least 15 kWh. At 7 kW that takes about 2 hours 23 minutes including losses. Set the minimum to 0% to count shorter stops too. Your arrival reserve stays the same.

These are optimistic estimates. We assume a suitable charger is available for the whole break. For rapid charging we assume a two-minute ramp-up and use a simplified [I-PACE charging curve](https://evkx.net/models/jaguar/i-pace/i-pace_ev400/chargingcurve/) to account for slower charging as the battery fills. Temperature, battery condition and the charger can change the actual speed. We model a 150 kW charger at up to 100 kW and show 11 kW AC for [I-PACEs that support it](https://media.jlr.com/archive-jaguar/news/2020/06/jaguar-i-pace-now-smarter-better-connected-and-faster-charging).

A gap in your records doesn’t prove you charged. This comparison uses the original files on your device and leaves the group results unchanged.

## Battery ageing and the recall limit are separate

Our [Evidence Dashboard](/evidence-dashboard/) gives us a better starting point than a guess. At 14:28 UTC on 26 December 2026, it recorded 314 eligible State of Health readings from 300 of the 1,735 registered cars. Using the latest reading per car, the mean was **88.5%**.

| Latest reported SoH | Cars | Share of cars with readings |
| --- | ---: | ---: |
| 90–100% | 201 | 67% |
| 80–89.9% | 72 | 24% |
| 70–79.9% | 20 | 6.7% |
| Below 70% | 7 | 2.3% |

Two thirds of the cars with readings are at 90% or above, but the average is pulled below 90%. Our 95% worked example deliberately favours a healthier battery; 90% is closer to the reported mean. These are voluntary, consented, potentially self-reported measurements across model years, not a representative sample of the affected recall population; the exact median is not available from these grouped figures. The dashboard continues to update.

{% include "partials/live-soh-summary.njk" %}

| State of Health | Estimated unrestricted usable energy | Estimated energy at 90% limit |
| ---: | ---: | ---: |
| 100% | 84.7 kWh | 76.2 kWh |
| 95% | 80.5 kWh | 72.4 kWh |
| 90% | 76.2 kWh | 68.6 kWh |
| 88.5% (reported mean) | 75.0 kWh | 67.5 kWh |
| 85% | 72.0 kWh | 64.8 kWh |

At 90% SoH, the unrestricted estimate leaves about 15 miles after our round trip, but the capped battery has only 68.6 kWh available against 70.4 kWh needed. That is a shortfall of about **4.5 miles**, even before allowing any reserve. At the reported mean of 88.5% SoH, the capped shortfall is about **7.3 miles**, or 9.7 kWh short of the 10% charge reserve.

At 85% SoH, for instance, the combination leaves about 76.5% of the original usable energy, of which the cap accounts for another 7.2 kWh. A 64.8 kWh capped battery cannot cover our 70.4 kWh trip: the theoretical shortfall is about 14 miles. These are not distances anyone should try to test by running the battery down.

This is an illustrative model, not a BMS measurement. It assumes that SoH scales original usable capacity and that the recall limit applies to that estimated capacity. Actual buffers, temperature, charging calibration and battery condition may differ. Do not deduct degradation or the cap again from a capacity figure that already reflects them. [JLR’s H572 filing](https://static.nhtsa.gov/odi/rcl/2026/RCLRPT-26V067-4840.pdf#page=5) says the car and InControl will label the revised maximum as 100%; that does not restore the lost energy.

## Why the last few miles matter

A range prediction is not a promise of distance. Jaguar’s [range FAQ](https://www.jaguar.com/en-us/jdx/all-models/i-pace/electric-vehicles/faqs.html) explains that temperature, climate control and speed affect consumption, and describes an initial low-charge alert at 10% battery charge, not 10 miles. The predicted range can change more quickly than the miles driven, for example when joining a motorway or encountering cold weather.

This is not just a theoretical concern. In February 2021, Jaguar issued [service action H293](https://static.nhtsa.gov/odi/tsbs/2021/MC-10187964-0001.pdf#page=1) for a small set of MY2019 cars in North America: rapid loss of indicated range during driving was one possible symptom, and the action provided for battery diagnostics and replacement of cells found to be out of balance, free of charge. That was a specific service action, not the H572 recall.

A [PistonHeads owner account from January 2024](https://www.pistonheads.com/gassing/topic.asp?f=47&h=0&i=20&opo=True&t=2025985) describes starting a 21-mile drive with 28 miles displayed, entering Low Power Mode, and eventually stopping at the charger. A [2019 Green Car Reports road test](https://www.greencarreports.com/news/1122209_2019-jaguar-i-pace-electric-car-range-why-the-short-circuit) also reported unexpectedly rapid reductions in displayed range and charge. These are individual experiences before H572, not a measured fleet-wide failure rate or evidence that the new recall caused them.

The [I-PACE handbook’s Low Power Mode section (2023 handbook extract)](https://blownfuse.co/jaguar/i-pace/2023-jaguar-i-pace-my-electric-vehicle-guide-owners-manual/) also describes automatic activation at very low charge, without specifying a universal percentage or distance. The 10% warning is published by Jaguar; it is not a claimed Low Power Mode activation threshold. It can turn off cabin heating and cooling, heated seats and steering wheel, audio, touchscreen and head-up display, while limiting acceleration and adjusting suspension settings. Ventilation and demisting remain available. Check the [Jaguar iGuide for your own model year and specification](https://www.ownerinfo.jaguar.com/).

We would also like to hear from owners who have experienced cruise control or adaptive Matrix LED lighting becoming unavailable at low charge, or a rapid loss of indicated range. We have not established a universal mileage threshold or whether these particular features are disabled by Low Power Mode. If you have already experienced this, please record the warning, indicated charge and range, model year and software campaign in your [member vehicle history](/member/dashboard/). Do not deliberately run the battery down to reproduce it.

This is why we compare journeys against Jaguar’s own first low-charge warning rather than assuming every last mile is usable. The early-access calculator is designed to default to that 10% charge reserve, with alternative charge and distance reserves available. A lower reserve can make a journey look possible on paper while leaving little room for changing conditions, unavailable features or a diversion to a working charger. Plan conservatively and follow vehicle-specific safety guidance and recall instructions.

## When does the calculator count a new top-up?

We flag a journey when an unrestricted full charge covers the drive and leaves at least 10% of its available energy, but a capped full charge falls below 10% of its available energy. So the result here is **1 of 1 return journeys** newly falling below the warning reserve.

At 95% SoH the unrestricted car can consume up to 72.42 kWh before reaching that reserve; the capped car can consume only 65.18 kWh. At 90% SoH, both scenarios need a top-up to retain 10%, but the capped car needs about 8.7 kWh versus 1.8 kWh unrestricted. We distinguish journeys **newly below** the reserve from those already below it and those that exceed the entire capped energy budget; zero newly affected journeys does not mean zero impact.

The calculator assumes no charging between legs. It uses recorded energy where available, or works it out from consumption as we did here. If data is missing, it can estimate distance from time and speed, or energy from your consumption or range settings. If it can’t match any returns, it shows individual legs instead.

These figures estimate when you might want to stop. They can’t tell us whether you actually plugged in at Littlehampton.
