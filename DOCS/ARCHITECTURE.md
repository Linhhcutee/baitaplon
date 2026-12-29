# Kiến trúc Kỹ thuật — Avatar City Economy 2D

Tài liệu này ghi chú chi tiết kiến trúc để dễ dàng bảo trì và nâng cấp về sau.

## 1. Nguyên tắc thiết kế cốt lõi: Dual-Mode Shared Core
Ba file trong `public/js/shared/` được viết theo chuẩn UMD gọn nhẹ (hoạt động cả trong Node.js `require()` lẫn `<script>` trực tiếp từ `file://` không cần bundler):
- `constants.js`: Toàn bộ cấu hình cân bằng (zones, crops, animals, fish, recipes, market assets, tokenomics caps, RWA templates).
- `tokenomics.js`: Bộ máy 1 tỷ token, epoch halving, đường cong độ khó, CPI, lãi suất, burn pool.
- `marketEngine.js`: Bộ sinh giá và nến OHLCV theo mô hình GBM + hồi quy trung bình + cú sốc tin tức.

> **Lợi ích khi nâng cấp**: Khi chỉnh công thức giá hoặc lạm phát, chỉ cần sửa 1 nơi duy nhất trong `shared/`, cả server 100 người chơi và chế độ offline đều đồng nhất.

## 2. Giao thức WebSocket (`/ws`)

| Hướng | `type` | Dữ liệu chính | Mô tả |
|---|---|---|---|
| S → C | `welcome` | `clientId, online, maxPlayers, market, tokenomics, players, chatHistory, leaderboard` | Snapshot khởi tạo khi vừa kết nối |
| S → C | `server_full` | `message` | Thông báo khi đạt trần 100 kết nối |
| C → S | `join` | `playerId, name, x, y, dir, zone, level, avatar` | Đăng ký người chơi vào bản đồ |
| C → S | `move` | `x, y, dir, zone` | Cập nhật tọa độ (throttle 110ms) |
| C → S | `update_avatar` | `name, avatar, level` | Đổi trang phục/tên nhân vật |
| C → S | `emote` | `emote` | Hiện biểu cảm nổi trên đầu |
| C → S | `chat` | `text` | Gửi chat thị trấn (rate-limit 800ms) |
| C → S | `sync_profile` | `name, level, netWorth, avtBalance, rwaCount, reputation` | Đồng bộ BXH top 100 mỗi 30s |
| C → S | `economy_event` | `event` (`mint_activity`, `burn_coin`, `burn_avt`, `trade`, `rwa_mint`, `stake_delta`, `coin_emission`) | Đồng bộ tác động kinh tế lên sổ cái chung |
| S → C | `market_tick` | `newCandle, market, tokenomics, online` | Broadcast mỗi 2.5s (đóng nến mỗi 10s) |
| S → C | `leaderboard` | `list` | Top 25 giàu nhất (mỗi 15s) |

## 3. REST API có sẵn
- `GET /api/health` — Kiểm tra trạng thái server, số người online, Epoch & độ khó.
- `GET /api/world` — Snapshot rút gọn toàn bộ thế giới & BXH top 20.
- `GET /api/market` — Toàn bộ dữ liệu nến OHLCV 12 tài sản và tin tức.
- `GET /api/tokenomics` — Thống kê cung tổng 1 tỷ, burn pool, CPI, lạm phát.
- `GET /api/leaderboard` — Danh sách xếp hạng tối đa 100 người chơi.

## 4. Schema lưu dữ liệu Offline (`localStorage`)
Key: `avatar_city_economy_save_v1` (`SAVE_VERSION = 1`).
- Tự động lưu mỗi **5 giây**, sau mỗi thao tác quan trọng, và khi `beforeunload`.
- Hàm `migrateState(data)` trong `public/js/storage.js` luôn merge với `makeInitialPlayerState()` để đảm bảo **save cũ không bị hỏng** khi bạn thêm cây trồng, công thức, hoặc tài sản mới.
- Hỗ trợ xuất/nhập JSON đầy đủ để chuyển dữ liệu giữa các thiết bị.

### Lưu ý khi nâng cấp schema lên v2
1. Tăng `SAVE_VERSION` trong `public/js/storage.js`.
2. Thêm nhánh chuyển đổi tương thích ngược trong `migrateState()` (ví dụ đổi tên trường cũ sang mới).
3. Giữ nguyên key `avatar_city_economy_save_v1` hoặc đọc fallback từ key cũ khi load.

## 5. Lưu ý tối ưu hiệu năng khi mở rộng
- Server lưu `server/data/world-state.json` theo cơ chế **atomic write** (ghi `.tmp` rồi `rename`) để tránh hỏng file nếu mất điện.
- Với > 100 người chơi, xem `DOCS/ROADMAP.md` mục *Tách shard & Redis Pub/Sub*.
- `worldRenderer.js` sử dụng `requestAnimationFrame` + camera lerp + depth sort theo trục `y`; nếu thêm nhiều sprite ảnh PNG/tileset, hãy thêm bước preload texture vào object cache trước khi vào loop.
