# Cổng Cổ Tích

Game thủ thành nhàn rỗi trên trình duyệt. Tám người bạn cổ tích đứng trên tường thành, tự đánh quái đi tới cổng. Người chơi nâng cấp, bấm chiêu, chọn phép màu và kể lại câu chuyện để mạnh hơn.

Luật chơi và âm thanh viết bằng JavaScript thuần, không thư viện. Hình nền, toà thành và bốn anh hùng đầu cắt từ tranh mẫu của chủ repo; các nhân vật còn lại vẽ bằng mã rồi xuất ra ảnh.

## Chạy

Cần Node 20 trở lên.

    npm start        # http://localhost:4173
    npm test         # 13 kiểm tra luật, rồi một bot chơi 6 giờ để đo nhịp độ
    npm run build    # gói cả game vào một tệp: dist/cong-co-tich.html

`npm test quick` bỏ qua phần bot. Trang tĩnh: chỉ cần phục vụ `index.html`, `style.css`, `icon.svg`, `js/` và `art/`.

## Cách chơi

- Anh hùng tự đánh. Chạm vào quái để ném táo, chạm bọ cánh vàng để lấy quà.
- Mỗi anh hùng có một chiêu. Để "Tự dùng" hoặc tự bấm (phím 1 đến 5).
- Đòn thường yếu với ốc, đá, áo giáp. Phép yếu với ma, nến và Chúa Mơ.
- Đợt thứ 10, 20, 30... có trùm. Hạ trùm thì chọn một trong ba phép màu.
- Từ đợt 30 có thể kể lại câu chuyện để đổi lấy trang sách, mạnh lên vĩnh viễn.
- Vắng mặt vẫn nhặt vàng, tối đa 8 giờ (nâng thêm được).

Tiến trình lưu trong trình duyệt. Muốn sang máy khác thì chép mã trong Cài đặt.

## Mã nguồn

| Tệp | Việc |
| --- | --- |
| `js/data.js` | Số liệu: anh hùng, quái, vùng đất, phép màu, nhiệm vụ |
| `js/sim.js` | Luật chơi, không đụng tới màn hình |
| `art/` | Ảnh cảnh nền, nhân vật, phép màu. Thay ảnh cùng tên là đổi hình trong game |
| `js/art.js` | Nét vẽ cho đạn và hiệu ứng |
| `tools/ve/` | Mã vẽ gốc của các nhân vật chưa có tranh |
| `js/scene.js` | Dựng cảnh, nhân vật, hiệu ứng |
| `js/sound.js` | Âm thanh |
| `js/main.js` | Lưu, giao diện, vòng lặp |
| `tools/` | Máy chủ thử, kiểm tra, đóng gói |
