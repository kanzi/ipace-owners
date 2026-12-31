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
“Happy 2027” above the lake. Fireworks flank the text. Keep the complete scene visible in
the portrait edit and preserve the original review and publishing gates.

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
