# Thiết kế nâng cấp toàn diện: Cổng Cổ Tích (Idle-Heroes-Defense)

- **Ngày:** 2026-12-27
- **Trạng thái:** Sẵn sàng duyệt
- **Commit nền:** `7b600dd` (`main`)
- **Phạm vi:** Nâng cấp tuần tự 5 giai đoạn (Phase 1 → Phase 5), tích hợp cơ chế idle offline tích lũy, tốc độ `5x` sau reset, tự động nâng cấp tướng trong trận, và triển khai trên Cloudflare tại `chat.lazybutts.com/defense/` dùng chung tài khoản Chat (`quyenanh198/Chat`).

---

## 1. Tổng quan & Mục đích

**Cổng Cổ Tích** hiện có nền móng gọn nhẹ (khoảng 780 dòng JS/CSS/HTML thuần, 0 dependency, 30 ảnh WebP ~1.1 MB, `js/sim.js` hoàn toàn headless và chạy thẳng trên Node để kiểm thử cân bằng). Tuy nhiên, đợt audit đã xác minh 13 lỗi/rủi ro (đáng chú ý nhất là mất vàng offline khi thoát sớm/sleep máy, overkill làm mất hiệu ứng đạn, `btoa` lỗi Unicode, code viết nén 1 dòng dài thiếu lint/typecheck/CI), điểm nghẽn cân bằng ở đợt 68–70 (chững gần 2 giờ theo bot 6h), nội dung lặp lại sau đợt 50, và thiếu hạ tầng lưu trữ đám mây/PWA.

Bản thiết kế này định hình lộ trình **5 giai đoạn theo đúng thứ tự ưu tiên 1 → 5**, biến trò chơi thành một webgame thủ thành nhàn rỗi hoàn chỉnh, ổn định, sâu chiến thuật, giàu nội dung và đồng bộ mượt trên hệ sinh thái `chat.lazybutts.com`.

---

## 2. Mục tiêu, Ngoài phạm vi & Phản mục tiêu

### Mục tiêu (Goals)
- Thực thi theo **5 giai đoạn độc lập 1 → 5**; kết thúc mỗi giai đoạn game đều chạy ổn, pass toàn bộ kiểm thử và CI.
- Giữ **0 runtime dependency ở client** (chỉ dùng `devDependencies` cho lint, typecheck và đóng gói).
- Giữ `js/sim.js` hoàn toàn headless (không đụng DOM/Browser API) để Node chạy test và bot cân bằng.
- Bổ sung đúng 3 trải nghiệm người dùng yêu cầu:
  1. **Offline tích lũy kết hợp** (đẩy đợt cũ + vàng + Rương Cổ Tích theo giờ).
  2. **Tốc độ `5x` sau reset** (mở khóa khi `told >= 1`, tự bật `x5` khi vừa reset và tự hạ về `x2` khi chạm mốc `s.top`).
  3. **Tự động nâng cấp tướng đang trong trận** khi đủ vàng.
- Triển khai trên **Cloudflare** tại `chat.lazybutts.com/defense/`, dùng chung cookie đăng nhập `lb_session` của repo `quyenanh198/Chat` mà **không sửa backend/auth của `Chat`** (chỉ có 1 ngoại lệ nhỏ đã được duyệt: thêm `'/defense'` vào allowlist điều hướng của `Chat/web/public/sw.js` giống các game anh em).
- Lưu tiến trình trên **Cloudflare D1**, đồng thời giữ chế độ khách (`localStorage`) và tự đồng bộ khi có phiên đăng nhập Chat.
- Đóng gói được cả **thư mục tĩnh cho Cloudflare Assets (`dist/site/`)** lẫn **1 tệp HTML offline (`dist/cong-co-tich.html`)**.

### Ngoài phạm vi (Non-Goals)
- Không viết lại bằng React, Vue, hay engine game bên thứ ba.
- Không chỉnh sửa backend, auth hay database của repo `quyenanh198/Chat` (chỉ thêm `'/defense'` 1 dòng vào `Chat/web/public/sw.js` ở Phase 5).
- Không làm tính năng nạp tiền, gacha, hay PvP thời gian thực.

### Phản mục tiêu (Anti-Goals)
- Không làm nặng thời gian tải trên di động (giữ tổng dung lượng `art/` ≤ 1.6 MB).
- Không làm mất hoặc hỏng save cũ `v: 1` của người chơi.
- Không để cơ chế offline hay tốc độ `5x` tự động vượt qua **trùm mới lần đầu** (mất cảm giác tự tay đánh trùm).

---

## 3. Ràng buộc & Tích hợp hệ thống

- **Môi trường chạy & build:** Node.js ≥ 20, Cloudflare Workers Free plan, Cloudflare D1, Cloudflare Assets.
- **Tương thích save cũ:** Save hiện tại ở `localStorage` key `cong-co-tich-1` có `v: 1`. Mọi bản ghi `v: 1` phải được nâng cấp không mất mát dữ liệu qua hàm `migrate(raw)` sang `v: 2`.
- **Đường dẫn tương đối toàn cục:** Mọi đường dẫn tĩnh và API phía client dùng đường dẫn tương đối (`./art/...`, `./icon.svg`, `./style.css`, `./api/...`, và trong `manifest.webmanifest` dùng `start_url: "./"`, `scope: "./"`). Nhờ đó game chạy đúng ở cả:
  - `/` (local dev qua `tools/serve.mjs`)
  - `/defense/` (Cloudflare route `chat.lazybutts.com/defense/*`)
  - Tệp đơn `dist/cong-co-tich.html` (asset inline qua `globalThis.ART`).
