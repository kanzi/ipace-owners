# Campaign artwork sources

`archive.json` contains recovered image generation and editing prompts, grouped by media.
Compare the assets in each record with the final exports. Related explorations can include
discarded variations. Input photographs, personal file paths and chat logs stay outside Git
and Firestore. Keep the existing Markdown design notes alongside the recovered prompts.

For stills, the source match used original files or comparisons of downsampled pixels for
resized and JPEG exports. The Christmas and launch video briefs are historical references.
The exact inputs submitted to the video provider have not been independently confirmed.
The editable New Year Reel brief lives in `functions/firebase-go/instagram-new-year-2027-prompt.txt`
and is included at sync time. Its video uses the illustrated scene, particle animation, separately
rendered cards and existing sound effects. Generation alone cannot reproduce those finishes.

## Happy 2027

The last edit uses the owner's front view plus Vauxford's three 2018 I-PACE photographs on
Wikimedia Commons as visual references for car shape, colour and stance, under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
See [EV400 S](https://commons.wikimedia.org/wiki/File:2018_Jaguar_I-Pace_EV400_S_Front.jpg),
[EV400 AWD](https://commons.wikimedia.org/wiki/File:2018_Jaguar_I-Pace_EV400_AWD_Front.jpg)
and [EV400 AWD S](https://commons.wikimedia.org/wiki/File:2018_Jaguar_I-Pace_EV400_AWD_S_Front.jpg).
The generated gathering places five cars in an arc in front of the families. Gold sparks form
“HAPPY 2027” in upright Avenir Next above “We’ve come a long way”. The centre red car faces straight towards the camera. Fireworks fill the sky with a dark margin around the text. Keep the complete scene visible in
the portrait edit. Below “I-PACE OWNERS’ ADVOCACY GROUP”, keep “JOIN US” and “ipace-owners.org/join/” beside a static black-on-white QR code for `https://ipace-owners.org/join/` throughout all 15 seconds. Composite a real code with a four-module white border and verify it after export. Blend the lakeside scene into one continuous night sky. Carry firework trails past the lower leaves on both sides of HAPPY 2027, keeping the lettering clear. Let six spectators wave at different times with gentle shoulder, elbow and wrist movement while facing the display. Use one fixed circular gold wreath with only the text fading. Keep the motto and complete call to action inside the leaves and preserve the original review and publishing gates.

## Sync

Review the archive for private information before committing. After authenticating with
Google application default credentials, run from the repository root:

```sh
node scripts/sync-media-prompts.mjs staging
node scripts/sync-media-prompts.mjs production
```

Each command targets the named database matching its project. It creates immutable
`mediaPrompts/{id}-{sha256}` documents and verifies the stored fields. Reruns check existing
versions and add changed versions without deleting earlier ones. No default database,
automatic deployment writes, changes to campaign drafts or external generation requests.

## Reusing the I-PACE exterior

Use [ipace-ev400.json](ipace-ev400.json) for the original production EV400 with the
black grille. Start with `core` and add the visible angle from `front`, `side` or `rear`.
For a whole-car view, specify an eye-level camera, room beyond both bumpers and visible
tyres on the ground. Add `ownerFinish` only for the black example and `motion` for video.
Check trim, badging and wheels against the requested model year before substituting a later car.
The [Jaguar dimension drawing](https://www.jaguar.com/content/dam/jdx/pdfs/uk/wltp/Jaguar-I-PACE-TD-Insert-1X5902450000GBEN01P.pdf#page=4)
gives a 2,990 mm wheelbase and 4,682 mm overall length. In a true side view the distance
between axle centres should therefore be about 64% of the body length. Foreshortening
changes the apparent ratio in angled views.

The Instagram editor inserts only the core through **Add I-PACE details**. The media sync
reads all six sections directly. Keep the owner photographs, registration numbers, people
and location metadata out of the reference. Review final media against the reference
before use, including the front wing charge flap, the separate tail lamps and the tail profile.
