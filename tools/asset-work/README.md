# Script ráp và xử lý model

Các script đã dùng để đưa model và hoạt ảnh vào game. Đây là công cụ làm tay, không nằm trong build hay CI.
Blender chạy dạng `Blender -b -P script.py -- <tham số>`; dòng đầu mỗi file ghi tham số.

## studio/ (AssetFurnace)
- `get.py`: gọi API studio. Đọc token từ `~/.claude.json`; địa chỉ lấy từ `ASSETFURNACE_URL`.
- `driver.py`: chạy hàng đợi tạo model theo `items.json`. Cần repo image-to-3dlab (`I3DLAB`, mặc định `~/image-to-3dlab`).
- `fetch.py`, `list.py`, `raw.py`, `wait_run.py`: tải bản đã xong / bản thô, chờ studio rảnh.
- `keep.py`: giữ UV gốc, giảm tam giác, đặt chân model về gốc.
- `straighten.py`, `fine.py`: dựng model thẳng, giảm tam giác, bake lại (`fine` chi tiết hơn).
- `mirror.py`, `shear.py`, `turn.py`, `base.py`, `arrange.py`, `cluster.py`: sửa hình dạng.
- `flame.py`, `torch_flame.py`, `glow.py`, `recolor_pumpkin.py`: chỉnh riêng từng model.
- `sheet.py`, `top.py`: ảnh soát model.

## repaint/ (làm phẳng màu, bỏ bóng)
- `flat.py` / `flat2.py` (bản nhẹ tay hơn), `batch.py` chạy hàng loạt, `inject.py` thay ảnh màu vào GLB,
  `strip.py` chỉ bỏ map bóng, `flatview.py`, `montage.py` để so sánh, `towebp.py` đổi định dạng ảnh.

## anim/
- `hoe.py`: ghi clip `dig` (cuốc) vào GLB nhân vật.
- `tool_strokes.py`: ghi clip `mine` và `chop`.
- `view.py`, `viewt.py`, `vtex.py`, `frames_dig.py`, `sheet.py`, `grid.py`: ảnh soát khung hình.

## check/
- `clips.cjs <repo> <clip,...>`, `drift.cjs <repo>`: phân tích clip trong GLB (độ dài, độ trôi).
- `glb_bounds.py`: in kích thước model. `mksheet.py`: ghép ảnh khung hình bằng ffmpeg.
