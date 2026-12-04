# Render stress (remote players)

Draws the real village with the real `Renderer` + `Scene3D` and N extra walking 3D characters.

```
npx vite build --config docs/online/bench/render/vite.config.ts
npx vite preview --config docs/online/bench/render/vite.config.ts   # open the printed URL
```

Add `?counts=0,20,40,80,150&secs=6` to the URL. The page prints GPU name, frame interval and JS cost per
step. Only the **ratio** between rows is meaningful when the GPU is software (SwiftShader). On your Mac
the frame interval at 40/80 players is the real answer (60 fps = 16.7 ms).

Headless run (container): `node docs/online/bench/render/run-playwright.cjs 'counts=0,0,20,40&secs=6'`
(first row is warm-up, ignore it). Needs `playwright`; output PNG at `$SHOT` or `/tmp/render-bench.png`.
