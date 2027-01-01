# Hướng dẫn bật Chơi Online & Bảng Xếp Hạng (Firebase)

MIND ARENA sử dụng **Firebase Realtime Database** (gói **Spark miễn phí**, chạy thẳng trên GitHub Pages, không cần dựng backend). Khi làm xong 5 bước bên dưới (khoảng **5 phút**), cả 5 game và bảng xếp hạng toàn server sẽ hoạt động ngay.

## Bước 1: Tạo Project Firebase
1. Truy cập [Firebase Console](https://console.firebase.google.com/) và nhấn **Create a project** (đặt tên ví dụ `mind-arena-online`).
2. Tắt Google Analytics nếu không cần, rồi nhấn **Create project**.

## Bước 2: Bật xác thực người dùng (Authentication)
1. Vào **Build → Authentication → Get started**.
2. Ở tab **Sign-in method**:
   - Bật **Anonymous** (**bắt buộc** — giúp người chơi đặt biệt danh cố định và vào phòng ngay không cần mật khẩu).
   - *(Tùy chọn khuyên dùng)* Bật thêm **Google** nếu muốn người chơi giữ cùng tài khoản & kỷ lục trên nhiều thiết bị.
3. Nếu bật Google Sign-In, vào **Authentication → Settings → Authorized domains** → **Add domain** và thêm:
   - `dientestai.github.io` (hoặc tên miền GitHub Pages của bạn)
   - `localhost` (đã có sẵn để test cục bộ)

## Bước 3: Tạo Realtime Database (chọn khu vực Singapore)
1. Vào **Build → Realtime Database → Create Database**.
2. Chọn vùng **Singapore (`asia-southeast1`)** để độ trễ ở Việt Nam thấp nhất.
3. Chọn **Start in locked mode** rồi nhấn **Enable**.
4. Mở tab **Rules**, dán toàn bộ nội dung file [`database.rules.json`](database.rules.json) vào và nhấn **Publish**.

## Bước 4: Dán `firebaseConfig` vào dự án
1. Vào **Project Settings (biểu tượng bánh răng) → General → Your apps → Web (`</>`)**.
2. Đặt nickname app (ví dụ `mind-arena-web`), bỏ tick Firebase Hosting, nhấn **Register app**.
3. Copy object `firebaseConfig` và dán các giá trị vào file [`shared/firebase-config.js`](shared/firebase-config.js):

```js
var config = {
  apiKey: 'AIzaSy...',
  authDomain: 'mind-arena-online.firebaseapp.com',
  databaseURL: 'https://mind-arena-online-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'mind-arena-online',
  storageBucket: 'mind-arena-online.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abcdef123456'
};
```

## Bước 5: Đẩy lên GitHub để cập nhật GitHub Pages
Commit và push file `shared/firebase-config.js` lên nhánh `main` của repository. Sau ~30–60 giây, GitHub Pages sẽ tự cập nhật và tất cả người chơi đều có thể:
- Đặt biệt danh cố định & chọn màu avatar (hoặc liên kết Google)
- Tạo phòng bằng mã 6 ký tự / copy link mời bạn (`?room=XXXXXX`) / vào phòng công khai
- Chơi Online cùng nhau trên cả 5 game: **Cờ Caro 15×15**, **Nối Từ Tiếng Việt**, **Lật Thẻ 3D**, **Sudoku Zen**, **2048 Neon**
- Cạnh tranh trên **Bảng Xếp Hạng Toàn Server** tại trang [`online.html`](online.html)

## Lưu ý về giới hạn gói miễn phí Spark
- **100 kết nối đồng thời**, **1 GB lưu trữ**, **10 GB băng thông/tháng** — dư sức cho nhóm bạn và cộng đồng nhỏ chơi mượt mà.
- Khi chưa dán `firebaseConfig`, toàn bộ 5 game vẫn chạy chế độ **Chơi đơn / Đấu AI / 2 người chung máy** bình thường và hiển thị hướng dẫn cấu hình ở phần Online.
