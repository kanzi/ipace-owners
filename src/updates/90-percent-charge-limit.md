---
title: "What does a 90% charge limit mean for a day out?"
date: 2026-12-25
summary: "Would you need to stop for a charge on the way home from Brighton? We use two sample InControl journeys to show how our H570, H571 and H572 impact calculator works."
description: "Follow a Winchester to Brighton return journey through the I-PACE impact calculator and download the sample InControl CSV."
layout: update.njk
eyebrow: H570 · H571 · H572
seoType: article
heroImage: /images/winchester-brighton.jpg
heroImageAlt: "An orange Jaguar I-PACE on the seafront with Brighton Palace Pier in the background."
---

You live in Winchester and you’re taking the family to Brighton for the day. You like to get home with at least 20 miles left. Do you need to find a charger while you’re there?

In our example, you’d get home with **about 31 miles left on an unrestricted full charge, or 12 miles with the 90% limit**. On these assumptions, both cover the distance. Only the unrestricted case leaves the 20 miles we wanted in hand.

That’s the question we built the impact calculator to answer. We compare the same journey at 100% and 90% for owners affected by [H570, H571 or H572](/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls). We apply the limit once, even if your car has had more than one of these campaigns.

## What does InControl tell us?

These are two fictional entries in the format of an InControl journey export. We’ve used round distances to make the sums easy to follow.

- **Winchester to Brighton, 9 am to 11 am.** The car covers 80 miles at 38 kWh per 100 miles. It uses 80 × 38 ÷ 100 = **30.4 kWh**.
- **Brighton to Winchester, 4 pm to 6 pm.** The car covers 80 miles at 42 kWh per 100 miles. It uses 80 × 42 ÷ 100 = **33.6 kWh**.

[Download the two sample journeys (CSV)](/downloads/winchester-brighton.csv)

The calculator looks for consecutive trips that take you back to your most frequent starting area. Here, that’s Winchester. It links the two legs and adds them together. We’ve used **64 kWh over 160 miles**, or 64 ÷ 160 = **0.4 kWh per mile**.

## How much charge do we need?

We allow for the 20 miles we want left at home just once, at the end of the round trip. At 0.4 kWh per mile, that’s another 8 kWh. So we need **72 kWh** for the drive and our reserve.

