#!/usr/bin/env node
/**
 * Blind before/after judging for the dream loop (docs/game/DREAM_LOOP.md).
 *
 *   node tools/dreamloop/blind.mjs pack  --before=<dir> --after=<dir> --out=<dir> [--seed=1]
 *   node tools/dreamloop/blind.mjs score --key=<out>/key.json --judge=<j1.json> --judge=<j2.json> [--target=9]
 *
 * pack:  for every PNG name present in both dirs, randomly labels the two shots X and Y and copies them
 *        to <out>/<scene>/X.png and Y.png. The mapping is kept in <out>/key.json: judges never get it.
 *        Also writes <out>/JUDGE_PROMPT.md.
 * score: judge files are JSON { "<scene>": { "scoreX": 0-10, "scoreY": 0-10, "winner": "X"|"Y"|"tie" } }.
 *        Per scene the "after" score of each judge is taken, then the lowest judge wins (min of judges).
 *        A change is kept only if no judge prefers "before" (win or tie). Exit 0 = keep, 1 = reject.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [cmd, ...rest] = process.argv.slice(2);
const opts = { judge: [] };
for (const a of rest) {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  const val = v.length ? v.join('=') : '1';
  if (k === 'judge') opts.judge.push(val);
  else opts[k] = val;
}

// small seeded PRNG so a pack can be reproduced
function rng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.png')).sort();

function pack() {
  const { before, after, out } = opts;
  if (!before || !after || !out) die('pack needs --before, --after and --out');
  const names = pngs(before).filter((f) => existsSync(path.join(after, f)));
  if (!names.length) die('no PNG names are present in both directories');
  const rand = rng(opts.seed);
  const key = {};
  for (const f of names) {
    const scene = f.replace(/\.png$/, '');
    const beforeIsX = rand() < 0.5;
    const dir = path.join(out, scene);
    mkdirSync(dir, { recursive: true });
    copyFileSync(path.join(before, f), path.join(dir, beforeIsX ? 'X.png' : 'Y.png'));
    copyFileSync(path.join(after, f), path.join(dir, beforeIsX ? 'Y.png' : 'X.png'));
    key[scene] = { X: beforeIsX ? 'before' : 'after', Y: beforeIsX ? 'after' : 'before' };
  }
  writeFileSync(path.join(out, 'key.json'), JSON.stringify(key, null, 2));
  writeFileSync(path.join(out, 'JUDGE_PROMPT.md'), JUDGE_PROMPT);
  console.log(`packed ${names.length} scene(s) into ${out}. Give judges only <scene>/X.png, <scene>/Y.png and JUDGE_PROMPT.md, never key.json.`);
}

function score() {
  const { key: keyFile, target = '9' } = opts;
  if (!keyFile || opts.judge.length < 1) die('score needs --key and at least one --judge (two for a full round)');
  const key = JSON.parse(readFileSync(keyFile, 'utf8'));
  const judges = opts.judge.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  let reject = false;
  let sum = 0;
  let n = 0;
  console.log('scene'.padEnd(12), 'verdict'.padEnd(10), 'after (min of judges)'.padEnd(22), 'before (min of judges)');
  for (const scene of Object.keys(key)) {
    const afterScores = [];
    const beforeScores = [];
    let verdict = 'win';
    for (const j of judges) {
      const r = j[scene];
      if (!r) die(`a judge file has no entry for scene "${scene}"`);
      const ofLabel = (l) => key[scene][l];
      const x = Number(r.scoreX);
      const y = Number(r.scoreY);
      (ofLabel('X') === 'after' ? afterScores : beforeScores).push(x);
      (ofLabel('Y') === 'after' ? afterScores : beforeScores).push(y);
      const winner = r.winner === 'tie' ? 'tie' : ofLabel(r.winner);
      if (winner === 'before') verdict = 'loss';
      else if (winner === 'tie' && verdict === 'win') verdict = 'tie';
    }
    if (verdict === 'loss') reject = true;
    const a = Math.min(...afterScores);
    const b = Math.min(...beforeScores);
    sum += a;
    n++;
    console.log(scene.padEnd(12), verdict.padEnd(10), String(a).padEnd(22), b);
  }
  const mean = sum / n;
  console.log(`\nmean "after" score (min of judges): ${mean.toFixed(2)} / 10, target ${target}`);
  console.log(reject ? 'REJECT: at least one judge preferred the old version in some scene' : 'KEEP: no judge preferred the old version');
  if (!reject && mean < Number(target)) console.log('Kept, but below target: run another round.');
  process.exit(reject ? 1 : 0);
}

function die(m) {
  console.error(m);
  process.exit(2);
}

const JUDGE_PROMPT = `# Blind judge

You get pairs of game screenshots, labelled X and Y, same scene and same camera. You do not know which one is newer and must not try to guess from file names or metadata.

For each scene (folder), look at both images at full size and judge only the picture: lighting, materials, depth, atmosphere, readability of the scene, absence of artifacts (flicker, clipping, banding, seams, stretched textures, floating objects). Ignore gameplay.

Be strict. 5-6 is a normal game, 9 is a shipped, polished game, 10 is reserved.

Answer with JSON only, one entry per scene folder name:

{
  "<scene>": { "scoreX": 0-10, "scoreY": 0-10, "winner": "X" | "Y" | "tie", "reason": "one or two sentences" }
}
`;

if (cmd === 'pack') pack();
else if (cmd === 'score') score();
else die('usage: blind.mjs pack|score (see the header of this file)');
