# Cổng Cổ Tích

Game thủ thành nhàn rỗi trên trình duyệt. Mười sáu người bạn cổ tích, mỗi lần năm người, đứng trên tường thành, tự đánh quái đi tới cổng. Người chơi nâng cấp, bấm chiêu, chọn phép màu, mở rương, sưu tầm cổ vật và kể lại câu chuyện để mạnh hơn.

Luật chơi, hình hiệu ứng và nhạc nền viết bằng JavaScript thuần, không thư viện runtime. Hình ảnh nằm trong `art/` (1078 KB WebP).

## Chạy

Cần Node 20 trở lên.

```bash
npm start        # http://localhost:4173
npm run lint     # ESLint kiểm tra js/, tools/, cloud/
npm run typecheck # TypeScript checkJs (--noEmit)
npm test         # kiểm tra sim + bot 6h, storage, tools, worker & PWA
npm run build    # xuất dist/site/ (Cloudflare) và dist/cong-co-tich.html (1 tệp)
npm run anim:build # dựng xương & kết xuất 42 sprite sheet hoạt ảnh bằng Blender
```

`npm run test:quick` bỏ qua phần bot 6 giờ.

## Tính năng chính

- **Hoạt ảnh nhân vật kết xuất bằng Blender**: toàn bộ 42 nhân vật (16 anh hùng, 15 quái, 11 trùm) được dựng xương 5 khớp trên lưới 2.5D và kết xuất thành sprite sheet 8 khung (`idle`/`walk` + `action`/`lunge`/`trick`) trong `art/anim/`. Chi tiết kỹ thuật xem [docs/blender-animation-pipeline.md](docs/blender-animation-pipeline.md).
- **8 vùng đất** (`Rừng Thì Thầm` → `Đỉnh Sao Rơi`) với 11 trùm có kỹ năng riêng, ba vùng có thêm trùm thứ hai từ đợt 81 (gọi quân, giáp cứng, hồi máu, ném đá, băng giá làm chậm, tách kẹo, tăng tốc quái).
- **11 phép màu** đều có tranh riêng, **6 cổ vật vĩnh viễn**, **nhiệm vụ lặp vô hạn** sau 23 nhiệm vụ cốt truyện.
- **Tích luỹ khi vắng mặt**: tự đẩy đợt cũ tới `top - 1` (không vượt trùm mới), nhận vàng thụ động + **Rương Cổ Tích** (mỗi giờ vắng mặt +1 rương, mở nhận vàng + 60 giây tăng lực +50% sát thương & tốc đánh).
- **Tốc độ x5** mở khóa từ lần kể lại đầu tiên, tự bật `x5` sau khi kể lại và tự hạ về `x2` khi tới mốc cũ `top`.
- **Tự nâng cấp tướng đang ra trận** (`autoUp`), **ưu tiên mục tiêu** (Gần nhất / Máu dày / Trùm / Bay), **kích duyên đội hình** và **báo tỉ lệ phủ sân** theo từng vị trí.
- **Nhạc nền ngũ cung** sinh bằng Web Audio theo từng vùng đất, chỉnh riêng âm lượng hiệu ứng & nhạc nền, hiệu ứng chuyển vùng 0,6s, phím tắt (`1-5` chiêu, `S` tốc độ, `A` tự chiêu, `U` tự nâng, `Q/W/E` chuyển tab).
- **PWA** (`manifest.webmanifest` + `sw.js` phạm vi `./`), đồng bộ đám mây Cloudflare & Bảng xếp hạng qua tài khoản **Chat** (`chat.lazybutts.com/defense/`).

## Triển khai Cloudflare (`chat.lazybutts.com/defense/`)

1. Đóng gói bản tĩnh:

   ```bash
   npm run build
   ```

2. Bản lưu nằm trong SQLite của Durable Object `DefenseStore` (`cloud/index.js`), giống Chat. Bảng tự tạo ở lần chạy đầu, không cần tạo database.

3. Deploy Worker (yêu cầu Worker `chat` cùng tài khoản Cloudflare để gắn Service Binding `CHAT`):

   ```bash
   npx wrangler deploy -c cloud/wrangler.jsonc
   ```

4. Repo `quyenanh198/Chat` có nút 🏰 mở game và `web/public/sw.js` bỏ qua `/defense`.

Mỗi bản lưu trên đám mây ghi kèm mã của trình duyệt đã gửi. Nhờ đó game chỉ hỏi chọn bản lưu khi có máy khác chơi tiếp.

## Mã nguồn

| Tệp | Việc |
| --- | --- |
| `js/data.js` | Số liệu: 16 anh hùng, 17 quái, 11 trùm, 8 vùng đất, 11 phép màu, 6 cổ vật, nhiệm vụ |
| `js/anim-data.js` | Siêu dữ liệu 42 sprite sheet hoạt ảnh sinh từ Blender |
| `js/sim.js` | Luật chơi thuần (chạy được trên Node & Cloudflare Worker) |
| `js/storage.js` | Codec Base64 UTF-8, `localStorage` theo `userId`, `BroadcastChannel`, API đám mây |
| `js/scene.js` | Dựng cảnh, phát sprite sheet hoạt ảnh Blender, chuyển vùng 0,6s, thời tiết |
| `js/sound.js` | SFX & nhạc nền ngũ cung Web Audio theo vùng đất |
| `js/ui/` | Các module giao diện (`dom`, `dialogs`, `team`, `gate`, `book`, `hud`) |
| `js/main.js` | Điều phối vòng lặp, phím tắt, đồng bộ đám mây & đăng ký SW |
| `art/anim/` | 42 sprite sheet WebP 8 khung kết xuất bằng Blender, chỉ tải khi nhân vật xuất hiện |
| `cloud/` | Cloudflare Worker (`index.js`, `worker.js`), `schema.sql`, `wrangler.jsonc` |
| `manifest.webmanifest`, `sw.js` | PWA cục bộ phạm vi `./` |
| `docs/blender-animation-pipeline.md` | Tài liệu kỹ thuật pipeline rigging & kết xuất Blender |
| `tools/` | `blender-animate.py`, `pack-anims.py`, `serve.mjs`, `build.mjs`, `gen-art.py`, các bộ kiểm thử |
