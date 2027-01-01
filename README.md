# MIND ARENA — Cổng Game Đấu Trí

Cổng web tổng hợp **9 trò chơi đấu trí & dân gian** chạy trực tiếp trên trình duyệt bằng **HTML5**, **Tailwind CSS (CDN)**, **Three.js 3D WebGL** và **Vanilla JavaScript** — không cần build tool phức tạp, giao diện **Premium Dark Glassmorphism** tối ưu cho cả PC và điện thoại.

🌐 **Chơi trực tuyến (GitHub Pages):** [https://dientestai.github.io/mind-arena/](https://dientestai.github.io/mind-arena/)

## Danh sách trò chơi

| Trò chơi | Thể loại | Điểm nổi bật | Đường dẫn |
| :--- | :--- | :--- | :--- |
| **Cờ Caro AI** | Chiến thuật | Bàn cờ 15×15 kính mờ, AI 3 mức (Dễ / Trung bình / Khó biết chặn nước 3, 4 & thế đôi), chế độ 2 người chơi, Undo, đếm giờ 30s/lượt, tia sáng nối 5 quân & confetti | `games/caro/` |
| **2048 Neon** | Logic | Trượt mượt bằng ID từng ô, phím mũi tên/WASD/vuốt cảm ứng/D-pad, Undo 5 bước, tự lưu ván đang chơi, chế độ Vô tận sau mốc 2048 | `games/2048/` |
| **Lật Thẻ 3D** | Trí nhớ | Hiệu ứng lật thẻ 3D (`perspective` & `rotateY`), 12 biểu tượng SVG phát sáng, 3 mức (`4×3`, `4×4`, `6×4`), đếm lượt/giờ, rung lật sai, combo & kỷ lục thời gian nhanh nhất | `games/memory/` |
| **Sudoku Zen** | Logic | Thuật toán sinh đề bitmask + MRV **duy nhất 1 nghiệm** (Dễ / Trung bình / Khó), highlight hàng/cột/khối/số trùng, ghi chú (Notes), gợi ý (3 lần), giới hạn 5 lỗi & bàn phím số trực tiếp | `games/sudoku/` |
| **Nối Từ Tiếng Việt** | Chiến thuật | Đấu AI với từ điển **2.840+ từ ghép 2 tiếng** liên kết cao (`dictionary.js` tách riêng ES Module), dòng chảy từ kính mờ, đếm ngược 15s, Combo tốc độ + particle, Gợi ý/Đổi từ/Đầu hàng | `games/noitu/` |
| **Ô Ăn Quan** | Dân gian | Bàn 12 ô gỗ sơn mài, rải quân từng bước, ăn liên tiếp, rải lại khi hết dân, AI 3 mức (Dễ / Vừa / Khó 2-ply) & 2 người chơi | `games/oanquan/` |
| **Cờ Tỷ Phú** | Board Game | Đại Gia Phố Việt 24 ô danh lam VN, 2–4 người (Người & AI), tung đôi đi tiếp, Tù, Cơ Hội/Khí Vận, xây nhà/khách sạn, Quỹ Bãi Đỗ | `games/typhu/` |
| **Cờ Vua AI** | Chiến thuật | Bàn 8×8 chuẩn quốc tế: nhập thành, bắt tốt qua đường, phong cấp, cảnh báo chiếu tướng, Undo, Xoay bàn & AI Alpha-Beta 3 mức | `games/chess/` |
| **Dò Mìn Cyber** | Logic | An toàn 3×3 nước đầu, mở lan flood-fill, chording mở nhanh, nút cắm cờ mobile & lưu kỷ lục thời gian nhanh nhất | `games/minesweeper/` |

## Chế độ Chơi Online & Bảng Xếp Hạng Toàn Server

MIND ARENA tích hợp sẵn **Firebase Realtime Database** (gói miễn phí Spark, chạy trực tiếp trên GitHub Pages):

- **Tài khoản / Biệt danh cố định** + màu Avatar (Anonymous Auth mặc định, tùy chọn liên kết **Google Sign-In**).
- **Sảnh Online & Bảng Xếp Hạng Top 20**: [`online.html`](online.html) (mã phòng 6 ký tự, link mời `?room=XXXXXX`, danh sách phòng công khai).
- **Hỗ trợ Online cả 5 game**:
  - **Cờ Caro 15×15**: Đấu 1v1 thời gian thực, đồng bộ timer 30s.
  - **Nối Từ Tiếng Việt**: Phòng 2–6 người xoay vòng, loại dần khi hết giờ/hết từ.
  - **Lật Thẻ 3D**: Đua cùng 1 bộ bài (`seed` chung).
  - **Sudoku Zen**: Đua cùng 1 đề duy nhất 1 nghiệm.
  - **2048 Neon**: Đua điểm trực tiếp theo thời gian thực.

👉 Xem hướng dẫn 5 phút dán `firebaseConfig` tại **[FIREBASE_SETUP.md](FIREBASE_SETUP.md)**.

## Kiến trúc dự án

```text
mind-arena/
├── index.html                  # Trang chủ cổng game, lọc thể loại & thống kê
├── online.html                 # Sảnh Phòng Online & Bảng Xếp Hạng Top 20
├── database.rules.json         # Security Rules cho Firebase Realtime Database
├── FIREBASE_SETUP.md           # Hướng dẫn cấu hình Firebase 5 bước
├── shared/
│   ├── theme.css               # Design System Dark Mode, ambient gradient & glassmorphism
│   ├── online-ui.css           # Giao diện hồ sơ, sảnh phòng, thanh đối thủ & bảng xếp hạng
│   ├── firebase-config.js      # Nơi dán cấu hình Firebase Web App
│   ├── online.js               # Module Online, tài khoản, phòng & BXH toàn server
│   ├── audio.js                # Bộ tổng hợp âm thanh Web Audio API (không dùng MP3 ngoài)
│   ├── storage.js              # Lưu điểm cao, kỷ lục, số ván thắng & cài đặt bằng localStorage
│   └── header.js               # Thanh điều hướng tự động cho các trang con
└── games/
    ├── caro/                   # Cờ Caro AI 15x15 (Online 1v1 + AI + 2P)
    ├── 2048/                   # 2048 Neon (Online Score Battle + Solo)
    ├── memory/                 # Lật Thẻ 3D (Online Seeded Race + Solo)
    ├── sudoku/                 # Sudoku Zen 9x9 (Online Shared Puzzle + Solo)
    └── noitu/                  # Nối Từ Tiếng Việt (Online Party 2-6p + AI)
```

## Chạy cục bộ (Local)

- Hầu hết trò chơi (`index.html`, `caro`, `2048`, `memory`, `sudoku`) mở trực tiếp được qua `file://`.
- Riêng **Nối Từ Tiếng Việt** dùng chuẩn ES Module (`export const DICTIONARY = [...]` trong `games/noitu/dictionary.js`) nên cần mở qua HTTP server cục bộ (ví dụ **VS Code Live Server**, `npx serve`, hoặc `python -m http.server`).

### Nâng cấp từ điển Nối Từ lên 30.000+ từ

Mở [games/noitu/dictionary.js](games/noitu/dictionary.js) và thay mảng trong cấu trúc:

```js
export const DICTIONARY = [
  'học sinh',
  'sinh viên',
  // ...thêm danh sách từ ghép 2 tiếng
];
```

`noitu.js` tự động chuẩn hóa Unicode `NFC`, bỏ khoảng trắng thừa, khử trùng lặp và lập chỉ mục `Map<tiếng đầu, string[]>` độ phức tạp `O(1)`.
