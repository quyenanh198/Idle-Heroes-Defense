# Pipeline Hoạt ảnh Nhân vật bằng Blender

Tài liệu kỹ thuật mô tả cách dựng xương (rigging), tạo hoạt ảnh 2.5D và kết xuất chuỗi khung hình (sprite sheet) bằng **Blender** cho toàn bộ **42 nhân vật** trong **Cổng Cổ Tích** (16 anh hùng, 15 quái, 11 trùm).

---

## 1. Tổng quan kiến trúc

```
art/<id>.webp (tranh cổ tích gốc)
        │
        ▼
tools/blender-animate.py   (Blender headless, Cycles CPU, Standard sRGB)
  ├─ Lưới 20×20 có độ phồng 2.5D (y = -0.045 * (1 - r²))
  ├─ Armature 5 xương đồng trục (root, torso, head, left, right)
  ├─ Trọng số đỉnh Gaussian chuẩn hoá mượt
  └─ Keyframe 8 khung (0..3 idle/walk + 4..7 action/lunge/trick)
        │
        ▼
.tmp-anim/<id>/f0..7.png + meta.json
        │
        ▼
tools/pack-anims.py        (Pillow WebP quality=80, method=6)
  ├─ art/anim/<id>.webp    (dải ngang 8 khung RGBA)
  └─ js/anim-data.js       (siêu dữ liệu fw, fh, fps, padTop, padBottom, archetype)
        │
        ▼
js/scene.js                (phát khung theo trạng thái chiến đấu trên Canvas 2D)
```

---

## 2. Hệ xương & Quy ước trục toạ độ

Mọi xương trong `tools/blender-animate.py` đều được đặt hướng dọc `+Z` với `roll = 0` trong `EDIT` mode:

| Xương | Cha | Vai trò biến dạng |
| --- | --- | --- |
| `root` | — | Nhún chân, bước đi, bật nhảy, phóng người (`lunge`), co giãn toàn thân |
| `torso` | `root` | Thở, nghiêng thân, xoay 2.5D nhẹ khi ra đòn |
| `head` | `torso` | Gật đầu, giật ngược khi bắn, húc đầu |
| `left` | `torso` | Tay trái / khiên / cánh trái / vạt áo trái |
| `right` | `torso` | Tay phải / vũ khí / cánh phải / vạt áo phải |

Nhờ tất cả 5 xương dùng chung một hệ trục cục bộ:
- `+X` cục bộ = sang phải màn hình
- `+Y` cục bộ = hướng lên trên màn hình
- `+Z` cục bộ = hướng ra phía camera (nên xoay quanh trục Z cục bộ là xoay nghiêng 2D trong mặt phẳng màn hình, xoay quanh trục Y cục bộ là hiệu ứng xoay 2.5D có chiều sâu)

Trọng số đỉnh (vertex weights) được tính bằng hàm Gaussian chuẩn hoá theo toạ độ UV `(u, v)` thay vì automatic heat-weighting, đảm bảo lưới 20×20 biến dạng mềm mại và không bao giờ lỗi trên lưới phẳng mỏng.

---

## 3. 8 nhóm chuyển động (Archetypes)

Mỗi sprite sheet gồm đúng **8 khung hình** (`frames = 8`):
- **Khung `0..3` (`idle` / `walk`):** vòng lặp tuần hoàn liền mạch.
- **Khung `4..7` (`action`):** pha ra đòn / tung chiêu / bổ nhào / chiêu trùm (lấy đà → đỉnh điểm → theo đà → hồi dáng).

