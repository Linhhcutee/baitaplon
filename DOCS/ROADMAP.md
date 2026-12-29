# Lộ trình Nâng cấp (Roadmap & Ghi chú phát triển)

Đây là danh sách hạng mục ưu tiên để nâng cấp **Avatar City Economy 2D** từ bản v1.0 (chạy tốt cho đồ án / chơi thử) lên sản phẩm quy mô lớn.

## Giai đoạn 1 — Hoàn thiện gameplay & đồ họa (v1.1)
- [ ] Thay sprite emoji bằng bộ **Pixel-Art / Sprite Sheet PNG** riêng cho cây trồng, nhân vật 4 hướng, nhà cửa, vật nuôi.
- [ ] Thêm **NPC khách hàng bước thật vào quán ăn** (pathfinding A* đơn giản, ngồi bàn, hiện bong bóng món ăn cần phục vụ).
- [ ] Thêm **nhiệm vụ ngày (Daily Quests)** và **thành tựu (Achievements)** để giữ chân người chơi mới.
- [ ] Thêm **lệnh chờ Limit Order / Stop Loss / Take Profit** ở Sàn Tài Chính.
- [ ] Chuyển khung thời gian biểu đồ nến (`10s`, `1m`, `5m`, `15m`) và chỉ báo `RSI`, `MACD`, `Bollinger Bands`.
- [ ] Đóng gói **PWA (`manifest.json` + `service-worker.js`)** để cài chơi offline trên điện thoại như app thật.

## Giai đoạn 2 — Chống gian lận & Backend chuẩn sản xuất (v2.0)
Hiện tại để hỗ trợ chơi Offline mượt mà, client tự cập nhật ví Xu/AVT rồi gửi `economy_event` lên server. Khi phát hành thật cho cộng đồng:
- [ ] **Server-Authoritative Economy**: Chuyển toàn bộ logic kiểm tra trồng cây, thu hoạch, giao dịch, đúc RWA, quay số về phía server xử lý (client chỉ gửi ý định hành động).
- [ ] **Database thật (SQLite / PostgreSQL)** thay cho `world-state.json`:
  - Bảng `users`, `player_states`, `inventory`, `portfolios`, `rwa_tokens`, `ledger_transactions`, `market_candles`.
- [ ] **Đăng nhập / Xác thực (JWT hoặc OAuth2 / Google Login)** để người chơi đăng nhập đồng bộ giữa máy tính và điện thoại.
- [ ] **Rate limiting & validation chặt** trên WebSocket + kiểm tra chống gửi gói tin gian lận.

## Giai đoạn 3 — Cộng đồng & Sàn RWA P2P (v2.5)
- [ ] **Chợ giao dịch P2P cho tài sản Token hóa (Order Book)** — người chơi tự đặt giá bán `dFARM`, `eBIST`, `pPLAZ`, `gAVT` cho nhau, thu phí sàn 2% (đốt 50%).
- [ ] **Kết bạn, tặng quà, thăm nông trại & quán ăn của nhau** (chế độ phòng riêng như Avatar gốc).
- [ ] **Bang hội / Hợp tác xã nông nghiệp** cùng góp vốn xây công trình tăng năng suất toàn nhóm.
- [ ] **Sự kiện theo mùa**: Tết Nguyên Đán (cây mai/đào, bánh chưng), Trung Thu (đèn lồng), Black Friday sàn chứng khoán.

## Giai đoạn 4 — Mở rộng quy mô & Tích hợp ngoài (v3.0)
- [ ] **Tách kênh / Shard > 100 người chơi** (Kênh 1..10, mỗi kênh 100 người) đồng bộ chat toàn cầu & giá thị trường bằng **Redis Pub/Sub**.
- [ ] **Docker & CI/CD** (`Dockerfile`, `docker-compose.yml`, GitHub Actions chạy `npm test` tự động mỗi lần push).
- [ ] *(Tùy chọn nghiên cứu)* Cầu nối **Web3 Testnet (ERC-20 / ERC-1155)** cho `AVT` (Hard Cap `1e9`) và tài sản `RWA` — lưu ý kiểm soát pháp lý và không bắt buộc người chơi offline phải có ví crypto.

## Ghi chú nhanh khi tiếp tục code
- File cấu hình giá/cân bằng: `public/js/shared/constants.js`
- File test công thức kinh tế: `server/self-test.js` (`npm test`)
- Nơi đổi giới hạn người chơi server: `MAX_PLAYERS` trong `public/js/shared/constants.js`
- Nơi tùy chỉnh màu sắc / UI theme: biến CSS `:root` đầu file `public/css/styles.css`
