import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function previewHostname(projectId, previewUrl) {
  if (!projectId) throw new Error("GCP_PROJECT_ID is required");

  const url = new URL(previewUrl);
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !hostname.startsWith(`${projectId}--`) ||
      !/^pr-[1-9][0-9]*-[a-z0-9]+\.web\.app$/.test(hostname.slice(projectId.length + 2))) {
    throw new Error("FIREBASE_PREVIEW_URL must be a Firebase Hosting preview URL for GCP_PROJECT_ID");
  }
  return hostname;
}

// A new PR must not invalidate sign-in links on other active previews.
// Keep only previously trusted, unexpired channel URLs plus this deployment.
export function mergeAuthorizedDomains(existing, hostname, projectId, active) {
  if (!active.has(hostname)) throw new Error("Preview URL does not match an active Hosting channel");
  const retained = existing.filter(domain =>
    !domain.startsWith(`${projectId}--pr-`) || !domain.endsWith(".web.app") || active.has(domain));
  return [...new Set([...retained, hostname])].sort();
}

export async function activePreviews(projectId, readPage, now = Date.now()) {
  const endpoint = new URL(`https://firebasehosting.googleapis.com/v1beta1/sites/${encodeURIComponent(projectId)}/channels`);
  const hosts = new Set();
  let page;
  do {
    page = await readPage(endpoint.toString());
    for (const channel of page.channels || []) {
      const id = channel.name?.split("/").pop();
      if (!/^pr-[1-9][0-9]*$/.test(id) || !(Date.parse(channel.expireTime) > now)) continue;
      const host = previewHostname(projectId, channel.url);
      if (host.startsWith(`${projectId}--${id}-`)) hosts.add(host);
    }
    if (page.nextPageToken) endpoint.searchParams.set("pageToken", page.nextPageToken);
  } while (page.nextPageToken);
  return hosts;
}

export function uploadCors(domains, active) {
  const previews = domains.filter(domain => active.has(domain)).map(domain => "https://" + domain);
  return [{
    origin: [...previews, "https://stage.ipace-owners.org", "http://localhost:8080", "http://localhost:5000"],
    method: ["GET", "HEAD", "PUT"], responseHeader: ["Content-Type", "ETag"], maxAgeSeconds: 3600
  }];
}

async function request(url, options, requiredPermission) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1000);
    if (response.status === 403) {
      throw new Error(
        `Identity Toolkit config request requires ${requiredPermission}; apply the staging OpenTofu IAM changes and retry: ${detail}`,
      );
    }
    throw new Error(`Identity Toolkit config request failed (${response.status}): ${detail}`);
  }
  return response.json();
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readAuthorizedDomains(endpoint, headers) {
  const config = await request(endpoint, { headers }, "firebaseauth.configs.get");
  return Array.isArray(config.authorizedDomains) ? config.authorizedDomains : [];
}

async function verifyAuthorizedDomain(endpoint, headers, hostname) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const authorizedDomains = await readAuthorizedDomains(endpoint, headers);
    if (authorizedDomains.includes(hostname)) {
      console.log(`Firebase Auth authorization verified for ${hostname}`);
      return;
    }
    if (attempt < 6) {
      await wait(attempt * 1000);
    }
  }
  throw new Error(`Firebase Auth authorization did not verify for ${hostname}`);
}

async function main() {
  const projectId = process.env.GCP_PROJECT_ID;
  const hostname = previewHostname(projectId, process.env.FIREBASE_PREVIEW_URL);
  const token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8" }).trim();
  const endpoint = `https://identitytoolkit.googleapis.com/admin/v2/projects/${encodeURIComponent(projectId)}/config`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const existingDomains = await readAuthorizedDomains(endpoint, headers);
  const active = await activePreviews(projectId, url => request(url, { headers }, "firebasehosting.channels.list"));
  const authorizedDomains = mergeAuthorizedDomains(existingDomains, hostname, projectId, active);
  if (process.env.PREVIEW_CORS_FILE) {
    writeFileSync(process.env.PREVIEW_CORS_FILE, JSON.stringify(uploadCors(authorizedDomains, active)));
  }

  if (JSON.stringify([...existingDomains].sort()) === JSON.stringify(authorizedDomains)) {
    console.log(`Firebase Auth already authorizes ${hostname}`);
    await verifyAuthorizedDomain(endpoint, headers, hostname);
    return;
  }

  await request(
    `${endpoint}?updateMask=authorizedDomains`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify({ name: `projects/${projectId}/config`, authorizedDomains }),
    },
    "firebaseauth.configs.update",
  );
  console.log(`Firebase Auth now authorizes ${hostname}`);
  await verifyAuthorizedDomain(endpoint, headers, hostname);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
