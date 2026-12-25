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

In our example, you’d get home with **30 miles left on a full charge, or 11 miles if you started at 90%**. You can still make the trip either way. What changes is whether you can keep those 20 miles in hand.

That’s the question we built the impact calculator to answer. We compare the same journey at 100% and 90% for owners affected by [H570, H571 or H572](/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls). We apply the limit once, even if your car has had more than one of these campaigns.

## What does InControl tell us?

These are two fictional entries in the format of an InControl journey export. We’ve used round distances to make the sums easy to follow.

- **Winchester to Brighton, 9 am to 11 am.** The car covers 80 miles at 38 kWh per 100 miles. It uses 80 × 38 ÷ 100 = **30.4 kWh**.
- **Brighton to Winchester, 4 pm to 6 pm.** The car covers 80 miles at 42 kWh per 100 miles. It uses 80 × 42 ÷ 100 = **33.6 kWh**.

[Download the two sample journeys (CSV)](/downloads/winchester-brighton.csv)

The calculator looks for consecutive trips that take you back to your most frequent starting area. Here, that’s Winchester. It links the two legs and adds them together. We’ve used **64 kWh over 160 miles**, or 64 ÷ 160 = **0.4 kWh per mile**.

## How much charge do we need?

We allow for the 20 miles we want left at home just once, at the end of the round trip. At 0.4 kWh per mile, that’s another 8 kWh. So we need **72 kWh** for the drive and our reserve.

Suppose the battery had 80 kWh of usable capacity when new and its state of health is now 95%. A full charge today gives us 80 × 0.95 = **76 kWh**. We use the same battery health in both cases.

- **Starting at 100%** gives us 76 kWh. After the drive, 76 − 64 = 12 kWh remains. Divide by 0.4 and we have **30 miles left**.
- **Starting at 90%** gives us 76 × 0.90 = 68.4 kWh. After the drive, 68.4 − 64 = 4.4 kWh remains. Divide by 0.4 and we have **11 miles left**.

To get home with our 20-mile reserve, we’d need to add **3.6 kWh** to the battery along the way (72 − 68.4).

## When does the calculator count a new top-up?

We count a journey only when a full charge covers the drive and your chosen reserve, but a 90% charge falls short. So the result here is **1 of 1 return journeys** with a 20-mile reserve.

Choose 10 miles and the result drops to zero. Choose 40 miles and it’s also zero, because even a full charge would have left us 10 miles short of that target. Each reserve answers a separate question.

The calculator assumes no charging between legs. It uses recorded energy where available, or works it out from consumption as we did here. If data is missing, it can estimate distance from time and speed, or energy from your consumption or range settings. If it can’t match any returns, it shows individual legs instead.

These figures estimate when you might want to stop. They can’t tell us whether you actually plugged in at Brighton.
