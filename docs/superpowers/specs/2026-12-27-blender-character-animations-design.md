# Thiết kế Pipeline Hoạt ảnh Nhân vật bằng Blender (Cổng Cổ Tích)

**Ngày:** 2026-12-27  
**Nhánh:** `feat/blender-character-animations`  
**Mục tiêu:** Thay thế ảnh tĩnh trên chiến trường bằng chuỗi hoạt ảnh đa khung hình được dựng xương (rigging) và kết xuất bằng **Blender 4.0** cho toàn bộ 32 nhân vật (8 anh hùng, 16 quái, 8 trùm), đồng thời giữ nguyên phong cách tranh cổ tích vẽ tay và tương thích hoàn toàn với bản tĩnh Cloudflare (`/defense/`) lẫn bản 1 tệp (`dist/cong-co-tich.html`).

---

## 1. Bối cảnh & Yêu cầu

- Hiện tại [js/scene.js](../../../js/scene.js) vẽ mỗi nhân vật bằng một ảnh tĩnh `art/<id>.webp` và chỉ dùng `translate` / `rotate` / `scale` cứng trên Canvas 2D.
- Người dùng yêu cầu dùng **Blender** để tạo chuyển động thực sự cho các nhân vật trong game, sau đó commit, merge vào `main` và cập nhật đầy đủ tài liệu kỹ thuật.

### Ràng buộc
- **0 thư viện runtime mới** phía trình duyệt (vẫn Vanilla ES modules + Canvas 2D).
- **Giữ nguyên bản sắc tranh cổ tích vẽ tay** từ `art/*.webp` (không thay bằng mô hình 3D khối cầu/hộp đơn điệu lạc tông với nền `nen-rung.webp`, `nen-dong.webp`, `thanh.webp`).
- **Tương thích đầy đủ:**
  - `art/<id>.webp` vẫn giữ nguyên cho chân dung độ phân giải cao trong hộp thoại (`V.portrait`) và làm fallback an toàn.
  - Hỗ trợ `prefers-reduced-motion: reduce` (khi bật, hiển thị khung tĩnh 0).
  - Bản `dist/site/` (Cloudflare + PWA `sw.js`) và `dist/cong-co-tich.html` (1 tệp offline) đều đóng gói đúng `art/anim/*.webp`.
  - Tổng dung lượng `art/anim/` gọn nhẹ (~500–900 KB WebP) để tải nhanh trên di động.

---

## 2. So sánh các hướng tiếp cận

| Tiêu chí | Hướng A: Blender 2.5D Rigging trên tranh gốc (Chọn) | Hướng B: Dựng lại nhân vật 3D low-poly từ đầu |
| --- | --- | --- |
| Phong cách mỹ thuật | Giữ 100% nét vẽ cổ tích nguyên bản, đồng nhất tuyệt đối với nền & thành | Lạc tông với tranh nền 2D vẽ tay |
| Độ chân thực chuyển động | Xương Blender 5 khớp (`root`, `torso`, `head`, `left`, `right`) + biến dạng lưới 20×20 + độ cong 2.5D | Chuyển động 3D tự do nhưng thẩm mỹ kém nếu tự sinh hình khối |
| Tái lập (Reproducible) | 1 lệnh `npm run anim:build` chạy `blender --background --python tools/blender-animate.py` | Tốn nhiều công chỉnh tay cho 32 nhân vật |
| Hiệu năng render headless | Cycles CPU (`samples=4`, `Emission+Transparent`, `Standard` view transform) không cần GPU/X11 | Cần ánh sáng, vật liệu PBR, render lâu hơn nhiều |

**Quyết định:** Chọn **Hướng A**.

---

## 3. Kiến trúc Pipeline Blender (`tools/blender-animate.py`)

1. **Dựng lưới 2.5D có chiều sâu:**
   - Từ `art/<id>.webp`, tạo lưới phẳng chia nhỏ `20 × 20` theo đúng tỉ lệ khung hình `aspect = w / h`, tâm đáy đặt tại `(0, 0, 0)`, cộng độ phồng nhẹ theo trục Y (`y = -0.045 * (1 - r²)`) để khi xương xoay tạo hiệu ứng thị sai 2.5D tự nhiên.
2. **Hệ xương Armature 5 khớp & trọng số đỉnh mượt:**
   - `root` (gốc chân) → `torso` (thân) → `head` (đầu), `left` (tay/cánh trái), `right` (tay/cánh phải).
   - Gán trọng số đỉnh (vertex weights) bằng hàm Gaussian chuẩn hoá theo vùng toạ độ `(u, v)` — đảm bảo biến dạng mềm mại, không gãy nét, không bao giờ lỗi heat-weighting.
