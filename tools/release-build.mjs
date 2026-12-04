// Runs in CI (release.yml, `publish` job) after every plugin bundle and every
// sidecar binary has been built and downloaded into `downloaded/`. Computes
// SHA-256 for each artifact, fills in the manifest templates checked into
// each plugin's folder (manifest.plugin.json / manifest.service.json) with
// real version/URL/integrity, and writes everything CI needs to upload —
// renamed bundles, the filled manifests, and one aggregated catalog.json —
// into `release-assets/`.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const repo = process.env.GITHUB_REPOSITORY;
const tag = process.env.TAG;
const pluginId = process.env.PLUGIN_ID;
if (!repo || !tag || !pluginId) throw new Error('GITHUB_REPOSITORY, TAG, and PLUGIN_ID env vars are required');

// Tags are "<PLUGIN_ID>-vX.Y.Z" (each plugin branch releases independently —
// see main's README.md), not the old shared repo-wide "vX.Y.Z". Confirmed
// the hard way: redis-client-v1.0.0's first live release under the new
// per-plugin scheme left `tag.replace(/^v/, '')` untouched (the tag doesn't
// START with "v"), stamping the literal string "redis-client-v1.0.0" into
// both the manifest and catalog.json's "version" field instead of "1.0.0".
const versionPrefix = `${pluginId}-v`;
if (!tag.startsWith(versionPrefix)) {
  throw new Error(`Expected tag "${tag}" to start with "${versionPrefix}"`);
}
const version = tag.slice(versionPrefix.length);

// A tag like "redis-client-v1.3.0-beta.1" — the "-beta.N" suffix survives
// `tag.slice(versionPrefix.length)` above untouched, so `version` here is
// already the full semver-with-prerelease string. This ONLY decides which
// SHAPE the catalog entry below gets (nested under `beta`, or the normal
// root fields) — merge-catalog-entry.mjs is what actually keeps a beta
// release from clobbering the existing stable entry (or vice versa).
const isBeta = /-beta\.\d+$/.test(version);

const releaseUrl = (asset) => `https://github.com/${repo}/releases/download/${tag}/${asset}`;
const sha256 = (filePath) => createHash('sha256').update(readFileSync(filePath)).digest('hex');

mkdirSync('release-assets', { recursive: true });

// One plugin lives here: apps/devtool-plugin (id from its manifest, which must equal PLUGIN_ID).
const PLUGINS = [{ id: pluginId, bin: null }];

const catalog = { version, generatedAt: new Date().toISOString(), plugins: [] };

for (const { id, bin } of PLUGINS) {
  const dir = 'apps/devtool-plugin';

  // --- kind: "plugin" (webview bundle) ---
  const bundleAsset = `${id}-bundle.mjs`;
  // build-plugins uploads with path `plugins/*/dist/bundle.mjs`; actions/upload-artifact
  // strips the matched glob's common ancestor (`plugins/`) from the archive, so the
  // artifact's own layout is `<id>/dist/bundle.mjs`, not `plugins/<id>/dist/bundle.mjs`.
  copyFileSync('downloaded/bundles/bundle.mjs', `release-assets/${bundleAsset}`);
  if (JSON.parse(readFileSync(`${dir}/manifest.plugin.json`, 'utf-8')).id !== id) throw new Error('manifest id must equal PLUGIN_ID');
  const pluginManifest = JSON.parse(readFileSync(`${dir}/manifest.plugin.json`, 'utf-8'));
  pluginManifest.version = version;
  pluginManifest.entry = releaseUrl(bundleAsset);
  pluginManifest.integrity = sha256(`release-assets/${bundleAsset}`);
  const pluginManifestAsset = `${id}-plugin.manifest.json`;
  writeFileSync(`release-assets/${pluginManifestAsset}`, JSON.stringify(pluginManifest, null, 2));

  // --- kind: "service" (sidecar binary), one target per file found — only
  // when this plugin has one (Tier-A-only plugins don't). ---
  let serviceManifestUrl = null;
  let targets = [];
  if (bin) {
    const serviceManifest = JSON.parse(readFileSync(`${dir}/manifest.service.json`, 'utf-8'));
    serviceManifest.version = version;
    serviceManifest.targets = {};
    for (const triple of TARGET_TRIPLES) {
      const ext = triple.includes('windows') ? '.exe' : '';
      const srcName = `${bin}-${triple}${ext}`;
      const srcPath = `downloaded/sidecars/${srcName}`;
      try {
        readFileSync(srcPath);
      } catch {
        continue; // this release's matrix doesn't build every triple — see release.yml
      }
      copyFileSync(srcPath, `release-assets/${srcName}`);
      serviceManifest.targets[triple] = { url: releaseUrl(srcName), sha256: sha256(srcPath) };
    }
    const serviceManifestAsset = `${id}-service.manifest.json`;
    writeFileSync(`release-assets/${serviceManifestAsset}`, JSON.stringify(serviceManifest, null, 2));
    serviceManifestUrl = releaseUrl(serviceManifestAsset);
    targets = Object.keys(serviceManifest.targets);
  }

  const variant = { version, pluginManifestUrl: releaseUrl(pluginManifestAsset), serviceManifestUrl, targets };
  const meta = { id, label: pluginManifest.label, description: pluginManifest.description, icon: pluginManifest.icon, keywords: pluginManifest.keywords };

  // A beta release's catalog entry carries ONLY `beta` — no root-level
  // version/pluginManifestUrl/etc. It's intentionally incomplete on its
  // own (developer-desktop-utils's `toMarketPlugin` requires root fields
  // to accept an entry at all): merge-catalog-entry.mjs is the step that
  // grafts this onto the plugin's EXISTING stable entry, never publishes
  // it standalone. A plugin's first-ever release therefore can't be a
  // beta — merge-catalog-entry.mjs enforces that with a clear error
  // instead of silently producing a catalog entry the host would drop.
  catalog.plugins.push(isBeta ? { ...meta, beta: variant } : { ...meta, ...variant });
}

writeFileSync('release-assets/catalog.json', JSON.stringify(catalog, null, 2));
console.log(`Staged ${readdirSync('release-assets').length} release assets.`);