- **Tích hợp đăng nhập Chat (`quyenanh198/Chat`):**
  - Chat phát phiên bằng JWT `HS256` trong cookie `lb_session` (`httpOnly`, `secure`, `sameSite: 'lax'`, `path: '/'`, TTL 30 ngày, `sub = userId`) trên host `chat.lazybutts.com`.
  - Worker `defense` nằm cùng host `chat.lazybutts.com/defense/*`, do đó trình duyệt tự gửi cookie `lb_session` trên mọi yêu cầu `./api/*`.
  - Xác thực cookie thực hiện qua **Cloudflare Service Binding `CHAT`** gọi nội bộ `/api/me` của Worker `chat` (tái sử dụng nguyên vẹn logic kiểm tra thu hồi phiên sau đổi mật khẩu và lấy `id`, `username`, `display_name`, `avatar_at`).
  - Hỗ trợ fallback xác thực bằng `SESSION_SECRET` (JWT HS256) khi chạy local dev / test không có Service Binding.

---

## 4. Các phương án kiến trúc đã cân nhắc

| Phương án | Mô tả | Đánh đổi | Quyết định |
| --- | --- | --- | --- |
| **Cách A** | Giữ lõi Vanilla ES Modules + JSDoc TypeScript (`tsc --noEmit`) + ESLint + `esbuild` + Cloudflare Worker & D1 + Service Binding sang `chat` | Siêu nhẹ, 0 runtime dep, ít công migrate ở Phase 1, khớp thẳng `tools/check.mjs`; UI DOM thuần nên cần tách module rõ ràng | **Đã chọn** |
| **Cách B** | Giữ lõi Vanilla + Cloudflare Worker & 1 SQLite Durable Object (`DefenseServer`) giống `ChatServer` | Đồng nhất 100% mô hình với `Chat`, transaction SQLite đơn luồng; hơi dư nếu chỉ cần save + leaderboard và phải tự quản lý SQL migration trong DO | Loại |
| **Cách C** | Chuyển frontend sang TypeScript + Vite SPA + Cloudflare Worker & D1 | Type-safety chặt và HMR tốt; mất tính mở thẳng không cần build của repo gốc, tốn công migrate Phase 1 và `tools/check.mjs` | Loại |

**Lý do chọn Cách A:** Giữ trọn bản sắc gọn nhẹ của **Cổng Cổ Tích**, có đủ typecheck/lint/CI an toàn ngay từ Phase 1 để đi xa qua 5 giai đoạn, đồng thời Cloudflare D1 + Service Binding là giải pháp miễn phí, đơn giản và bền vững nhất cho nhu cầu lưu save + bảng xếp hạng trên `chat.lazybutts.com/defense/`.

---

## 5. Thiết kế chi tiết 5 Giai đoạn (Phase 1 → Phase 5)

### Phase 1 — Ổn định, Vá 13 Lỗi & Nền tảng Kỹ thuật

**Tổ chức mã nguồn & công cụ:**
- Format lại toàn bộ `js/*.js`, `style.css`, `tools/*.mjs` thành mã đa dòng dễ đọc, dễ review diff.
- Tách `js/main.js` thành:
  - `js/main.js`: khởi tạo, vòng lặp `requestAnimationFrame`, kết nối sự kiện.
  - `js/storage.js`: đọc/ghi `localStorage`, export/import UTF-8, (và sync adapter ở Phase 5).
  - `js/ui/team.js`, `js/ui/gate.js`, `js/ui/book.js`, `js/ui/hud.js`, `js/ui/dialogs.js`: quản lý từng tab/phần giao diện và helper DOM chung (`put`, `width`, `esc`).
- Thêm `devDependencies`: `eslint`, `typescript`, `esbuild`.
- Thêm `jsconfig.json` (`checkJs: true`, `strict: false` khởi điểm, kiểm tra toàn bộ `js/` và `tools/`), `eslint.config.mjs`, và `.github/workflows/ci.yml` chạy:
  `npm run lint && npm run typecheck && npm test && npm run build`.
- Giữ `package.json` có các scripts rõ ràng: `start`, `test`, `test:quick`, `lint`, `typecheck`, `build`.

**Kế hoạch vá đủ 13 lỗi/rủi ro từ audit:**
1. **Offline rate & sleep/đa tab (`js/sim.js:94`, `js/sim.js:40`, `js/main.js:86-87`):**
   - Cập nhật `s.rate` bằng EMA liên tục mỗi `5s` (thay vì chờ `30s`), không xóa trắng hoàn toàn khi `tell()` mà áp dụng hàm sàn `offlineRate(s)` tính từ `dps(s)` và `foeGold(s.wave)` nếu `s.rate` quá thấp hoặc bằng 0.
   - Trong `frame()`, phát hiện máy vừa thức giấc (khoảng cách wall-clock `Date.now() - lastFrameWall > 60_000`) → gọi `welcome()` **trước khi** `setInterval(save, 5000)` kịp ghi đè `s.last`.
   - Nghe sự kiện `storage` (và chuẩn bị kênh `BroadcastChannel` cho Phase 5) để không ghi đè save cũ từ tab khác.
