# MIND ARENA — Cổng Game Đấu Trí

Cổng web tổng hợp 5 trò chơi đấu trí chạy trực tiếp trên trình duyệt bằng **HTML5**, **Tailwind CSS (CDN)** và **Vanilla JavaScript** — không cần build tool phức tạp, giao diện **Premium Dark Glassmorphism** tối ưu cho cả PC và điện thoại.

🌐 **Chơi trực tuyến (GitHub Pages):** [https://dientestai.github.io/mind-arena/](https://dientestai.github.io/mind-arena/)

## Danh sách trò chơi

| Trò chơi | Thể loại | Điểm nổi bật | Đường dẫn |
| :--- | :--- | :--- | :--- |
| **Cờ Caro AI** | Chiến thuật | Bàn cờ 15×15 kính mờ, AI 3 mức (Dễ / Trung bình / Khó biết chặn nước 3, 4 & thế đôi), chế độ 2 người chơi, Undo, đếm giờ 30s/lượt, tia sáng nối 5 quân & confetti | `games/caro/` |
| **2048 Neon** | Logic | Trượt mượt bằng ID từng ô, phím mũi tên/WASD/vuốt cảm ứng/D-pad, Undo 5 bước, tự lưu ván đang chơi, chế độ Vô tận sau mốc 2048 | `games/2048/` |
| **Lật Thẻ 3D** | Trí nhớ | Hiệu ứng lật thẻ 3D (`perspective` & `rotateY`), 12 biểu tượng SVG phát sáng, 3 mức (`4×3`, `4×4`, `6×4`), đếm lượt/giờ, rung lật sai, combo & kỷ lục thời gian nhanh nhất | `games/memory/` |
| **Sudoku Zen** | Logic | Thuật toán sinh đề bitmask + MRV **duy nhất 1 nghiệm** (Dễ / Trung bình / Khó), highlight hàng/cột/khối/số trùng, ghi chú (Notes), gợi ý (3 lần), giới hạn 3 lỗi & bàn phím số trực tiếp | `games/sudoku/` |
| **Nối Từ Tiếng Việt** | Chiến thuật | Đấu AI với từ điển 756 từ ghép 2 tiếng liên kết cao (`dictionary.js` tách riêng ES Module), dòng chảy từ kính mờ, đếm ngược 15s, Combo tốc độ + particle, Gợi ý/Đổi từ/Đầu hàng | `games/noitu/` |

## Kiến trúc dự án

```text
mind-arena/
├── index.html                  # Trang chủ cổng game, lọc thể loại & thống kê
├── shared/
│   ├── theme.css               # Design System Dark Mode, ambient gradient & glassmorphism
│   ├── audio.js                # Bộ tổng hợp âm thanh Web Audio API (không dùng MP3 ngoài)
│   ├── storage.js              # Lưu điểm cao, kỷ lục, số ván thắng & cài đặt bằng localStorage
│   └── header.js               # Thanh điều hướng tự động cho các trang con
└── games/
    ├── caro/                   # Cờ Caro AI 15x15 (index.html, caro.css, ai.js, game.js)
    ├── 2048/                   # 2048 Neon (index.html, neon2048.css, game.js)
    ├── memory/                 # Lật Thẻ 3D (index.html, memory.css, game.js)
    ├── sudoku/                 # Sudoku Zen 9x9 (index.html, sudoku.css, generator.js, game.js)
    └── noitu/                  # Nối Từ Tiếng Việt (index.html, noitu.js, dictionary.js)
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
