# 🌾 Avatar City Economy 2D

Game 2D mô hình giống **Avatar cổ điển** kết hợp chuỗi giá trị kinh tế khép kín: **trồng cây & chăn nuôi → chế biến quán ăn → đầu tư chứng khoán / coin / vàng → khu giải trí → token hóa tài sản (tổng cung cố định 1 tỷ AVT, tăng độ khó chống lạm phát)**, hỗ trợ **server tối đa 100 người chơi đồng thời** và **chơi offline tự lưu dữ liệu**.

## ✨ Tính năng nổi bật

- **Thế giới 2D kiểu Avatar sống động (`Canvas`)**
  - Di chuyển bằng `WASD` / `Phím mũi tên` / `Click chuột` / `D-pad cảm ứng` trên mobile.
  - Tùy chỉnh ngoại hình chibi: tên, màu da, màu tóc, màu áo, phụ kiện (Nón lá, Mũ lưỡi trai, Mũ đầu bếp, Vương miện).
  - 5 khu vực liên thông quanh Quảng trường trung tâm: **Nông trại**, **Quán ăn Phố Cổ**, **Sàn Tài Chính**, **Tháp Token Hóa 1 Tỷ AVT**, **Khu Giải Trí & Hồ Câu**.
  - Thời tiết động: ☀️ Nắng · 🌧️ Mưa (tự động tưới cây) · 🌇 Hoàng hôn.
- **Nông trại & Chăn nuôi**
  - 16 ô đất (8 ô mở sẵn, 8 ô mở rộng dần có đốt phí chống lạm phát).
  - 6 loại cây trồng (`Lúa mì`, `Cà chua`, `Dâu tây`, `Cà phê`, `Nho Hoàng Kim`, `Nấm Linh Chi`) + vật nuôi (`Gà ta`, `Bò sữa`).
  - Thu hoạch nhận nguyên liệu, XP lên cấp và khai thác **AVT** chịu ảnh hưởng trực tiếp bởi đường cong độ khó.
- **Quán Ăn Phố Cổ**
  - 7 công thức chế biến từ nông sản & cá câu được để tăng biên lợi nhuận và danh tiếng quán.
  - Nâng cấp cấp quán, mở thêm bàn/slot nấu và thuê **Đầu bếp tự động** (tạo thu nhập cả khi Offline).
- **Sàn Tài Chính (Chứng khoán · Coin · Vàng 9999)**
  - 12 tài sản: 6 cổ phiếu (`AVF`, `BIST`, `BANK`, `TECH`, `ENER`, `LUX`), 5 crypto (`BTC`, `ETH`, `SOL`, `DOGE`, `AVT`), và `XAU` (Vàng 9999).
  - Mô phỏng giá thực tế: **Geometric Brownian Motion + Mean Reversion + Jump Diffusion + Tin tức vĩ mô + Chu kỳ Bull/Bear/Sideway/Safe-Haven**.
  - Biểu đồ nến **OHLCV** tương tác trên Canvas kèm `MA7`, `MA20`, cột Volume và tooltip soi từng nến.
  - Chỉ số **Fear & Greed (0–100)**, **Lãi suất NH TW**, **Lạm phát CPI**, phí giao dịch động có đốt coin.
- **Token Hóa Tài Sản & Chống Lạm Phát (Tổng cung 1,000,000,000 AVT)**
  - Trần cung cố định **1 tỷ AVT** với 5 quỹ phân bổ (50/20/15/10/5%).
  - **Epoch Halving** & đường cong tăng độ khó theo lượng đã phát hành.
  - **Cơ chế chống lạm phát**: đốt phí giao dịch động, đốt khi mở đất/nâng cấp/mini-game, Staking Vault giảm cung lưu thông, tự điều chỉnh giá giống theo CPI.
  - **Token hóa RWA trong game**: `dFARM`, `eBIST`, `pPLAZ`, `gAVT` hưởng cổ tức tự động theo chu kỳ.
- **Khu Giải Trí**
  - 🎡 **Vòng Quay May Mắn** (có ô đốt chống lạm phát).
  - 🎣 **Câu Cá Bên Hồ** (thanh căn độ chính xác, câu cá hiếm/tôm hùm/cá rồng vàng).
  - 🪙 **Đoán Xu Cao/Thấp** (minh bạch xác suất & cơ chế đốt phí).
- **Server 100 người chơi & Chơi Offline**
  - Server Node.js HTTP + WebSocket (`/ws`) giới hạn `MAX_PLAYERS = 100`, đồng bộ vị trí, chat, cảm xúc, thị trường, ledger token và BXH top 100.
  - Chế độ Offline hoàn chỉnh: tự động lưu vào `localStorage` mỗi 5 giây, có **Xuất / Nhập file JSON sao lưu**, và tính **thu nhập ngoại tuyến** khi quay lại!

## 🚀 Hướng dẫn chạy

### Cách 1: Chạy kèm Server 100 người chơi (Khuyên dùng)
Yêu cầu: Node.js >= 18.

```bash
npm install
npm start
```
Mở trình duyệt tại: `http://localhost:3000`

### Cách 2: Chơi Offline hoàn toàn (không cần Server)
Mở trực tiếp file `public/index.html` bằng trình duyệt Chrome / Edge / Firefox. Trò chơi tự động dùng chung bộ mô phỏng cục bộ (`marketEngine.js` & `tokenomics.js`) và lưu dữ liệu trên máy.

### Chạy kiểm thử mô-đun kinh tế
```bash
npm test
```

## 📁 Cấu trúc thư mục

```text
baitaplon/
├── package.json
├── README.md
├── DOCS/
│   ├── ARCHITECTURE.md      # Kiến trúc kỹ thuật, giao thức WebSocket, schema save
│   ├── TOKENOMICS.md        # Công thức toán 1 tỷ AVT, halving, chống lạm phát & RWA
│   └── ROADMAP.md           # Ghi chú nâng cấp chi tiết theo từng giai đoạn
├── server/
│   ├── index.js             # HTTP + WebSocket server (tối đa 100 người chơi)
│   ├── persistence.js       # Lưu world-state.json nguyên tử (atomic write)
│   └── self-test.js         # Kiểm thử tự động Tokenomics & Market Engine
└── public/
    ├── index.html
    ├── css/styles.css
    └── js/
        ├── shared/          # Code dùng chung cho cả Server Node.js & Browser (online/offline)
        │   ├── constants.js
        │   ├── tokenomics.js
        │   └── marketEngine.js
        ├── audio.js         # Âm thanh procedural Web Audio API (offline 100%)
        ├── storage.js       # Lưu localStorage + migration + offline progress + JSON backup
        ├── network.js       # Client WebSocket tự reconnect / fallback offline
        ├── worldRenderer.js # Render thế giới 2D Canvas Avatar City
        ├── chartRenderer.js # Render biểu đồ nến OHLCV + MA7/MA20 + Volume
        ├── miniGames.js     # Vòng quay may mắn & câu cá
        └── main.js          # Game loop, UI controller & nghiệp vụ
```

## 📚 Tài liệu nâng cấp chi tiết
- [Kiến trúc & Giao thức](DOCS/ARCHITECTURE.md)
- [Toán học Tokenomics & Chống lạm phát](DOCS/TOKENOMICS.md)
- [Lộ trình nâng cấp (Roadmap)](DOCS/ROADMAP.md)

## 📄 Giấy phép
MIT License — Dự án bài tập lớn / mã nguồn mở phục vụ học tập và phát triển tiếp.
