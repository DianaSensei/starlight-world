# Character kit

Template để tạo nhân vật mới cho game từ bộ xương, mocap và các bước dựng đã dùng cho 12 NPC và các nhân vật đặc biệt.

## Cấu trúc

```
character-kit/
  kit.json            đường dẫn: thân gốc đã retarget, NPC nguồn, thư mục mocap, Blender
  build_all.sh        dựng mọi nhân vật (hoặc vài tên) ra out/
  specs/<Tên>.json    mỗi nhân vật = 1 spec (thân gốc + danh sách op)
  charkit/build.py    trình dựng spec -> GLB
  charkit/rig_tools.py   load/export GLB, chuyển động phụ, mô phỏng xích xương (đuôi, váy, áo choàng, tóc)
  charkit/mesh_tools.py  vật liệu, tinh thể, sừng/nón cong, ghép phụ kiện vào thân có skin
  custom/             nhân vật không theo dáng người: zeph, veyra, ordun
  pipeline/           retarget mocap Mixamo, sửa thời lượng clip, render review, manifest
  out/                GLB kết quả + manifest.json
```

## Quy trình

1. **Thân gốc**: 12 NPC trong `fantasy-npc-merged/` (Adventurer, Alchemist, Archer, Dwarf, Elf, Healer, Innkeeper, Knight, Mage, Merchant, Rogue, VillageGuard). Bộ xương đặt tên chuẩn Mixamo: Hips, Spine, Spine1, Spine2, Neck, Head, Left/RightShoulder, Arm, ForeArm, Hand, 5 ngón × 3 đốt, UpLeg, Leg, Foot, ToeBase. Thêm Root, Socket_* (gắn vũ khí) và tuỳ thân có SkirtFront/Back/Left/Right 1–2, Cape1–3.
2. **Mocap**: `pipeline/retarget_mixamo.py` gắn mọi FBX trong `mocap/mixamo`, `mocap/mixamo_skills`, `mocap/mixamo_npc` lên từng thân gốc. Tên file `clip__mo-ta.fbx`, phần trước `__` là tên clip. Động tác theo vũ khí đặt ở `mocap/mixamo/classes/<staff|bow>/` và được chọn theo `loadout.mainHand` trong manifest. Kết quả: `test-output/mocap-retarget/<Thân>.glb` (84 clip), báo cáo trong `reports/`.
   ```
   cd test-output/mocap-retarget && ./scripts/run_all.sh
   ```
   Clip mới tự thêm thành NLA track. Clip lặp (idle, walk, run, combatIdle…) được đóng vòng và đứng tại chỗ; tốc độ bước chân ghi vào báo cáo (clipGroundSpeed).
3. **Nhân vật**: viết `specs/<Tên>.json`, rồi:
   ```
   ./build_all.sh <Tên>
   ```

## Spec

```json
{"name": "Ten", "seed": 1, "ops": [
  {"op": "base", "body": "Mage"},
  {"op": "recolor", "parts": {"shirt": [0.2, 0.3, 0.6], "eye": {"Base Color": [1,0.5,0.1], "Emission Color": [1,0.5,0.1], "Emission Strength": 3}}},
  {"op": "horns"},
  {"op": "scale", "value": 1.2}
]}
```

Điểm trên rig viết dạng `"Bone"` (đầu xương), `"Bone.tail"` (cuối xương) hoặc `"Bone@0.4"` (nội suy đầu→cuối, có thể >1).

| op | Tác dụng | Tham số chính |
|---|---|---|
| base | Nạp thân gốc đã có mocap | body |
| recolor | Đổi màu theo hậu tố vật liệu (skin, hair, shirt, pants, boots, hood, steel…) | parts |
| ghost | Biến mọi vật liệu thành trong suốt, phát sáng (trạng thái hồn) | alpha, tint, emit |
| crystals | Cụm tinh thể quanh một điểm, hoặc vòng (vương miện) | at, mode, count, length, radius, material |
| horns | Cặp sừng cong trên đầu | at, length, radius, curve |
| spikes | Gai dọc các xương | bones |
| tail | Đuôi trên chuỗi xương mới, mô phỏng đung đưa | from, bones, segment, radius, sim |
| snake_body | Bỏ chân, thay bằng đuôi rắn nằm đất, thêm clip `slither` | radius, ground_segments |
| scale_plates | Vảy trên cẳng tay và cổ | material |
| waist_cut | Cắt thân dưới một độ cao (nửa chìm trong nước) | at, offset |
| ribbons | Dải treo từ đầu (tóc rong biển, vải), mỗi dải một chuỗi xương mô phỏng | count, length, width, materials |
| foam_ring | Vòng bọt ở mặt cắt | radius |
| cloak | Áo choàng sau lưng bám Spine2/Skirt, tuỳ chọn tinh thể viền | material, hem_crystals |
| rings | Vòng/đai: hình xăm, cổ áo, vòng đầu, biểu tượng | at/along, R, r, count, step |
| blobs | Khối nhỏ gắn xương (quầng thâm, bướu…) | at, offsets, sizes |
| cone | Một nón/mũ cong | at, length, radius, direction |
| brazier | Lò lửa đá gắn Root | at |
| shackle_chains | Cùm + xích võng từ xương đến điểm neo (mặc định là lò lửa) | bones, anchor, links, sag |
| keep_clips / drop_clips | Giữ hoặc bỏ clip | clips |
| hips_offset_clip | Clip mới = clip nguồn + nâng/hạ hông (rise/sink) | name, source, frames, from, to |
| scale | Phóng to/thu nhỏ cả nhân vật | value |
| ground_offset | Đưa mặt cắt (mặt nước) về z = 0 | to: "cut" |
| statue | Tạo dáng rồi nung thành tượng đá tĩnh (không rig) | pose: [{bone, aim/axis+deg, twist}] |

Mô phỏng: mọi op tạo chuỗi xương (tail, snake_body, ribbons) được chạy mô phỏng lò xo trên **toàn bộ** clip lúc export, nên đuôi/tóc tự trễ nhịp theo chuyển động mocap.

## Lưu ý runtime

- GLB chưa nén meshopt; chạy bước nén của pipeline game trước khi đóng gói.
- Lira_ghost: material alphaMode BLEND (alpha 0.45). Tắt castShadow và giảm alpha theo chỉ số mạch.
- Naiya: mặt nước ở z = 0 của model. Ordun: mắt nhắm khi scale xương EyeL/EyeR = 0.
- Tượng đá là mesh tĩnh.