2. **Overkill làm mất đạn & hiệu ứng (`js/sim.js:77`):**
   - Lưu tọa độ cuối `(q.lx, q.ly)` của mục tiêu mỗi bước bay.
   - Khi mục tiêu chết trước lúc đạn chạm:
     - `splash` (Bác Bột): vẫn nổ lan tại `(q.lx, q.ly)`.
     - `poison` (Cậu Cóc): chuyển sang quái sống gần `(q.lx, q.ly)` trong bán kính `1.8` bước (nếu có).
     - `chain` (Bà Mây): nhảy sang quái sống gần nhất trong bán kính `3.4` bước.
     - Đạn đơn (`noi`, `la`, `gai`, `tic`, `apple`): retarget sang quái sống gần `(q.lx, q.ly)` trong bán kính `1.4` bước (nếu có).
3. **Export/Import Unicode & nhãn tốc độ (`js/main.js:79,81`):**
   - Thay `btoa/atob` trực tiếp bằng helper UTF-8 dùng `TextEncoder`/`TextDecoder` + Base64.
   - Chạy `migrate()` trước `revive()` khi import để nhận cả save `v: 1` lẫn `v: 2`.
   - Sau khi import thành công, cập nhật lại nhãn nút `#speed`, `crew`, `offerKey`, `tab`.
4. **Giới hạn cấp `5000` & tràn `Infinity` (`js/sim.js:31-32`, `js/sim.js:10`, `js/sim.js:25-26`):**
   - Khai báo hằng `MAX_LEVEL = 5000` dùng chung cho `revive()`, `buyHero()`, `buyGate()`, `most()`.
   - Đổi `most(cost, gold, maxN)` sang tìm kiếm nhị phân `O(log n)` và kiểm tra `Number.isFinite(c)` để tránh tràn `Infinity` ở cấp cổng cao (~4780).
5. **Kẹt lượt chọn phép màu khi max 65 bậc (`js/sim.js:36-39`, `js/main.js:43`):**
   - Khi `offers(s).length === 0` (đã max toàn bộ phép màu), hạ trùm mới thưởng vàng lớn `25 * foeGold(was) * goldMul(s)` thay vì tăng `s.offer`. Trong `revive()`, nếu `offers(s).length === 0` thì ép `s.offer = 0`.
6. **Bí Con tách ra xuyên Hàng Rào Gai (`js/sim.js:59,107`):**
   - Khi `bi` chết và `b.fence > 0 && f.x >= b.fenceX`, ép vị trí `bicon` sinh ra thỏa mãn `c.x >= b.fenceX + 0.35`.
7. **Lệch vị trí số sát thương đòn kết liễu (`js/scene.js:41`, `js/sim.js:58,112`):**
   - Bổ sung `type: f.type` vào event `hit` phát ra từ `hurt()`. Trong `scene.js:hear()`, dùng trực tiếp `e.z`, `e.type`, `e.y`, `e.size` mà không cần tra ngược `b.foes.find(...)`.
8. **`ResizeObserver` vẽ lại 13 canvas & ảnh tướng bị méo (`js/main.js:27,88`, `js/scene.js:105`):**
   - Guard `ResizeObserver`: chỉ gọi `V.fit()` khi `width` hoặc `height` đổi `> 1px`; không xóa/dựng lại `#skills` khi chỉ resize.
   - Đánh dấu cờ `data-painted` và chỉ vẽ portrait thẻ anh hùng khi thẻ thực sự hiển thị (`!c.d.hidden`) để nhận đúng kích thước thật `66×62` thay vì fallback `56×56`.
9. **Sai lệch mô tả lùi đợt khi thua Trùm & đóng băng 2.4s (`js/sim.js:92`, `js/main.js:39`, `js/scene.js:99`):**
   - Đồng bộ văn bản UI: ghi rõ thua thường lùi 1 đợt, thua trùm lùi 2 đợt.
   - Gửi `backTo: Math.max(1, s.wave - (isBoss(s.wave) ? 2 : 1))` trong event `fall` để banner hiện đúng số đợt sẽ quay lại.
   - Trong lúc `b.fallen > 0`, vẫn tiếp tục giảm hồi chiêu `b.ready` và giữ `b.bug` chuyển động thay vì đóng băng cứng.
10. **Dev server & bundler (`tools/serve.mjs:7`, `tools/build.mjs:3-9`):**
    - `tools/serve.mjs`: bọc `try/catch` cho `decodeURIComponent` (trả `400` khi URI lỗi) và kiểm tra path traversal bằng `resolve(root, '.' + file).startsWith(root)`.
    - `tools/build.mjs`: chuyển sang `esbuild` (loại bỏ regex parser ES module tự viết) để xuất cả:
      - `dist/site/` (HTML, CSS, JS bundle, `art/`, `icon.svg`, `manifest.webmanifest`, `sw.js`) dùng cho Cloudflare Assets ở `/defense/`.
      - `dist/cong-co-tich.html` (bản 1 tệp inline hoàn chỉnh).
11. **Điều kiện thừa trong Auto-cast (`js/sim.js:98`):**
    - Rút gọn điều kiện auto-cast còn `seen(b).length > 0` (và giữ riêng ngưỡng máu `< 70%` cho Hiệp sĩ Nồi).
12. **CSS dialog & bất nhất `dt` (`style.css:43,51`, `js/scene.js:78`):**
    - Bỏ dòng `background` thừa ở `dialog>.stack`; chuyển viền hoa văn góc `::after` sang vị trí bám khung dialog (không bị lệch khi cuộn nội dung dài).
    - Hiển thị lại `#pagebox` dạng thu gọn ở màn `<= 600px` khi `s.pagesAll > 0`.
    - Tách rõ `simDt` (cho hiệu ứng gắn trận đấu) và `realDt` (cho toast/rung màn hình) trong `V.draw()`.
