# Quy tắc bố cục thế giới (đường, bố cảnh, NPC)

Áp dụng cho mọi luồng làm việc: thêm cảnh, đổi bản đồ, đặt NPC, thêm đồ trang trí. Được kiểm tự động bằng `packages/runtime/src/layoutRules.test.ts` (và `residentSpots.test.ts`, `world.test.ts`), nên vi phạm sẽ làm test đỏ và in ra từng ô sai.

## Quy tắc

1. **Đường luôn thông.** Đường trong làng rộng 5 ô (đường bắc và đường đông–tây), đường phía nam rộng 3 ô. Ô lát đá/cầu là đường.
2. **Vật cản và đồ trang trí chỉ được chồng lên mép đường, tối đa 1 ô**, và **không bao giờ lên đường tim** (x = 12 của đường bắc–nam, y = 12 của đường đông–tây) hay ngã tư (3×3 ở giữa). Mép đường là ô đường có ít nhất một ô bên cạnh (8 hướng) không phải đường.
3. **Mỗi tiết diện đường còn trống quá nửa bề rộng** (3/5 hoặc 2/3 ô đi được), tức là giữa các vật cản trên cùng một hàng/cột luôn còn khoảng hở ít nhất 1 ô.
4. **NPC đứng gần đường, không đứng trên đường tim hay ngã tư.** Chỗ ở / chỗ làm / chỗ họp chợ đặt theo vai trò (người giữ đèn cạnh đèn hiệu, thợ rèn cạnh lò, ngư dân cạnh ao…).
5. **Giãn cách NPC:** trong làng hai cư dân cách nhau ít nhất 4 ô ở mọi giờ trong ngày (đang đạt ~4,5; không hạ được thấp hơn vì Zeph, Gà và quầy Mira đứng cố định). Làng dài x0–25, y0–71 nên NPC được rải dọc đường nam (nhà ở y 23–37), không dồn vào lõi 26×26; đường đi nhà→chỗ làm→chợ dưới 40 ô.
6. **Quầy chợ** nằm trên mép nam của đường đông (hằng `MARKET_COUNTER` trong `sim/world/world.ts`), người bán đứng phía sau (phía nam).
7. Ngoại lệ phải ghi rõ trong `EXEMPT` của test (hiện chỉ có đèn hiệu `beacon`, cuối đường bắc).
8. Dữ liệu đồ trang trí nằm ở `packages/runtime/src/decorData.ts` (thuần dữ liệu, test đọc được). Thêm đồ mới thì thêm vào đó, đừng rải vào code vẽ.

9. **Không ai bị che.** Máy quay nhìn từ phía +x,+z. Vật cao (cây, nhà, chuồng lớn, lò rèn, quầy chợ) không được đứng trong vùng 2,5 ô phía máy quay của chỗ đứng NPC (lệch ngang dưới 0,8 ô). Nếu vẫn bị che lúc chạy, vật cản (cây, đồ trang trí cao) tự mờ về 20% cho **mọi** NPC, người chơi và quái đang trên màn hình, không chỉ nhân vật chính. Không bao giờ co nhỏ.

## Summary (English)

- Roads stay clear: village roads are 5 tiles wide (north road and east–west road), the south road 3 tiles.
- A blocking prop or set-dressing item may cover at most the road edge tile (one tile in), never the centre line (x = 12 / y = 12) or the crossing, and every road cross-section keeps more than half its width walkable.
- NPCs stand near the road, not on its centre line or the crossing, near their role; village residents stay at least 4 tiles apart at every hour; the village strip is x0–25, y0–71 and residents are spread along the south road, not packed in the core (routes under 40 tiles).
- The market stall counter sits on the south edge of the east road (`MARKET_COUNTER`).
- Enforced by `packages/runtime/src/layoutRules.test.ts`; exceptions go in its `EXEMPT` set; decor positions live in `packages/runtime/src/decorData.ts`.
- Nobody is hidden: no tall prop within 2.5 tiles toward the camera (and 0.8 tile across) of a resident's spot; at runtime a prop covering the hero fades to 20%, one covering a resident, other player or monster only to 72% (single prop, never within 2.5 tiles of that NPC's own spot); no rings or outlines; nothing shrinks.

10. **Mọi vật bày đều đặc.** Mỗi mẫu đồ trang trí có bán kính va chạm trong `DECOR_FOOTPRINT` (`packages/sim/src/world/decorData.ts`; 0 = cố ý đi xuyên được: bí ngô, xương, đồng xu trên quầy). Các ô chạm vòng đó bị chặn trong bản đồ đi lại dùng chung (`buildVillage`), nên client và hàm `move` của máy chủ nhất quán và không ai đứng trong bó rơm, đống gỗ hay thùng. Thêm đồ mới thì phải thêm dòng footprint (test kiểm).

- Every set-dressing model has a solid radius in `DECOR_FOOTPRINT` (0 = walkable on purpose); the tiles it touches are blocked in the shared walkability map used by client and server, and a test requires each model to be listed.

11. **Cửa nhà hướng ra đường.** Mỗi nhà và chuồng lớn có hướng cửa (`door` trên prop, hoặc suy ra cho chuồng: quay về đường nam). Ô trước cửa (`doorsteps`) phải đi được và nối tới đường trong 8 bước (đường lát đá, hoặc một lối đất 1–2 ô đã vẽ sẵn). Mô hình nhà/chuồng gốc có cửa ở +z khi `turn = 0`; trước đây mọi nhà bị quay `turn = π` nên cửa quay về hướng -z, tức mặt khuất. Test `layoutRules.test.ts` kiểm cả hai điều.

- Doors face roads: every house and barn has a door side; the doorstep tile is walkable and reaches a road within 8 steps (paved road or a short dirt footpath). The pack models have their door on +z at `turn = 0`; they used to be turned by π, hiding every door on the far side.


13. **Mỗi cư dân có một góc của mình.** Quanh chỗ làm của mỗi người (Pell: thùng giống và thùng chứa; Pip: ghế, thùng mồi; Marta: bàn phủ khăn, kệ nến; Kael: cờ và đuốc; Thessa: bàn lọ thuốc; Borra: thùng nước, thùng than, giá kiếm; Ilva: thùng dầu đèn; Bram: gạch, thùng hàng; Sera: ống tên, cung; Rook: thùng giấu; Valdor: biển chỉ đường, cờ xanh; Orrin, Tor, Zahir ở trại của họ) có vài món đồ trong `DECOR` (đoạn "each resident's corner"), để họ không đứng giữa bãi cỏ trống. Đồ đặt cách chỗ đứng ≥ 1 ô; các test chỗ đứng đi được và đi tới được (`residentSpots`, `world.test`) giữ cho chúng không bịt lối.

14. **Vật bấm được có viền trống 1 ô.** Bảng tin, giếng, đèn hiệu, lò rèn, bếp, bàn mộc và chuồng (`CLICKABLE` trong `sim/world/world.ts`): trong ô của nó và một vòng ô xung quanh không trồng, không xây, không đặt ô đất và không bày đồ trang trí. Test `decorOffPlots.test.ts` kiểm, `canBuildAt` chặn người chơi.

- Clickable fixtures (board, well, beacon, forge, stove, workbench, pens) keep a one-tile border: no parcel, set dressing or player building in it.
