# Kế hoạch áp bộ asset địa hình và đồ vật vào Starlight World

Nguồn chính: `fantasy-today-2026-12-03.zip` (đã giải nén kiểm tra). Chưa áp gì vào game; cần anh duyệt.

## Trong gói có gì
- 11 vùng (biome), mỗi vùng có heightmap, splatmap (R cỏ, G đất, B đá, A cát), `terrain.glb`, 4 lớp texture (albedo + normal, webp). Vùng `village` dài rộng 128 m, 4 lớp: aerial_grass_rock, forest_ground_04, rocks_ground_02, coast_sand_01. Mỗi vùng có `instances.json` (vị trí cây, đá, nhà).
- 271 prop GLB (60 MB): 100 cỏ/hoa, 34 cây, 32 đá, 22 công trình, đồ nội thất, công cụ, vũ khí, thức ăn. Có `props_manifest.json` ghi kích thước, tam giác, nguồn, giấy phép.
- Công trình tự dựng bằng Blender, rất nhẹ: house_small (760 tam giác), house_large (1060), barn (244), well (440), market_stall (156), forge (464), fence (48), cùng bridge, pond, shrine, watchtower.
- Bầu trời HDR 1k (kloofendal, Poly Haven CC0). Code thời tiết và shader đất (`src/runtime/world`, `weather`).

## Giấy phép (theo manifest)
- 221 prop từ Poly Haven: CC0-1.0. 50 prop tự dựng: CC0 (texture Poly Haven). 4 lớp đất và HDR: Poly Haven CC0. Đủ để ghi vào `assets/LICENSES.md` (hiện còn TODO). Cần chụp lại trang nguồn làm bằng chứng khi nhập.

## Rủi ro cần lưu ý
- Cây, đá, cỏ, hoa từ Poly Haven là ảnh quét thực tế, nhiều tam giác (cây 7000 đến 8000), khác phong cách low-poly ấm của KayKit và nhân vật. Cần chọn lọc và giảm tông màu, hoặc dùng KayKit cho cây gần và Poly Haven cho đá, cỏ xa.
- Công trình tự dựng nhẹ và hợp để đặt ngay.
- Kích thước repo: công trình khoảng 5 MB, cây và đá chọn lọc khoảng 4 MB, 4 lớp đất khoảng 7 MB, đều đi qua Git LFS như model hiện có.

## Các bước (mỗi bước một PR nhỏ, đo khung hình trước và sau)
1. **Đất**: thêm 4 lớp texture làm chi tiết trộn lên mặt đất đang vẽ bằng code, giữ bảng màu hiện tại (tint), đo fps và thời gian tải. Giữ lựa chọn tắt được.
2. **Công trình**: thay nhà, kho, giếng, quầy chợ, lò rèn, hàng rào bằng GLB tự dựng, khớp vị trí `world.parcels` và các điểm NPC (home/work/market).
3. **Thiên nhiên chọn lọc**: 2 đến 3 loại cây, vài loại đá, hoa và cỏ nhẹ; dùng instancing, so sánh với KayKit rồi quyết định giữ hay bỏ từng loại.
4. **Trời và thời tiết**: HDR cho phản chiếu và ánh sáng, tùy chọn nối với hệ thống mưa và đêm hiện có.
5. **Giấy phép**: điền `assets/LICENSES.md` với nguồn và bằng chứng từng phần.

## Chi phí và thời gian
Không tốn phí ngoài (đều CC0, không gọi API trả tiền). Mỗi bước vài giờ làm việc, đo hiệu năng trên máy Mac của anh trước khi gộp. Bước 3 có phần chủ quan về phong cách nên cần anh xem ảnh chụp trước khi giữ.

## Đề xuất
Làm theo thứ tự 1, 2, 5, rồi 3 và 4 sau khi anh xem ảnh. Công trình (bước 2) cho khác biệt nhìn thấy rõ nhất với rủi ro thấp nhất.