| Archetype | Nhân vật | Chiều cao khung | FPS | Đặc trưng chuyển động |
| --- | --- | --- | --- | --- |
| `hero_melee` | `noi`, `bot`, `kiem`, `ren`, `trong`, `khi`, `rong` | 256px | 6–7 | Thở nhịp nhàng, giương vũ khí lấy đà rồi bổ mạnh về trước |
| `hero_ranged` | `la`, `coc`, `sen`, `hac`, `no`, `thuy`, `sao`, `meo`, `thuoc` | 256px | 7–8 | Nhún nhấp nhẹ, kéo cung/ná lùi sau rồi giật nảy khi bắn |
| `hero_float` | (chưa dùng) | 256px | 6–7 | Lơ lửng + vỗ cánh/mây hai bên, vọt lên khi tung đòn |
| `foe_walk` | `nam`, `bi`, `cua`, `soi`, `da`, `heo`, `keo`, `banhquy` | 256px | 7–10 | Bước nhún lắc hai bên, húc mạnh vào cổng khi áp sát |
| `foe_crawl` | `nhen`, `oc`, `bang` | 256px | 6–9 | Co duỗi thân theo kiểu sâu đo / trượt nặng, dập mạnh khi đánh |
| `foe_fly` | `qua`, `co`, `tinhsao` | 256px | 9–10 | Vỗ cánh biên độ lớn (`±28°`), bổ nhào khi tấn công |
| `foe_ghost` | `suong` | 256px | 6–7 | Uốn lượn chữ S ngược pha giữa thân và đầu, bùng sáng khi tấn công |
| `boss` | `vuanam`, `cayda`, `trau`, `rua`, `casau`, `ho`, `cao`, `rongxanh`, `thuytinh`, `keocung`, `dongho` | 400px | 6–7 | Bước dậm nặng nề, gồng người rồi giáng chiêu trùm |

Quái được vẽ nhìn về phía cổng (bên trái) thì động tác được lật lại; chín con vẽ nhìn sang phải nằm trong `FACE_RIGHT`, `js/scene.js` lật cả hình.

Hai biến thể nhỏ dùng chung sprite sheet với bản gốc (alias ở runtime trong `js/scene.js`): `bicon → bi`, `keocon → keo`.

---

## 4. Kết xuất chuẩn màu & Căn chân chính xác

- **Render engine:** Cycles CPU (`samples = 4`, `max_bounces = 0`, `transparent_max_bounces = 2`, `film_transparent = True`). Không cần GPU hay X11, tốc độ ~0,02 giây/khung.
- **Màu sắc:** `view_transform = 'Standard'` kết hợp shader `Image Texture → Emission (1.0)` trộn với `Transparent BSDF` theo kênh `Alpha`, giữ 100% độ tươi của tranh vẽ tay gốc.
- **Camera Orthographic:** `sensor_fit = 'VERTICAL'`, `ortho_scale = 1 + PAD_TOP + PAD_BOTTOM = 1.32` (`PAD_TOP = 0.2`, `PAD_BOTTOM = 0.12`, `PAD_X = 0.3`).
- **Căn toạ độ trên Canvas (`js/scene.js`):**
  - Chiều cao vẽ khung: `drawH = h * (1 + padTop + padBottom)`
  - Chiều rộng vẽ khung: `drawW = drawH * (fw / fh)`
  - Gốc vẽ: `drawX = w * (0.5 - ox) - drawW / 2`, `drawY = -h * (1 + padTop)`
  - Nhờ đó bàn chân và tâm nhân vật khớp chính xác 100% với vị trí trên tường thành và mặt đường như ảnh tĩnh trước đây.

---

## 5. Cách tái sinh & Chỉnh sửa

Yêu cầu cài Blender 4.0+ (`sudo apt-get install -y blender`) và Python 3 + Pillow.

```bash
# Kết xuất và đóng gói toàn bộ 42 nhân vật
npm run anim:build

# Chỉ kết xuất thử một vài nhân vật (và lưu file .blend để mở kiểm tra trong Blender GUI)
blender --background --python tools/blender-animate.py -- --only noi,qua --save-blend
python3 tools/pack-anims.py --keep-frames
```

Sau khi tái sinh, chạy `npm run lint && npm run typecheck && npm run build && npm test` để kiểm tra đủ 42 sprite sheet, metadata `js/anim-data.js`, bản tĩnh `dist/site/art/anim/` và bản 1 tệp `dist/cong-co-tich.html`.