13. **Chuẩn hóa đường dẫn tương đối (`index.html`, `js/scene.js`, `js/main.js`):**
    - Tất cả đường dẫn ảnh, stylesheet, icon, script dùng tiền tố tương đối `./` sẵn sàng cho subpath `/defense/`.

---

### Phase 2 — Chiều sâu Chiến thuật, Idle Offline, Tốc độ `5x` & Tự nâng cấp

#### 2.1. Save schema `v: 2` & Migrate từ `v: 1`
Các trường mới bổ sung vào `fresh()` (giá trị mặc định an toàn khi migrate từ `v: 1`):
- `v`: `2`
- `autoUp`: `false` (bật/tắt tự nâng cấp tướng đang ra trận)
- `chests`: `0` (số Rương Cổ Tích tích lũy chưa mở, tối đa `24`)
- `chestsOpened`: `0` (tổng số rương đã mở suốt đời, dùng để xét mở khóa Cổ vật)
- `chestBuff`: `0` (số giây buff từ rương còn lại, tối đa `600`; **đếm ngược theo thời gian thực `realDt`** khi online để giữ đủ 60 giây thực dù bật `x5`)
- `speed`: `1 | 2 | 5` (tốc độ hiện tại; `5` chỉ hợp lệ khi `told >= 1`)
- `autoSpeedReturn`: `false` (cờ đánh dấu đang chạy `x5` tự động sau reset để tự hạ về `x2` khi chạm `s.top`)
- `targets`: `{}` (map `heroId -> 'front' | 'strong' | 'boss' | 'air'`, mặc định `'front'`)
- `sfxVol`: `0.8` (mức âm lượng SFX `0..1`, migrate từ `mute: true` → vẫn giữ cờ `mute`)
- `bgmVol`: `0.35` (mức âm lượng nhạc nền `0..1`)
- `relics`: `{}` (map `relicId -> true` cho các Cổ vật vĩnh viễn đã mở khóa, Phase 3)
- `rev`: `0` (số phiên bản phục vụ đồng bộ khóa lạc quan trên Cloudflare ở Phase 5)

Hàm `migrate(raw)` nhận `raw.v === 1` (hoặc thiếu `v`), điền các trường mặc định mới và chuyển tiếp sang `revive()` mà không làm mất vàng, cấp tướng, trang sách, phép màu hay đội hình cũ.

#### 2.2. Cơ chế Offline Tích lũy (Hướng 1)
- Kích hoạt khi vắng mặt `sec >= 60`, giới hạn tối đa `awayHours(s) * 3600` (với `awayHours(s) = 8 + talent('ngu')` giờ).
- **Bước 1 — Tự đẩy đợt cũ (tối đa `s.top - 1`):**
  - Không bao giờ tự vượt qua `s.top` hay tự hạ trùm mới lần đầu.
  - Tính thời gian ước lượng qua từng đợt `w` từ `s.wave` tới `s.top - 1`:
    `needSec(w) = waveTotalHp(w) / Math.max(1, dps(s) * 0.75)`
    *(hệ số `0.75` phản ánh thời gian di chuyển của quái và khoảng nghỉ giữa đợt).*
  - Nếu `remSec >= needSec(w)`: tiến qua đợt `w`, cộng vàng quái + vàng thưởng qua đợt `foeGold(w) * goldMul(s) * 3`, trừ `needSec(w)` khỏi `remSec`, tăng `s.wave = w + 1`. Nếu `w > s.best` (chưa từng qua trong lượt kể lại hiện tại): cập nhật `s.best = w + 1`, và nếu `isBoss(w)` thì xử lý thưởng trùm (`s.offer++` nếu chưa max phép, ngược lại thưởng vàng).
  - Nếu không đủ thời gian hoặc `dps` quá thấp so với HP đợt `w` (`needSec(w) > 180` giây), dừng đẩy đợt tại `w`.
- **Bước 2 — Vàng thụ động cho thời gian dư:**
  - Phần `remSec` còn lại được quy đổi thành vàng: `Math.floor(offlineRate(s) * remSec * (0.5 + 0.1 * talent('ngu')))`.
- **Bước 3 — Tích lũy Rương Cổ Tích *(quyết định đề xuất)*:**
  - Mỗi **1 giờ** vắng mặt (`Math.floor(cappedSec / 3600)`), tặng **1 Rương Cổ Tích** (tối đa `awayHours(s)` rương mỗi lần quay lại, tổng trữ tối đa `24` rương).
  - Mở 1 rương (hoặc nút "Mở hết") tăng `s.chestsOpened` và nhận:
    - Vàng: `35 * foeGold(s.best) * goldMul(s)` mỗi rương.
    - Buff: cộng `+60s` hiệu ứng **`+50% sát thương & +50% tốc đánh`** (`s.chestBuff`, cộng dồn tối đa `600s`, chạy khi online theo **thời gian thực `realDt`** để không bị đốt nhanh gấp 5 lần khi bật `x5`).
- **UI chào mừng ("Mừng bạn về"):** hiển thị thời gian vắng mặt, số đợt đã tự đẩy (nếu có), tổng vàng nhận được, số Rương Cổ Tích mới (kèm nút mở ngay), và vẫn có nút mở rương tồn kho trong tab `Cổng và phép`.

#### 2.3. Tốc độ `5x` sau Reset
- Khi `s.told === 0`: nút tốc độ `#speed` xoay vòng `x1 ↔ x2`.
- Khi `s.told >= 1`: nút tốc độ `#speed` xoay vòng `x1 → x2 → x5 → x1`.
- Ngay khi thực hiện `tell(s)` (kể lại câu chuyện):
  - Tự đặt `s.speed = 5` và `s.autoSpeedReturn = true`.
  - Hiện toast: `"Tăng tốc x5 để lướt nhanh qua các đợt cũ"`.