Jaguar’s [technical specification](https://www.jaguar.com/content/dam/jdx/pdfs/uk/wltp/Jaguar-I-PACE-TD-Insert-1X5902400000GBEN01P.pdf#page=2) distinguishes 90 kWh gross battery capacity from 84.7 kWh usable when new. That is before accounting for battery ageing or a recall restriction. In this example, assume 90% State of Health (SoH) and the same consumption and battery health in both cases.

- **Unrestricted full charge:** 84.7 × 0.90 = 76.23 kWh. After the drive, 12.23 kWh remains, equivalent to **about 31 miles left** at our example consumption.
- **With the 90% limit:** 76.23 × 0.90 = 68.607 kWh. After the drive, 4.607 kWh remains, equivalent to **about 12 miles left**.

To get home with our 20-mile reserve, we’d need to add **about 3.4 kWh** to the battery along the way (72 − 68.607).

## Battery ageing and the recall limit are separate

Our [Evidence Dashboard](/evidence-dashboard/) gives us a better starting point than a guess. At 14:28 UTC on 26 December 2026, it recorded 314 eligible State of Health readings from 300 of the 1,735 registered cars. Using the latest reading per car, the mean was **88.5%**.

| Latest reported SoH | Cars | Share of cars with readings |
| --- | ---: | ---: |
| 90–100% | 201 | 67% |
| 80–89.9% | 72 | 24% |
| 70–79.9% | 20 | 6.7% |
| Below 70% | 7 | 2.3% |

Two thirds of the cars with readings are at 90% or above, but the average is pulled below 90%. We use 90% as a rounded, illustrative case close to the reported mean, rather than assume 95%. These are voluntary, consented, potentially self-reported measurements across model years, not a representative sample of the affected recall population; the exact median is not available from these grouped figures. The dashboard continues to update.

{% include "partials/live-soh-summary.njk" %}

| State of Health | Estimated unrestricted usable energy | Estimated energy at 90% limit |
| ---: | ---: | ---: |
| 100% | 84.7 kWh | 76.2 kWh |
| 95% | 80.5 kWh | 72.4 kWh |
| 90% | 76.2 kWh | 68.6 kWh |
| 88.5% (reported mean) | 75.0 kWh | 67.5 kWh |
| 85% | 72.0 kWh | 64.8 kWh |

At 95% SoH, the capped estimate leaves approximately 21 miles after our round trip: only just enough for the 20-mile reserve, with little margin above that reserve for additional consumption. At the reported mean of 88.5% SoH, it leaves about 9 miles, or around 4.5 kWh short of our target reserve.

At 85% SoH, for instance, the combination leaves about 76.5% of the original usable energy, of which the cap accounts for another 7.2 kWh. With our 64 kWh trip, the capped estimate would leave barely 2 miles at the example consumption. That is not a sensible reserve.

This is an illustrative model, not a BMS measurement. It assumes that SoH scales original usable capacity and that the recall limit applies to that estimated capacity. Actual buffers, temperature, charging calibration and battery condition may differ. Do not deduct degradation or the cap again from a capacity figure that already reflects them. [JLR’s H572 filing](https://static.nhtsa.gov/odi/rcl/2026/RCLRPT-26V067-4840.pdf#page=5) says the car and InControl will label the revised maximum as 100%; that does not restore the lost energy.

## Why the last few miles matter

A range prediction is not a promise of distance. Jaguar’s [range FAQ](https://www.jaguar.com/en-us/jdx/all-models/i-pace/electric-vehicles/faqs.html) explains that temperature, climate control and speed affect consumption, and describes an initial low-charge alert at 10% battery charge, not 10 miles. The predicted range can change more quickly than the miles driven, for example when joining a motorway or encountering cold weather.

This is not just a theoretical concern. In February 2021, Jaguar issued [service action H293](https://static.nhtsa.gov/odi/tsbs/2021/MC-10187964-0001.pdf#page=1) for a small set of MY2019 cars in North America: rapid loss of indicated range during driving was one possible symptom, and the action provided for battery diagnostics and replacement of cells found to be out of balance, free of charge. That was a specific service action, not the H572 recall.

A [PistonHeads owner account from January 2024](https://www.pistonheads.com/gassing/topic.asp?f=47&h=0&i=20&opo=True&t=2025985) describes starting a 21-mile drive with 28 miles displayed, entering Low Power Mode, and eventually stopping at the charger. A [2019 Green Car Reports road test](https://www.greencarreports.com/news/1122209_2019-jaguar-i-pace-electric-car-range-why-the-short-circuit) also reported unexpectedly rapid reductions in displayed range and charge. These are individual experiences before H572, not a measured fleet-wide failure rate or evidence that the new recall caused them.

The [I-PACE handbook’s Low Power Mode section (2023 handbook extract)](https://blownfuse.co/jaguar/i-pace/2023-jaguar-i-pace-my-electric-vehicle-guide-owners-manual/) also describes automatic activation at very low charge. It can turn off cabin heating and cooling, heated seats and steering wheel, audio, touchscreen and head-up display, while limiting acceleration and adjusting suspension settings. Ventilation and demisting remain available. Check the [Jaguar iGuide for your own model year and specification](https://www.ownerinfo.jaguar.com/).

We would also like to hear from owners who have experienced cruise control or adaptive Matrix LED lighting becoming unavailable at low charge, or a rapid loss of indicated range. We have not established a universal mileage threshold or whether these particular features are disabled by Low Power Mode. If you have already experienced this, please record the warning, indicated charge and range, model year and software campaign in your [member vehicle history](/member/dashboard/). Do not deliberately run the battery down to reproduce it.

This is why our calculator lets you choose a reserve rather than assuming every last mile is usable. A lower reserve can make a journey look possible on paper while leaving little room for changing conditions, unavailable features or a diversion to a working charger. Plan conservatively and follow vehicle-specific safety guidance and recall instructions.

## When does the calculator count a new top-up?

We count a journey only when a full charge covers the drive and your chosen reserve, but a 90% charge falls short. So the result here is **1 of 1 return journeys** with a 20-mile reserve.

Choose 10 miles and the result drops to zero. Choose 40 miles and it’s also zero, because even an unrestricted full charge would leave us about 9 miles short of that target. Neither result is a recommendation to drive with such a low reserve. Each reserve answers a separate question.

The calculator assumes no charging between legs. It uses recorded energy where available, or works it out from consumption as we did here. If data is missing, it can estimate distance from time and speed, or energy from your consumption or range settings. If it can’t match any returns, it shows individual legs instead.

These figures estimate when you might want to stop. They can’t tell us whether you actually plugged in at Brighton.
