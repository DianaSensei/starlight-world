/**
 * Graphics benchmark (dev page): builds the real village with the real Scene3D and
 * measures one graphics tier over a set of scenes.
 *
 * Query: tier=standard|high|lite  scenes=day,dusk,night,rain,snow,wide,crowd
 *        secs=4  warmup=2000  x=48  y=44  turn=0  extras=2
 * Result: window.__benchResult and <pre id="out"> as JSON.
 *
 * Each tier is measured in its own page load (the runner `tools/bench/run-bench.mjs`
 * does that) so GPU memory and shader caches start clean.
 */
import { setElevation, setZoom } from '@starlight/sim/world/iso';
import { elevationAt, hasHills } from '@starlight/sim/world/terrain';
import { buildVillage } from '@starlight/sim/world/world';
import { Scene3D } from '@starlight/runtime/world3d/scene';
import { cameraMode, cameraModeFrom, setCameraMode } from '@starlight/runtime/camera';
import { MODELS, REAL_MONSTERS } from '@starlight/runtime/world3d/realData';
import type { Anim } from '@starlight/runtime/anim';
import type { Palette } from '@starlight/runtime/sprites';
import { isQualityTier, setLiteMode, setQualityTier, type QualityTier } from '@starlight/runtime/quality';

const host = document.getElementById('host') as HTMLDivElement;
const out = document.getElementById('out') as HTMLPreElement;
const q = new URLSearchParams(location.search);

interface SceneSpec {
  name: string;
  night: number;
  rain: number;
  snow: number;
  season: number;
  zoom: number;
  turn: number;
  crowd: number;
}

const SCENES: Record<string, SceneSpec> = {
  day: { name: 'day', night: 0, rain: 0, snow: 0, season: 0, zoom: 1, turn: 0, crowd: 0 },
  dusk: { name: 'dusk', night: 0.5, rain: 0, snow: 0, season: 0, zoom: 1, turn: 0, crowd: 0 },
  night: { name: 'night', night: 1, rain: 0, snow: 0, season: 0, zoom: 1, turn: 0, crowd: 0 },
  rain: { name: 'rain', night: 0, rain: 1, snow: 0, season: 1, zoom: 1, turn: 0, crowd: 0 },
  snow: { name: 'snow', night: 0, rain: 0, snow: 1, season: 3, zoom: 1, turn: 0, crowd: 0 },
  wide: { name: 'wide', night: 0, rain: 0, snow: 0, season: 0, zoom: 0.55, turn: 0, crowd: 0 },
  crowd: { name: 'crowd', night: 0, rain: 0, snow: 0, season: 0, zoom: 1, turn: 0, crowd: 40 },
};

const WHO = ['player', 'healer', 'guard', 'lira', 'smith', 'farmer', 'zeph', 'hen', 'merchant', 'valdor'];
const MONS: [string, string, number][] = [
  ['slime', 'slime', 1],
  ['wolf', 'wolf', 1],
  ['ember_eater', 'ember_eater', 1],
  ['skeleton', 'skeleton', 1],
  ['golem', 'golem', 1],
  ['bat', 'bat', 1],
  ['ember_drake', 'wolf', 1],
  ['frost_queen', 'wraith', 1],
];
const PALETTE: Palette = { skin: '#e8b890', hair: '#4a3020', tunic: '#3f7a5a', pants: '#5a4a3a', boots: '#3a2a1c', sword: true };

interface SceneResult {
  scene: string;
  frames: number;
  secs: number;
  fps: number;
  frameMsAvg: number;
  frameMsP50: number;
  frameMsP95: number;
  frameMsMax: number;
  cpuMsAvg: number;
  cpuMsP95: number;
  drawCalls: number;
  activeMeshes: number;
  activeTriangles: number;
  activeVertices: number;
  textures: number;
  textureMB: number;
  heapMB: number | null;
  /** Frames over 30 ms as [index, ms]: whether a hitch is one stall or a steady cost. */
  slow: [number, number][];
  /** The sun's shadow pass: meshes it draws, how much of the sun a shadow keeps, map size, and whether the sun casts. */
  shadow: { casters: number; darkness: number; mapSize: number; enabled: boolean; receivers: number };
}

const avg = (a: number[]): number => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const pct = (sorted: number[], p: number): number => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))] : 0);
const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d;

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no webgl2';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  } catch {
    return 'unknown';
  }
}