- Trong vòng lặp tiến trình: khi `s.autoSpeedReturn && s.wave >= s.top`:
  - Tự hạ `s.speed = 2`, đặt `s.autoSpeedReturn = false`, cập nhật nút `#speed` và hiện toast `"Đã tới mốc xa nhất — hạ tốc về x2"`.
- Nếu người chơi bấm nút `#speed` thủ công bất cứ lúc nào: hủy cờ `s.autoSpeedReturn = false`.
- **An toàn mô phỏng:** giữ fixed timestep `real = Math.min(0.1, dt)`, mỗi substep `<= 1/30` giây → ở `x5` tối đa `15` substeps/frame, đảm bảo hành vi vật lý và va chạm giống hệt `x1`/`x2`.

#### 2.4. Tự động cộng chỉ số tướng đang trong trận (`autoUp`)
- Thêm công tắc **Tự nâng** (`aria-pressed`) trong thanh điều khiển tab **Đội** (lưu `s.autoUp`, mặc định `false`).
- Khi `s.autoUp === true`, cứ mỗi `0.5s` thời gian mô phỏng (không chạy khi `b.fallen > 0`):
  - Chỉ xét các anh hùng **đang nằm trong `s.team`** và có `lv < MAX_LEVEL`.
  - Tính hiệu quả `value = ((power(h, lv + 1) - power(h, lv)) / h.every) / heroCost(h, lv, 1)`.
  - *(Quyết định đề xuất)* Nếu `lv + 1 === nextStar(lv)` (chỉ còn 1 cấp là nhân đôi sát thương), nhân hệ số ưu tiên `×1.5`.
  - Nếu tướng hiệu quả nhất có giá `<= s.gold`, tự mua `+1` cấp (phát âm nhẹ hoặc toast chỉ khi lên mốc sao, tránh spam âm thanh).
  - **Không** tự tiêu vàng vào nâng cổng hay mời tướng mới.

#### 2.5. Cân bằng & Chiều sâu Chiến thuật
- **Phá vùng chững đợt 68–70:** điều chỉnh hệ số tăng HP quái sau đợt 55, tăng nhẹ hiệu suất `pagesNow(s)` và sức mạnh `TALENTS` để bot 6 giờ trong `tools/check.mjs`:
  - Vẫn giữ mốc đầu game mượt (`đợt 10` trong khoảng `2–9 phút`).
  - Không bị lặp 2 lần `tell()` liên tiếp tại cùng 1 đợt.
  - Vượt mốc **≥ đợt 110** sau 6 giờ.
- **Tầm đánh trực quan & Ưu tiên mục tiêu:**
  - Trong hộp thoại chi tiết tướng (`look()`), hiển thị thanh **% sân nhìn thấy bao phủ** (`(min(slot.x + h.range, SEEN_X) - GATE_X) / (SEEN_X - GATE_X)`) cho cả 5 vị trí, kèm cảnh báo màu khi `< 60%`.
  - Thêm bộ chọn **Ưu tiên mục tiêu** cho từng tướng: `Gần cổng` (`front`, mặc định), `Máu cao` (`strong`), `Trùm` (`boss`), `Bay` (`air`).
- **4 Cộng hưởng đội hình (Synergy)** hiển thị dạng chip gọn trong tab Đội:
  1. **Đội thép (`≥ 2` tướng đòn thường):** `+12%` sát thương vật lý.
  2. **Hội pháp sư (`≥ 2` tướng phép):** `+12%` sát thương phép & `+10%` tốc hồi chiêu.
  3. **Ngũ hành cân bằng (đủ `5` tướng, ít nhất 2 thường + 2 phép):** `+15%` vàng & `+10%` tốc đánh toàn đội.
  4. **Kiểm soát nhịp (có ≥ 2 trong `coc`, `gai`, `tic`):** kéo dài thời gian chậm/độc/trói thêm `+25%`.
- **Chỉ báo kháng trực quan:** khi đòn thường đánh quái `hard` hoặc phép đánh quái `ghost` (giảm sát thương), hiện chữ nhỏ `Kháng` màu xám nhạt cạnh sát thương trong `scene.js` (rate-limited để không rối màn hình).

---

### Phase 3 — Mở rộng Nội dung & Meta-progression

- **3 vùng đất & trùm mới (Đợt 51–80, nâng vòng lặp lên 8 vùng):**
  - Vùng 6: **Hồ Sương Bạc** — quái mới + Trùm **Bà Thủy Tinh** (kỹ năng tạo khiên phản băng/làm chậm tốc đánh nhẹ).
  - Vùng 7: **Chợ Đêm Kẹo Ngọt** — quái mới + Trùm **Vua Kẹo Cứng** (tách kẹo nhỏ khi máu dưới ngưỡng).
  - Vùng 8: **Đỉnh Sao Rơi** — quái mới + Trùm **Thần Đồng Hồ** (đẩy nhanh đồng đội ngắn hạn).
  - Viết mã vẽ gốc trong `tools/ve/foes.js` và xuất WebP gọn (≤ 30 KB/ảnh), thêm nền tái pha màu nghệ thuật từ `nen-rung`/`nen-dong` trong `scene.js` để không phình dung lượng tải.