3. **8 bộ chuyển động (Archetypes) × 8 khung hình mỗi nhân vật:**
   - **Khung 0–3 (`idle` / `walk`):** vòng lặp liền mạch (thở, bước đi, trườn, vỗ cánh, lơ lửng, dậm chân).
   - **Khung 4–7 (`action`):** pha ra đòn / tung chiêu / bổ nhào / chiêu trùm (co người lấy đà → vung mạnh → hồi dáng).
   - Phân nhóm:
     - `hero_melee`: `noi`, `bot`, `gai`
     - `hero_ranged`: `la`, `coc`, `tic`
     - `hero_float`: `may`, `rong`
     - `foe_walk`: `nam`, `bi`, `de`, `giap`, `keo`, `banhquy`
     - `foe_crawl`: `sau`, `oc`, `da`, `bang`
     - `foe_fly`: `qua`, `co`, `sao`
     - `foe_ghost`: `ma`, `nen`, `suong`
     - `boss`: `vuanam`, `bunhin`, `rua`, `ongda`, `mo`, `thuytinh`, `keocung`, `dongho`
4. **Kết xuất Cycles CPU chuẩn màu & đóng gói WebP:**
   - Camera Orthographic có lề an toàn (`pad = 1.24`) để xương vươn ra không bị cắt mép.
   - `view_transform = 'Standard'`, `film_transparent = True`, shader `Emission (1.0)` + `Transparent BSDF` theo kênh `Alpha` giúp màu tranh giữ nguyên độ tươi gốc.
   - Đóng gói 8 khung thành 1 dải ngang `art/anim/<id>.webp` (chiều cao khung `144px` cho tướng/quái, `168px` cho trùm; WebP `quality=80, method=6`) và tự sinh bảng siêu dữ liệu `js/anim-data.js`.

---

## 4. Tích hợp Runtime & Build

- **`js/anim-data.js`** (tự sinh): chứa `ANIM` map cho 32 nhân vật (`frames`, `fw`, `fh`, `idle`, `action`, `fps`, `pad`, `archetype`) + hằng số `ANIM_META`.
- **`js/scene.js`**:
  - Tải song song `art/anim/<id>.webp` (key `anim-<id>`) trong `load()`, ánh xạ alias `PIC['anim-bicon'] = PIC['anim-bi']`, `PIC['anim-keocon'] = PIC['anim-keo']`.
  - Hàm vẽ khung `drawSpriteFrame(sheet, meta, frameIdx, x, y, w, h)` căn đúng chân nhân vật theo `pad` để tỉ lệ hiển thị khớp 100% vị trí trên tường thành và mặt đường.
  - Anh hùng: phát chu kỳ `idle` (`0..3`) theo thời gian `t`; khi vừa đánh/tung chiêu (`b.swing[i] < 0.34`) phát chuỗi `action` (`4..7`).
  - Quái & trùm: khi đang đi hoặc đứng đánh phát `idle/walk` (`0..3`); khi `lunge` tấn công cổng (`since < 0.32`) hoặc trùm tung `trick` (`t - f.trickT < 0.5`) phát `action` (`4..7`); khi `b.stop > 0` (đóng băng thời gian) giữ nguyên khung hiện tại!
  - Nếu bật `prefers-reduced-motion: reduce`, cố định khung `0`.
- **`tools/build.mjs`**:
  - Copy thư mục `art/anim/*.webp` vào `dist/site/art/anim/`.
  - Nhúng `art/anim/*.webp` vào `globalThis.ART['anim-<id>']` trong bản 1 tệp `dist/cong-co-tich.html`.
- **Kiểm thử:**
  - `tools/check.mjs`: xác minh đủ 32 tệp `art/anim/<id>.webp` tồn tại và khớp với `ANIM` trong `js/anim-data.js`.
  - `tools/test-tools.mjs`: xác minh `dist/site/art/anim/` có đủ sprite sheet sau khi build.
- **Tài liệu & Trình xem trực quan:**
  - Cập nhật `README.md` và thêm tài liệu kỹ thuật `docs/blender-animation-pipeline.md`.
  - Tạo artifact HTML tương tác (theo `generative_ui`) cho phép xem trực tiếp sprite-sheet hoạt ảnh từng nhân vật (Idle / Action / FPS / lưới 32 nhân vật).