async function main(): Promise<void> {
  const tierParam = q.get('tier') ?? 'standard';
  const tier: QualityTier = isQualityTier(tierParam) ? tierParam : 'standard';
  const lite = tier === 'lite';
  const sceneNames = (q.get('scenes') ?? 'day,night,rain,snow,wide,crowd').split(',').map((s) => s.trim()).filter(Boolean);
  if (q.get('shot')) out.style.display = 'none';
  const unknown = sceneNames.filter((n) => !SCENES[n]);
  if (unknown.length) throw new Error(`unknown scene(s): ${unknown.join(', ')}; known: ${Object.keys(SCENES).join(', ')}`);
  const secs = Math.max(1, Number(q.get('secs') ?? 4));
  const warmupMs = Math.max(200, Number(q.get('warmup') ?? 2000));
  const extras = Math.max(0, Math.min(2, Number(q.get('extras') ?? 2))) as 0 | 1 | 2;

  setElevation(hasHills ? elevationAt : null);
  setLiteMode(false);
  setQualityTier(tier);
  setCameraMode(cameraModeFrom(location.search, null));

  const worldT0 = performance.now();
  const world = buildVillage();
  const worldMs = performance.now() - worldT0;

  const baseTx = Number(q.get('x') ?? world.width / 2);
  const baseTy = Number(q.get('y') ?? world.height / 2);
  const baseTurn = Number(q.get('turn') ?? 0);

  const sceneT0 = performance.now();
  const sc = await Scene3D.create(host, world);
  const sceneMs = performance.now() - sceneT0;
  sc.forceExtras(extras);
  const hide = q.get('hide');
  if (hide) {
    const layers = (sc.weather as unknown as { layers: Record<string, { mesh: { isVisible: boolean } }> } | null)?.layers ?? {};
    for (const [k, l] of Object.entries(layers)) if (hide === 'all' || hide === k) l.mesh.isVisible = false;
  }
  if (q.get('probe') === 'box') {
    // a box floating over open ground (&shadow=0 makes the shadow solid): shows at once whether the sun's shadows land
    const { CreateBox } = await import('@babylonjs/core/Meshes/Builders/boxBuilder.js');
    const { StandardMaterial } = await import('@babylonjs/core/Materials/standardMaterial.js');
    const box = CreateBox('probeBox', { size: 1.6 }, sc.stage.scene);
    box.position.set(baseTx - 4, elevationAt(baseTx - 4, baseTy + 4) + 1.4, baseTy + 4);
    box.material = new StandardMaterial('probeMat', sc.stage.scene);
    sc.stage.shadows.addShadowCaster(box);
    box.receiveShadows = true;
  }

  const cssW = host.clientWidth || window.innerWidth;
  const cssH = host.clientHeight || window.innerHeight;
  const drawFrame = (spec: SceneSpec, t: number, crowd: number): number => {
    const t0 = performance.now();
    setZoom(spec.zoom);
    sc.update(undefined);
    if (q.get('shot') && spec.name !== 'day') sc.snapSky(); // screenshots are slow: show the scene's own sky, not an ease toward it
    sc.setGroundWeather({ wet: spec.rain, snow: spec.snow, sun: 0 });
    sc.setSky(spec.rain ? 0.8 : spec.snow ? 0.65 : 0.3, () => spec.rain * 0.8);
    sc.setSeason(spec.season);
    sc.begin();
    const a: Anim = { time: t, moving: false, phase: t % 1, speed: 0 };
    WHO.forEach((w, i) => {
      sc.character(`p:${w}`, `${sc.styleKey(w)}`, sc.human({ pal: PALETTE, who: w, weapon: 'sword' }), baseTx + i * 1.6, baseTy, a, { heading: 0.8 });
    });
    MONS.forEach(([id, sprite, m], i) => {
      sc.character(`m:${id}`, sc.monsterSig(id), sc.monster(id, sprite, m), baseTx + i * 2.4, baseTy + 3, a, { heading: 0.8 });
    });
    for (let i = 0; i < crowd; i++) {
      const ang = i * 2.39996;
      const r = 2 + (i % 8) * 0.9;
      const look = WHO[i % WHO.length];
      const moving = i % 3 === 0;
      const ca: Anim = { time: t + i, moving, phase: (t * 0.9 + i * 0.13) % 1, speed: moving ? 2 : 0 };
      sc.character(`crowd:${i}`, `${sc.styleKey(look)}`, sc.human({ pal: PALETTE, who: look, weapon: 'sword' }), baseTx + Math.cos(ang) * r, baseTy + 1.5 + Math.sin(ang) * r, ca, { heading: ang });
    }
    const proj = sc.projection();
    if (proj.screenSpace) proj.follow(baseTx, baseTy, 1 / 60);
    sc.render(baseTx, baseTy, cssW, cssH, spec.night, spec.rain, t, baseTurn + spec.turn);
    return performance.now() - t0;
  };

  // Real character/monster models are fetched the first time their signature is asked for. Wait for them
  // (and their shaders) before measuring, or the hitches of loading would be counted as frame time.
  const preloadT0 = performance.now();
  out.textContent = `tier=${tier} camera=${cameraMode()} preloading models`;
  await new Promise<void>((resolve) => {
    const pump = (now: number): void => {
      drawFrame(SCENES.day, now / 1000, 0);
      const whoReady = WHO.filter((w) => MODELS[w]).every((w) => sc.styleKey(w).endsWith(':1'));
      const monReady = MONS.map(([id]) => id).filter((id) => REAL_MONSTERS[id]).every((id) => sc.monsterSig(id) === 'real');
      if ((whoReady && monReady) || performance.now() - preloadT0 > 15000) resolve();
      else requestAnimationFrame(pump);
    };
    requestAnimationFrame(pump);
  });
  const preloadMs = performance.now() - preloadT0;

  const results: SceneResult[] = [];
  const measure = (spec: SceneSpec): Promise<SceneResult> =>
    new Promise((resolve) => {
      let started = 0;
      let prevTick = 0;
      let prevNow = 0;
      let warmed = false;
      const gaps: number[] = [];
      const cpus: number[] = [];

      const finish = (): void => {
        const sortedGaps = [...gaps].sort((a, b) => a - b);
        const sortedCpus = [...cpus].sort((a, b) => a - b);
        const engine = sc.stage.engine;
        const scene = sc.stage.scene;
        const textures = engine.getLoadedTexturesCache();
        let textureBytes = 0;
        for (const t of textures) textureBytes += (t.width || 0) * (t.height || 0) * 4 * 1.34;
        const active = scene.getActiveMeshes();
        const st = sc.stage.stats();
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        resolve({
          scene: spec.name,
          frames: gaps.length,
          secs: round((gaps.reduce((s, v) => s + v, 0) / 1000), 2),
          fps: round(1000 / avg(gaps)),
          frameMsAvg: round(avg(gaps)),
          frameMsP50: round(pct(sortedGaps, 0.5)),
          frameMsP95: round(pct(sortedGaps, 0.95)),
          frameMsMax: round(Math.max(...gaps)),
          cpuMsAvg: round(avg(cpus)),
          cpuMsP95: round(pct(sortedCpus, 0.95)),
          drawCalls: st.drawCalls,
          activeMeshes: active.length,
          activeTriangles: Math.round(scene.getActiveIndices() / 3),
          activeVertices: scene.getTotalVertices(),
          textures: textures.length,
          textureMB: round(textureBytes / 1048576, 1),
          heapMB: mem ? round(mem.usedJSHeapSize / 1048576, 1) : null,
          slow: gaps.flatMap((g, i): [number, number][] => (g > 30 ? [[i, round(g)]] : [])).slice(0, 40),
          shadow: {
            casters: sc.stage.shadows.getShadowMap()?.renderList?.length ?? -1,
            darkness: sc.stage.shadows.darkness,
            mapSize: sc.stage.shadows.getShadowMap()?.getSize().width ?? 0,
            enabled: sc.stage.sun.shadowEnabled,
            receivers: scene.meshes.filter((m) => m.receiveShadows && m.isEnabled()).length,
          },
        });
      };

      const tick = (now: number): void => {
        const t = now / 1000;
        const cpu = drawFrame(spec, t, spec.crowd);

        if (!warmed) {
          if (started === 0) started = now;
          if (now - started < warmupMs) {
            prevTick = now;
            requestAnimationFrame(tick);
            return;
          }
          warmed = true;
          started = now;
          prevNow = prevTick;
        }
        gaps.push(now - prevNow);
        prevNow = now;
        cpus.push(cpu);
        if (now - started >= secs * 1000) {
          finish();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  for (const name of sceneNames) {
    const spec = SCENES[name];
    out.textContent = `tier=${tier} measuring ${name} (${results.length + 1}/${sceneNames.length})`;
    results.push(await measure(spec));
  }

  const engine = sc.stage.engine;
  const result = {
    date: new Date().toISOString(),
    tier,
    lite,
    extras,
    backend: sc.backend,
    gpu: gpuName(),
    ua: navigator.userAgent,
    viewport: {
      cssW: host.clientWidth || window.innerWidth,
      cssH: host.clientHeight || window.innerHeight,
      renderW: engine.getRenderWidth(),
      renderH: engine.getRenderHeight(),
      dpr: window.devicePixelRatio,
      hardwareScaling: engine.getHardwareScalingLevel(),
    },
    worldMs: round(worldMs, 1),
    sceneMs: round(sceneMs, 1),
    preloadMs: round(preloadMs, 1),
    buildMs: round(worldMs + sceneMs, 1),
    buildStages: Scene3D.lastBuild,
    scenes: results,
  };
  (window as unknown as { __benchResult?: unknown }).__benchResult = result;
  out.textContent = JSON.stringify(result, null, 2);
}

main().catch((e: unknown) => {
  const msg = e instanceof Error ? e.stack ?? e.message : String(e);
  out.textContent = `ERROR: ${msg}`;
  (window as unknown as { __benchResult?: unknown }).__benchResult = { error: msg };
});