- **Hoàn thiện 11/11 ảnh Phép màu:** tạo và xuất WebP cho 8 phép màu chưa có ảnh (`phep-sac`, `phep-gio`, `phep-tui`, `phep-gach`, `phep-phep`, `phep-doi`, `phep-bun`, `phep-set`), thay icon hoa sen mặc định trong tab `Cổng và phép`.
- **6 Cổ vật vĩnh viễn (Relics — bị động, luôn kích hoạt khi mở khóa, không giới hạn ô trang bị, giữ mãi sau `tell()`):**
  | ID | Tên cổ vật | Điều kiện mở khóa | Hiệu ứng vĩnh viễn |
  | --- | --- | --- | --- |
  | `vong50` | Chuông Lâu Đài | Đạt `s.top >= 51` | `+15%` sát thương toàn đội |
  | `vong80` | Vương Miện Sao | Đạt `s.top >= 81` | `+20%` trang sách nhận khi kể lại |
  | `sat5k` | Rìu Cổ | `s.kills >= 5000` | `+10%` sát thương chí mạng (3x → 3.3x) |
  | `ke5` | Dấu Mực Vàng | `s.told >= 5` | Bắt đầu mỗi lượt kể lại với thêm `5%` vàng thưởng |
  | `bo20` | Lọ Bọ Sáng | `s.bugs >= 20` | Bọ cánh vàng xuất hiện nhanh hơn `20%` |
  | `ruong10` | Chìa Khóa Cổ | `s.chestsOpened >= 10` | `+15%` vàng từ Rương Cổ Tích & offline |
- **Nhiệm vụ lặp vô hạn:** sau khi hoàn thành 23 nhiệm vụ cốt truyện, hệ thống tự sinh nhiệm vụ tuần hoàn (hạ X quái, vượt Y đợt, dùng Z chiêu, mở rương) để luôn có phần thưởng nhỏ giữ nhịp chơi.

---

### Phase 4 — Nghe-Nhìn & Game Feel

- **Nhạc nền (BGM) cổ tích tổng hợp:** viết bộ phát melody/arpeggio nhẹ bằng Web Audio API trong `js/sound.js` (0 KB tài nguyên âm thanh), chuyển thang âm theo vùng đất, tự tạm dừng khi ẩn tab.
- **Thanh trượt âm lượng độc lập:** 2 thanh trượt `Hiệu ứng (SFX)` và `Nhạc nền (BGM)` trong Cài đặt, bên cạnh nút tắt nhanh âm thanh.
- **Chuyển cảnh & hiệu ứng:** fade nhẹ + tiêu đề vùng đất khi chuyển sang vùng mới; squash-and-stretch khi quái bị đánh/tướng tung chiêu; hào quang dịu quanh lâu đài khi kích hoạt `chestBuff` hoặc Synergy.
- **Trải nghiệm điều khiển:** phím tắt `1–5` (chiêu), `S` (xoay tốc độ), `A` (tự dùng chiêu), `U` (tự nâng), `Q`/`W`/`E` (chuyển tab Đội / Cổng / Chuyện kể).

---

### Phase 5 — Cloudflare `/defense/`, Đăng nhập Chat & PWA

#### 5.1. Cấu trúc triển khai `cloud/`
- `cloud/wrangler.jsonc`:
  - `name`: `"defense"`
  - `main`: `"worker.js"`
  - `compatibility_date`: `"2026-08-01"`
  - `routes`:
    - `{ "pattern": "chat.lazybutts.com/defense", "zone_name": "lazybutts.com" }` → trả `301` redirect sang `/defense/`
    - `{ "pattern": "chat.lazybutts.com/defense/*", "zone_name": "lazybutts.com" }`
  - `assets`: `{ "directory": "../dist/site", "run_worker_first": ["/defense/api/*"] }` (strip prefix `/defense/` khi phục vụ asset từ `dist/site/` hoặc đặt cấu trúc `dist/site/defense/` tương ứng — quyết định cụ thể do builder chọn theo behavior thực tế của Workers Assets).
  - `d1_databases`: `[{ "binding": "DB", "database_name": "defense-db", "database_id": "<configured-on-deploy>" }]`
  - `services`: `[{ "binding": "CHAT", "service": "chat" }]`
  - Secrets (tùy chọn cho dev/fallback): `SESSION_SECRET`.

#### 5.2. Lược đồ D1 (`cloud/schema.sql`)
```sql
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_at INTEGER,
  save_json TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  best_wave INTEGER NOT NULL DEFAULT 1,
  top_wave INTEGER NOT NULL DEFAULT 1,
  told INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saves_leaderboard
  ON saves (top_wave DESC, told DESC, updated_at ASC);
```

#### 5.3. API Endpoints (`/defense/api/*`)
- **`GET /defense/api/me`**:
  - Kiểm tra cookie `lb_session` qua `env.CHAT.fetch('https://chat.lazybutts.com/api/me', { headers: { cookie } })`.
  - Lưu ý: `Chat` trả trực tiếp đối tượng user (`{ id, username, display_name, avatar_at, ... }`), không bọc trong `{ user }`; Worker `defense` chuẩn hóa và trả `200 { user: { id, username, display_name, avatar_at } }`.
  - Chưa đăng nhập / hết hạn: trả `200 { user: null }` (để client chuyển êm sang chế độ khách không báo lỗi console).
- **`GET /defense/api/save`**:
  - Yêu cầu đăng nhập (401 nếu thiếu/sai cookie).
  - Trả `200 { save, rev, updatedAt }` hoặc `200 { save: null, rev: 0, updatedAt: null }` nếu là người chơi mới.
