const assert = require("node:assert/strict");
const { test } = require("node:test");

test("accepts a preview URL belonging to the staging Firebase project", async () => {
  const { previewHostname } = await import("../scripts/authorize-firebase-preview-domain.mjs");

  assert.equal(
    previewHostname(
      "ipace-owners-staging",
      "https://ipace-owners-staging--pr-20-ef2wibc5.web.app/member/account/",
    ),
    "ipace-owners-staging--pr-20-ef2wibc5.web.app",
  );
});

test("rejects domains outside the current Firebase project", async () => {
  const { previewHostname } = await import("../scripts/authorize-firebase-preview-domain.mjs");

  assert.throws(
    () => previewHostname("ipace-owners-staging", "https://attacker--pr-20.web.app"),
    /Firebase Hosting preview URL/,
  );
  assert.throws(
    () => previewHostname("ipace-owners-staging", "https://stage.ipace-owners.org"),
    /Firebase Hosting preview URL/,
  );
});

test("replaces stale PR domains without dropping permanent domains", async () => {
  const { mergeAuthorizedDomains } = await import("../scripts/authorize-firebase-preview-domain.mjs");
  const hostname = "ipace-owners-staging--pr-20-ef2wibc5.web.app";

  assert.deepEqual(
    mergeAuthorizedDomains(
      [
        "localhost",
        "ipace-owners-staging.web.app",
        "ipace-owners-staging--pr-19-old.web.app",
        hostname,
      ],
      hostname,
      "ipace-owners-staging",
      new Set([hostname]),
    ),
    ["ipace-owners-staging--pr-20-ef2wibc5.web.app", "ipace-owners-staging.web.app", "localhost"],
  );
});

test("retain active trusted previews for sign-in and media across pages, excluding expired or unrelated channels", async () => {
  const { activePreviews, mergeAuthorizedDomains, uploadCors, previewHostname } =
    await import("../scripts/authorize-firebase-preview-domain.mjs");
  const project = "ipace-owners-staging";
  const host = n => `${project}--pr-${n}-abc.web.app`;
  const channel = (n, expires = "2026-12-25") => ({
    name: `sites/${project}/channels/pr-${n}`, url: "https://" + host(n), expireTime: expires
  });
  const pages = [
    {channels: [channel(234), channel(233, "2026-12-01")], nextPageToken: "more"},
    {channels: [channel(235), channel(236), {name:"sites/example/channels/live"}]}
  ];
  const active = await activePreviews(project, url => {
    if (pages.length === 1) assert.equal(new URL(url).searchParams.get("pageToken"), "more");
    return pages.shift();
  }, Date.parse("2026-12-19"));
  const domains = mergeAuthorizedDomains(["localhost", host(233), host(234)], host(235), project, active);
  assert.deepEqual(domains, [host(234), host(235), "localhost"]);
  assert.deepEqual(uploadCors(domains, active)[0].origin.slice(0, 2), ["https://" + host(234), "https://" + host(235)]);
  assert.throws(() => mergeAuthorizedDomains(domains, host(233), project, active), /active Hosting/);
  assert.throws(() => previewHostname(project, `https://${project}--pr-234-abc.other.web.app`));
});
