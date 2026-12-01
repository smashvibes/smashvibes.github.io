#!/usr/bin/env node
/**
 * Imports one event's photo folder into the site.
 *
 *   npm run event:import -- <slug> "<path to the photo folder>" --name <file-name stem>
 *       [--team IMG_1,IMG_2] [--winners IMG_3] [--cover IMG_1]
 *
 * The sibling of import-gallery.mjs, for the pages under /events/. The folder is a flat
 * set of phone photos, usually HEIC straight off an iPhone. Originals never go into the
 * repo; each frame becomes three files under public/events/<slug>/:
 *
 *   <id>-thumb.webp  640 px wide, for the photo grid
 *   <id>-md.webp     1280 px wide, for the large featured tiles
 *   <id>.jpg         2048 px on the long edge, for the viewer and the download button
 *
 * plus og.jpg, a 1200×630 crop of the cover (the first team photo unless --cover names
 * one) for link previews.
 *
 * Files are named for what they show, not by the phone: <name>-<section>-<nn>, for
 * example sggc-corporate-badminton-event-winners-01.jpg. Image search reads the file
 * name, and it is also the name people get when they save a photo. So the section is
 * decided here: --team and --winners list source file names (no extension), and every
 * other photo goes to "games".
 *
 * The photo list — name, section, source frame, pixel sizes — is written to
 * src/data/events/<slug>.json. Titles and copy live in src/data/events.ts. On a re-run
 * --name, --team and --winners default to what that file recorded, and a photo keeps its
 * name unless its section changes; a frame added later takes the next free number.
 *
 * HEIC needs macOS: sharp's bundled libvips cannot decode HEVC, so those frames go
 * through `sips` first. JPEG and PNG sources work anywhere.
 *
 * Photos are ordered by file name, which for a phone's camera roll is capture order.
 * Re-running is safe: frames already converted are skipped, and outputs whose source
 * has gone from the folder are removed. sharp drops EXIF on the way out, so the GPS
 * position a phone embeds does not reach the site.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';

const THUMB_WIDTH = 640;
const MEDIUM_WIDTH = 1280;
const LARGE_EDGE = 2048;

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const option = (flag) => {
  const at = args.indexOf(flag);
  return at >= 0 ? args.splice(at, 2)[1] : undefined;
};
/** Source file name as typed or as on disk → the form the manifest stores. */
const sourceId = (name) => path.parse(name).name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const list = (value) => value?.split(',').map(sourceId);

const flags = { name: option('--name'), team: list(option('--team')), winners: list(option('--winners')) };
const coverSource = option('--cover');
const [slug, src] = args;

const outDir = path.join(root, 'public/events', slug ?? '');
const manifestPath = path.join(root, 'src/data/events', `${slug}.json`);
const previous = existsSync(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : { photos: [] };
const name = flags.name ?? previous.name;

if (!slug || !/^[a-z0-9-]+$/.test(slug) || !src || !existsSync(src) || !/^[a-z0-9-]+$/.test(name ?? '')) {
  console.error(
    'Usage: npm run event:import -- <slug> "<path to the photo folder>" --name <file-name stem>\n' +
      '         [--team IMG_1,IMG_2] [--winners IMG_3] [--cover IMG_1]',
  );
  process.exit(1);
}

const was = new Map(previous.photos.map((p) => [p.source, p]));
const sectionOf = (source) => {
  for (const section of ['team', 'winners']) {
    if (flags[section] ? flags[section].includes(source) : was.get(source)?.section === section) return section;
  }
  return 'games';
};
/** Highest number already handed out per section, so a new frame never reuses a name. */
const last = {};
for (const p of previous.photos) {
  if (p.id.startsWith(`${name}-${p.section}-`)) last[p.section] = Math.max(last[p.section] ?? 0, Number(p.id.split('-').pop()));
}

await mkdir(outDir, { recursive: true });
await mkdir(path.dirname(manifestPath), { recursive: true });

const isNewer = async (out, srcFile) =>
  existsSync(out) && (await stat(out)).mtimeMs >= (await stat(srcFile)).mtimeMs;

const tmp = await mkdtemp(path.join(os.tmpdir(), 'event-import-'));
const files = (await readdir(src)).filter((f) => /\.(heic|heif|jpe?g|png)$/i.test(f)).sort();
const photos = [];

try {
  for (const file of files) {
    const source = path.join(src, file);
    const sourceName = sourceId(file);
    const section = sectionOf(sourceName);
    const stem = `${name}-${section}-`;
    const kept = was.get(sourceName);
    const id = kept?.id.startsWith(stem) ? kept.id : stem + String((last[section] = (last[section] ?? 0) + 1)).padStart(2, '0');
    const outputs = {
      large: path.join(outDir, `${id}.jpg`),
      medium: path.join(outDir, `${id}-md.webp`),
      thumb: path.join(outDir, `${id}-thumb.webp`),
    };

    const fresh = (await Promise.all(Object.values(outputs).map((out) => isNewer(out, source)))).every(Boolean);
    if (!fresh) {
      let input = source;
      if (/\.hei[cf]$/i.test(file)) {
        input = path.join(tmp, `${sourceName}.jpg`);
        await run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', source, '--out', input]);
      }
      // .rotate() with no angle applies the EXIF orientation, which sips carries over.
      const upright = sharp(input).rotate();
      await upright
        .clone()
        .resize({ width: LARGE_EDGE, height: LARGE_EDGE, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toFile(outputs.large);
      await upright.clone().resize({ width: MEDIUM_WIDTH, withoutEnlargement: true }).webp({ quality: 76 }).toFile(outputs.medium);
      await upright.clone().resize({ width: THUMB_WIDTH }).webp({ quality: 72 }).toFile(outputs.thumb);
      if (input !== source) await rm(input);
    }

    const { width, height } = await sharp(outputs.large).metadata();
    photos.push({ id, section, source: sourceName, width, height });
    process.stdout.write('.');
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
}

if (!photos.length) {
  console.error(`\nNo photos found in ${src}`);
  process.exit(1);
}

// Drop outputs whose source frame was removed from the folder.
const keep = new Set(photos.flatMap((p) => [`${p.id}.jpg`, `${p.id}-md.webp`, `${p.id}-thumb.webp`]).concat('og.jpg'));
for (const f of await readdir(outDir)) if (!keep.has(f)) await rm(path.join(outDir, f));

const cover =
  photos.find((p) => p.source === sourceId(coverSource ?? '')) ?? photos.find((p) => p.section === 'team') ?? photos[0];
if (coverSource && cover.source !== sourceId(coverSource)) console.warn(`\nno photo "${coverSource}"; using ${cover.source} for og.jpg`);
await sharp(path.join(outDir, `${cover.id}.jpg`))
  .resize({ width: 1200, height: 630, fit: 'cover', position: sharp.strategy.attention })
  .jpeg({ quality: 80, mozjpeg: true })
  .toFile(path.join(outDir, 'og.jpg'));

await writeFile(manifestPath, JSON.stringify({ name, photos }, null, 2) + '\n');
console.log(`\n${slug}: ${photos.length} photos, wrote ${path.relative(root, manifestPath)}`);