- **`PUT /defense/api/save`**:
  - Kiểm tra `Origin` / `Sec-Fetch-Site` cùng host (`chat.lazybutts.com`), yêu cầu đăng nhập (401).
  - Giới hạn kích thước body ≤ **64 KB** (413 nếu vượt).
  - Validate & làm sạch save bằng đúng hàm `revive(migrate(body.save))` dùng chung từ `js/sim.js` (single source of truth).
  - **Mô hình tin cậy (Trust model):** vì `quyenanh198/Chat` là nhóm gia đình/bạn bè kín (invite-only), bảng xếp hạng chấp nhận save **client-authoritative** đã làm sạch qua `revive()`; không xây hệ thống anti-cheat phức tạp ở server.
  - Khóa lạc quan theo `baseRev`:
    - Nếu người chơi chưa có dòng trong `saves`: `INSERT` với `rev = 1` (trả `409` nếu vừa có request khác chèn trước).
    - Nếu đã có: `UPDATE ... SET ..., rev = rev + 1 WHERE user_id = ? AND rev = ?`. Nếu `changes === 0` → trả `409 { error: 'conflict', serverSave, serverRev, serverUpdatedAt }`.
- **`GET /defense/api/leaderboard`**:
  - Yêu cầu đăng nhập (401).
  - Trả top 20 người chơi trong nhóm Chat: `[{ user_id, display_name, username, avatar_at, top_wave, told, updated_at, isMe }]` (kèm `user_id` để client tải ảnh đại diện qua `/api/users/:id/avatar` của Chat; không lộ dữ liệu save thô).

#### 5.4. Chiến lược Đồng bộ Client (`js/storage.js`)
- **Tách `localStorage` theo tài khoản (tránh lẫn save khi đổi user):**
  - Khách / legacy `v: 1`: key `cong-co-tich-1`.
  - Tài khoản Chat đã đăng nhập: key riêng `cong-co-tich-1:u:<userId>`.
  - Khi đăng nhập lần đầu vào `<userId>`: nếu cả cloud save lẫn key `:u:<userId>` đều trống mà key khách `cong-co-tich-1` có tiến trình thật, hiện dialog hỏi có muốn **nhập tiến trình khách vào tài khoản này** không; khi đăng xuất/đổi user, tự chuyển sang đúng key của người đó, **tuyệt đối không** đẩy save của User A sang tài khoản User B.
- **Khởi động tức thì (local-first):** nạp ngay từ `localStorage` để mở màn chơi không chờ mạng; sau đó gọi ngầm `./api/me`.
- **Trạng thái khách:** nếu chưa đăng nhập Chat, hiển thị nhẹ 1 dòng trong Cài đặt & góc menu dẫn sang `/` (trang Chat) để đăng nhập, vẫn chơi & lưu `localStorage` bình thường.
- **Tự đồng bộ khi đã đăng nhập:** gửi `PUT ./api/save` mỗi `15s` (nếu state thay đổi), ngay sau `tell()` / mở rương / nhận cổ vật, và khi `visibilitychange` (hidden) / `pagehide` (ưu tiên `fetch(..., { keepalive: true })`).
- **Xử lý xung đột khi lần đầu kết nối (cùng `userId`) hoặc gặp `409`:**
  - Nếu một bên gần như mới tinh (`top <= 1 && told === 0 && kills < 5`): tự nhận bản còn lại.
  - Nếu cả hai bên đều có tiến trình thật khác nhau: mở dialog cho người chơi chọn rõ **"Giữ bản trên máy này"** hoặc **"Dùng bản trên đám mây"** (hiển thị đợt cao nhất, số lần kể lại, thời gian lưu của từng bản).
- **Đồng bộ đa tab:** dùng `BroadcastChannel('cong-co-tich-sync')` (fallback sự kiện `storage`) để khi người chơi mở 2 tab, tab cũ tạm ngưng tự ghi đè và báo tải lại phiên mới nhất.

#### 5.5. PWA (Cài đặt & Chơi offline)
- `manifest.webmanifest`: `name: "Cổng Cổ Tích"`, `short_name: "Cổng Cổ Tích"`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `theme_color: "#0c3b32"`, `background_color: "#07291f"`, icon SVG.
- `sw.js`: precache app shell (`./`, `./index.html`, `./style.css`, `./app.js` / module JS, `./icon.svg`, `./art/*.webp`); chiến lược **network-only** cho `./api/*` và **stale-while-revalidate** cho asset tĩnh. Có version cache rõ ràng để tự dọn cache cũ khi cập nhật.
- **Đồng bộ Service Worker gốc của `Chat` (đã duyệt ngoại lệ 1 dòng):** thêm `'/defense'` vào mảng prefix bỏ qua trong `quyenanh198/Chat/web/public/sw.js` (dòng 33: `['/farm', '/mahjong', '/blockpuzzle', '/gunny', '/garden', '/worms', '/serpent', '/defense']`) khi triển khai Phase 5 để Service Worker gốc của Chat không chặn điều hướng hay ghi đè cache `'/'` của Chat khi người dùng mở `/defense/`.

---

## 6. Tiêu chuẩn kiểm chứng theo từng giai đoạn

