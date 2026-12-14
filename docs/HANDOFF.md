# Bàn giao (2026-12-14)

## Trạng thái
- `starlight-world` và `starlight-game-server`: mọi thay đổi đã ở `main`; server trỏ vendor tới world mới nhất.
- Đợt gần nhất (#319): giữ mục tiêu khi đánh, bỏ đẩy lùi người chơi, hoạt ảnh đánh tại chỗ theo từng vũ khí,
  mỗi vũ khí kèm một skill ở phím 1. 638 test world, 80 test server đều qua. Người chơi chưa phản hồi sau khi chơi thử.
- Nhánh `wip/fx-lab-shockwave`: trang thử FX và hiệu ứng sóng xung kích, chưa nối vào game, chưa review.

## Chạy local
- Server: trong `starlight-game-server`, `npm run host` (ws cổng 8788). Cập nhật submodule trước khi chạy.
- Web: `npx vite build --config apps/web/vite.config.ts` rồi
  `npx vite preview --config apps/web/vite.config.ts --port 5198`. Build lại khi đang mở game thì tải lại trang.
- Kiểm tra: `npx tsc --noEmit -p tsconfig.json`, `npx vitest run`.

## Việc còn treo (đã đề xuất, chưa được đồng ý)
- Cho bảy skill vũ khí tốn tài nguyên trở lại (hiện miễn phí).
- Giảm tần suất quái bị choáng.
- Sửa theo kết quả audit cốt truyện; các pha còn lại của audit tương tác.
- Biến thể màu quái, dơi sáng hơn; chỉnh kinh tế; bỏ double-click mua nhanh.
- Nối hiệu ứng `shockwave` vào game.

## Chưa kiểm chứng
- Độ mượt chuyển động thời gian thực, hoạt ảnh từng skill, click hụt cạnh quái bằng chuột,
  dáng đi/đứng của nhân vật sau khi khoá xương hông.

## Công cụ model
- Xem `tools/asset-work/README.md`. Model trong game nằm ở `assets/` (đã theo dõi trên git);
  ảnh và file thô ở thư mục `game_assets` trên máy, không nằm trong repo.
