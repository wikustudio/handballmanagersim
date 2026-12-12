import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_CLUBS } from '../data/clubsData';
import { LOCAL_EXTENSIONS, getLocalAssetPath, hasVerifiedLocalAsset } from '../data/teams';

const LOGOS_DIR = path.resolve('public/assets/logos');

function isValidImageBuffer(buf: Buffer, ext: string): boolean {
  if (buf.length < 100) return false;
  const head = buf.slice(0, 400).toString('utf8').trim();
  if (/^<!DOCTYPE html|^<html/i.test(head)) return false;
  if (ext === 'svg') return buf.toString('utf8').includes('<svg');
  if (ext === 'png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (ext === 'jpg' || ext === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (ext === 'gif') return buf.slice(0, 4).toString('ascii') === 'GIF8';
  if (ext === 'webp') {
    return buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function isSyntheticPlaceholderSvg(buf: Buffer, ext: string): boolean {
  if (ext !== 'svg') return false;
  const txt = buf.toString('utf8');
  return txt.includes('linearGradient id="grad-') || txt.includes('filter id="shadow-');
}

test('every club in ALL_CLUBS resolves to an existing, decodable local asset file (zero 404s)', () => {
  const missing: string[] = [];
  const corrupt: string[] = [];

  for (const club of ALL_CLUBS) {
    assert.equal(hasVerifiedLocalAsset(club.id), true, `Club ${club.id} (${club.name}) missing from VERIFIED_LOCAL_ASSET_IDS`);
    const ext = LOCAL_EXTENSIONS[club.id];
    assert.ok(ext, `Club ${club.id} (${club.name}) missing from LOCAL_EXTENSIONS`);

    const assetPath = getLocalAssetPath(club.id);
    assert.equal(assetPath, `/assets/logos/club_${club.id}.${ext}`);

    const diskPath = path.join(LOGOS_DIR, `club_${club.id}.${ext}`);
    if (!fs.existsSync(diskPath)) {
      missing.push(`${club.id}:${club.name} (${diskPath})`);
      continue;
    }
    const buf = fs.readFileSync(diskPath);
    if (!isValidImageBuffer(buf, ext)) {
      corrupt.push(`${club.id}:${club.name} (.${ext}, ${buf.length}B)`);
    }
  }

  assert.deepEqual(missing, [], `Missing club logo files: ${missing.join(', ')}`);
  assert.deepEqual(corrupt, [], `Corrupt club logo files: ${corrupt.join(', ')}`);
});

test('both mod-data base database JSON files stay synced with LOCAL_EXTENSIONS and disk assets', () => {
  for (const relPath of ['src/mod-data/handball_base_database.json', 'public/mod-data/handball_base_database.json']) {
    const absPath = path.resolve(relPath);
    const records: Array<{ id: number; name: string; logo?: string; fallbackLogo?: string }> = JSON.parse(
      fs.readFileSync(absPath, 'utf8')
    );
    const mismatches: string[] = [];

    for (const rec of records) {
      const expected = getLocalAssetPath(rec.id);
      if (rec.logo !== expected) {
        mismatches.push(`${relPath} id=${rec.id} logo=${rec.logo} expected=${expected}`);
      }
      if (rec.fallbackLogo && rec.fallbackLogo.startsWith('/assets/logos/') && rec.fallbackLogo !== expected) {
        mismatches.push(`${relPath} id=${rec.id} fallbackLogo=${rec.fallbackLogo} expected=${expected}`);
      }
      const diskPath = path.resolve('public', expected.replace(/^\//, ''));
      if (!fs.existsSync(diskPath)) {
        mismatches.push(`${relPath} id=${rec.id} points to nonexistent file ${expected}`);
      }
    }

    assert.deepEqual(mismatches, [], `Mod DB logo mismatches: ${mismatches.slice(0, 10).join('; ')}`);
  }
});

test('100% of Tier 1, >= 98% of Tier 2, and >= 560 total clubs have authentic non-placeholder crests', () => {
  const tier1Synthetic: string[] = [];
  let tier2Real = 0;
  let tier2Total = 0;
  let totalReal = 0;

  for (const club of ALL_CLUBS) {
    const ext = LOCAL_EXTENSIONS[club.id];
    const buf = fs.readFileSync(path.join(LOGOS_DIR, `club_${club.id}.${ext}`));
    const synthetic = isSyntheticPlaceholderSvg(buf, ext);
    if (club.tier === 2) tier2Total++;
    if (!synthetic) {
      totalReal++;
      if (club.tier === 2) tier2Real++;
    } else if (club.tier === 1) {
      tier1Synthetic.push(`${club.id}:${club.country}:${club.name}`);
    }
  }

  assert.deepEqual(tier1Synthetic, [], `Tier 1 clubs still using synthetic placeholder SVGs: ${tier1Synthetic.join(', ')}`);
  assert.ok(tier2Real / tier2Total >= 0.98, `Expected >= 98% Tier 2 real crests, got ${tier2Real}/${tier2Total}`);
  assert.ok(totalReal >= 560, `Expected at least 560 verified real club crests, got ${totalReal}`);
});