- **Phase 1:** `npm run lint`, `npm run typecheck`, `npm test` (bổ sung unit test cho toàn bộ logic đã vá: overkill retarget/splash, bí con + rào gai, max boon không kẹt offer, `MAX_LEVEL` & binary search `most`, UTF-8 save round-trip, `migrate` v1→v2, fallback offline rate), và `npm run build` tạo đủ cả `dist/site/` lẫn `dist/cong-co-tich.html`.
- **Phase 2:** Unit test cho offline đẩy đợt (dừng ở `s.top - 1`, không vượt trùm mới), Rương Cổ Tích (cộng dồn, trần 24 rương, buff cap 600s), `5x` (khóa khi `told === 0`, tự bật sau `tell()`, tự hạ về `x2` ở `s.top`, hủy tự hạ khi bấm tay), `autoUp` (chỉ nâng tướng trong `s.team`, ưu tiên gần mốc sao), 4 synergy, và target priority. Bot 6h xác nhận phá vùng chững đợt 68–70 (`top >= 110`).
- **Phase 3:** Kiểm tra tự động xác nhận đủ 8 vùng đất, toàn bộ 11/11 ảnh `phep-*.webp` và ảnh quái/trùm mới đều tồn tại trên đĩa và nạp được, cổ vật giữ qua `tell()`, nhiệm vụ lặp chạy không lỗi.
- **Phase 4:** Kiểm tra Web Audio an toàn khi AudioContext bị khóa, khi `mute` hoặc `sfxVol`/`bgmVol = 0`; kiểm tra giao diện không tràn/cắt trên màn 360px, 600px, desktop ngang.
- **Phase 5:** Bộ test HTTP cho Worker (mock D1 + mock `CHAT` binding): `301 /defense → /defense/`, `GET /defense/api/me` (đã login / chưa login), `GET/PUT /defense/api/save` (`401`, `409` conflict, `413` oversize, `Origin` check, sanitize qua `revive`), `GET /defense/api/leaderboard`; kiểm tra `manifest.webmanifest` và `sw.js` hợp lệ dưới subpath `/defense/`.

---

## 7. Những phần giao cho người thực thi (Left to the builder)

- Cấu trúc chi tiết từng helper UI trong `js/ui/` và cách bố trí `eslint.config.mjs`, `jsconfig.json`.
- Chi tiết thông số cân bằng chính xác sau đợt 55 (miễn đạt tiêu chí bot 6h: đợt 10 trong 2–9p, không lặp `tell()` cùng đợt, `top >= 110`).
- Thiết kế nét vẽ SVG/Canvas cụ thể trong `tools/ve/` cho quái/trùm vùng 6–8 và 8 icon phép màu còn thiếu (tuân thủ bảng màu `js/art.js`).
- Giai điệu hợp âm cụ thể cho BGM cổ tích từng vùng đất trong `js/sound.js`.
- Cấu hình chính xác `assets` routing của Wrangler cho prefix `/defense/` (sao cho `GET /defense/art/noi.webp` map đúng về tệp ảnh trong `dist/site/`).
- Các bước deploy thực tế (`wrangler d1 create`, `wrangler d1 migrations apply`, `wrangler deploy`) và ID database D1 thật do chủ repo điền khi triển khai.

---

## 8. Các quyết định đề xuất (Calls made)

Để bản thiết kế đầy đủ và sẵn sàng lập kế hoạch, các điểm nhỏ chưa được chốt trực tiếp trong trao đổi đã được đề xuất như sau (bạn có thể điều chỉnh nếu muốn):

1. **Rương Cổ Tích:** `+1` rương/giờ vắng mặt (tối đa `awayHours(s)` mỗi lần quay lại, trữ tối đa `24` rương); mở 1 rương nhận `35 × foeGold(s.best) × goldMul(s)` vàng + `60s` buff `+50% sát thương & +50% tốc đánh` (tối đa `600s`).
2. **Logic chọn tướng của `Tự nâng`:** ưu tiên `deltaDps / cost` cao nhất trong `s.team`, nhân ưu tiên `×1.5` khi chỉ còn 1 cấp chạm mốc sao `nextStar`; không tự mua tướng mới hay nâng cổng.
3. **Thưởng trùm khi đã nâng tối đa 65 bậc phép màu:** đổi thành thưởng vàng lớn (`25 × foeGold(was) × goldMul(s)`) thay vì kẹt `s.offer`.
4. **Xác thực Chat trên Cloudflare:** dùng **Service Binding `CHAT`** gọi nội bộ `/api/me` của Worker `chat` (tự động kế thừa cơ chế thu hồi phiên khi đổi mật khẩu và avatar/display name) thay vì chỉ tự verify JWT cục bộ.
5. **Chế độ khách & Bảng xếp hạng:** cho phép chơi không cần đăng nhập Chat (`localStorage`), tự đồng bộ khi có cookie `lb_session`; bổ sung endpoint `GET /defense/api/leaderboard` (top 20 trong nhóm Chat, kèm `user_id` để tải avatar từ Chat) trên cùng bảng D1 `saves`.
6. **Xử lý `max_level`:** đồng bộ trần `MAX_LEVEL = 5000` cho mọi thao tác mua/revive và dùng binary search cho `most()`.
7. **Đồng hồ của `chestBuff`:** đếm ngược theo **thời gian thực (`realDt`)** để mỗi rương luôn cho đủ 60 giây thực khi online kể cả lúc bật `x5`.
8. **Tách `localStorage` theo tài khoản:** dùng key riêng `cong-co-tich-1:u:<userId>` khi đăng nhập và giữ `cong-co-tich-1` cho khách; chỉ đề xuất nhập save khách khi tài khoản chưa có tiến trình.
9. **6 Cổ vật vĩnh viễn:** thiết kế theo dạng **bị động luôn bật** (không giới hạn ô trang bị) kèm bộ đếm `chestsOpened` trong schema `v: 2`.
10. **Mô hình tin cậy Bảng xếp hạng:** do `quyenanh198/Chat` là nhóm gia đình/bạn bè kín (invite-only), server làm sạch save qua `revive(migrate())` (client-authoritative) và không dựng anti-cheat phức tạp.
