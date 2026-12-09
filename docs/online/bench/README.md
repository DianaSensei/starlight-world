# Đo tải trên máy thật (mini PC)

Hai bộ script, chạy bằng Node 22 trong repo `starlight-world`. Không sửa code game. Mục đích: biết máy này chịu bao nhiêu người chơi cùng lúc, và băng thông cần bao nhiêu.

## Chuẩn bị (một lần)

```bash
git clone https://github.com/DianaSensei/starlight-world.git
cd starlight-world
git checkout claude/project-thread-iydplj   # hoặc main sau khi PR #6 được gộp
npm install --ignore-scripts --no-audit --no-fund
mkdir -p .bench-out
```

## Đo sim (không cần mạng): `load-bench.ts`

```bash
./node_modules/.bin/esbuild docs/online/bench/load-bench.ts --bundle --platform=node --format=esm \
  --loader:.json=json --alias:@starlight/content=./packages/content/src \
  --alias:@starlight/sim=./packages/sim/src --outfile=.bench-out/load-bench.mjs --log-level=error
node --expose-gc .bench-out/load-bench.mjs
```

So sánh `field[].mean` và `stress40.mean` (ms mỗi tick) với số đo trong Phụ lục A.1 của `ONLINE_COOP_PLAN.md` (container Xeon 2,1 GHz: 0,04 đến 0,07 ms và 0,56 ms). Nhỏ hơn là máy nhanh hơn.

## Đo 100 đến 500 người qua WebSocket (loopback): `load-test-server.ts` và `load-test-bots.ts`

```bash
for f in load-test-server load-test-bots; do
  ./node_modules/.bin/esbuild docs/online/bench/$f.ts --bundle --platform=node --format=esm \
    --loader:.json=json --alias:@starlight/content=./packages/content/src \
    --alias:@starlight/sim=./packages/sim/src --external:ws --outfile=.bench-out/$f.mjs --log-level=error
done
ulimit -n 4096
# Mỗi lần chạy: 1 cửa sổ chạy server, 1 cửa sổ chạy bot (hoặc chạy nền như dưới đây)
run() { env "$@" node .bench-out/load-test-server.mjs > .bench-out/res.txt & sp=$!; sleep 1
        env "$@" node .bench-out/load-test-bots.mjs >/dev/null & bp=$!; wait $sp; kill $bp 2>/dev/null; cat .bench-out/res.txt; }
run N=100 SCEN=spread SECS=20 PORT=8801
run N=300 SCEN=crowd CAP=40 SECS=20 PORT=8802
run N=500 SCEN=spread SECS=20 PORT=8803
run N=500 SCEN=crowd CAP=40 SECS=20 PORT=8804
```

Các biến: `N` số người, `SCEN` là `spread` (rải khắp bản đồ) hoặc `crowd` (tụ tập), `CAP` số người tối đa gửi mỗi bản tin, `AOI` bán kính vùng quan tâm (mặc định 20 ô), `SNAP_HZ` tần suất gửi (mặc định 10), `SECS` thời gian đo.

## Đọc kết quả

- `serverCpuPct`: phần trăm **một lõi** của tiến trình server. Dưới 60% là ổn.
- `snapRoundMs.p99`: thời gian một vòng gửi cho cả N người. Phải **dưới 50 ms** (ngân sách tick 20 Hz), tốt nhất dưới 30.
- `eventLoopLagMs.p99`: trễ vòng lặp sự kiện. Dưới 20 ms là ổn.
- `outKBps`: băng thông ra (KB/s). Nhân 8 và chia 1000 để ra Mbps, đây là đường **upload** cần có khi tụ tập.

Lưu ý: bot và server chạy chung một máy nên số đo hơi xấu hơn thực tế. Đo qua loopback nên chưa gồm độ trễ mạng và phụ phí card mạng. Bản đơn giản, chưa có lưới băm không gian: số ở 500 người tụ tập sẽ vượt ngân sách, đó là điều đã biết (xem Phụ lục A.5).
