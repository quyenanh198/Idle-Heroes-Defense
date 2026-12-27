# Kế hoạch triển khai: Hoạt ảnh nhân vật bằng Blender

**Spec:** [2026-12-27-blender-character-animations-design.md](../specs/2026-12-27-blender-character-animations-design.md)  
**Nhánh:** `feat/blender-character-animations`

## Danh sách nhiệm vụ

1. **Task 1 — Xác nhận Blender 4.0 headless & tạo `tools/blender-animate.py`:**
   - Chạy thử Blender headless, xác nhận hỗ trợ nạp `.webp` và Cycles CPU transparent render.
   - Viết `tools/blender-animate.py` dựng lưới 20×20 + Armature 5 xương (`root`, `torso`, `head`, `left`, `right`) + 8 bộ chuyển động (`hero_melee`, `hero_ranged`, `hero_float`, `foe_walk`, `foe_crawl`, `foe_fly`, `foe_ghost`, `boss`) + đóng gói 8 khung thành `art/anim/<id>.webp` + sinh `js/anim-data.js`.
   - Thêm script `"anim:build"` vào `package.json`.
2. **Task 2 — Chạy pipeline Blender cho toàn bộ 32 nhân vật:**
   - Chạy `npm run anim:build` để xuất 32 sprite sheet vào `art/anim/*.webp` và `js/anim-data.js`.
   - Kiểm tra kích thước ảnh, kênh alpha, không cắt mép và tổng dung lượng `art/anim/`.
3. **Task 3 — Viết kiểm thử RED trước, sau đó tích hợp runtime & build (TDD):**
   - Thêm kiểm thử vào `tools/check.mjs` (32 sprite sheet + `ANIM` metadata) và `tools/test-tools.mjs` (`dist/site/art/anim/`).
   - Cập nhật `js/scene.js` để tải và phát sprite sheet theo trạng thái (`idle`/`walk`, `action`/`lunge`/`trick`, đóng băng khi `b.stop > 0`, hỗ trợ `prefers-reduced-motion`).
   - Cập nhật `tools/build.mjs` để xuất `dist/site/art/anim/` và nhúng `anim-<id>` vào `dist/cong-co-tich.html`.
   - Cập nhật `sw.js` bump cache version (`cong-co-tich-v3`).
4. **Task 4 — Cập nhật tài liệu kỹ thuật & trình xem tương tác:**
   - Tạo `docs/blender-animation-pipeline.md` mô tả kiến trúc rig, tham số archetype, định dạng sprite sheet và cách tái sinh.
   - Cập nhật `README.md` (lệnh `npm run anim:build`, bảng mã nguồn, kiến trúc hoạt ảnh).
   - Tạo artifact HTML tương tác (Generative UI) để xem trước chuyển động các nhân vật.
5. **Task 5 — Kiểm chứng toàn bộ, commit và merge vào `main`:**
   - Chạy `npm run lint && npm run typecheck && npm run build && npm test`.
   - Kiểm tra trực quan bằng trình duyệt hoặc kiểm tra PNG khung hình.
   - Commit trên nhánh `feat/blender-character-animations`, merge vào `main`, push `origin/main` và dọn worktree.
