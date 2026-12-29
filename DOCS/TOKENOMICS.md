# Toán học Tokenomics & Cơ chế Chống Lạm Phát (Tổng cung 1 Tỷ AVT)

Tất cả công thức nằm trong `public/js/shared/tokenomics.js`.

## 1. Tổng cung cố định & Phân bổ
Trần cứng (**Hard Cap**): **`1,000,000,000 AVT` (1 tỷ)** — không bao giờ có hàm in vượt trần.

| Quỹ phân bổ | Tỷ lệ | Giới hạn tối đa | Mục đích |
|---|---:|---:|---|
| Mining Pool | 50% | 500,000,000 AVT | Thưởng nông trại, quán ăn, câu cá |
| Staking & Ecosystem | 20% | 200,000,000 AVT | Trả lợi tức staking & cổ tức |
| Liquidity Pool | 15% | 150,000,000 AVT | Tạo thanh khoản sàn giao dịch |
| Treasury / Anti-Inflation | 10% | 100,000,000 AVT | Quỹ bình ổn vĩ mô |
| Team / Builders | 5% | 50,000,000 AVT | Phát triển dài hạn (vesting) |

**Cung lưu thông thực tế**:
$$\text{Circulating} = \max(0,\ \text{TotalMinted} - \text{TotalBurned} - \text{TotalStaked})$$

## 2. Epoch Halving & Đường cong Độ khó tăng dần
Mỗi `100,000,000 AVT` phát hành sẽ tăng 1 **Epoch** (`1..10`):
$$\text{epoch} = \min\left(10,\ \left\lfloor \frac{\text{TotalMinted}}{100{,}000{,}000} \right\rfloor + 1\right)$$

Hệ số độ khó kết hợp phạt halving và đường cong khan hiếm:
$$\text{difficulty} = 1.22^{\text{epoch} - 1} \times \left(1 + 18 \times \left(\frac{\text{TotalMinted}}{10^9}\right)^{2.2}\right)$$

Khi người chơi thu hoạch hoặc nấu ăn với phần thưởng gốc `baseAvt`, lượng nhận thực tế là:
$$\text{actualAvt} = \min\left(\frac{\text{baseAvt}}{\text{difficulty}},\ \text{MiningRemaining},\ \text{TotalReserveRemaining}\right)$$

→ **Giai đoạn đầu**: kiếm token nhanh để thu hút người chơi.  
→ **Giai đoạn sau**: nguồn cung gần 1 tỷ trở nên rất khan hiếm, giữ giá trị cho tài sản đã tích lũy.

## 3. Chỉ số Vĩ mô & Cơ chế Chống Lạm Phát Tự Động

1. **Tỷ lệ lạm phát năm (`inflationRate`)** được cập nhật theo cung tiền Xu (`globalCoinSupply`) trên đầu người chơi, trừ đi tỷ lệ đốt (`coinBurned`).
2. **Chỉ số giá tiêu dùng (`CPI`, gốc 100)** điều chỉnh trực tiếp giá hạt giống, phí mở đất và chi phí đúc RWA.
3. **Lãi suất Ngân hàng Trung ương (`interestRate`)** phản ứng theo quy tắc Taylor đơn giản:
   $$r_{\text{target}} = \text{clamp}(0.015,\ 0.12,\ 0.02 + 1.15 \times \text{inflation})$$
4. **Phí giao dịch động & Tỷ lệ đốt động**: khi lạm phát vượt mục tiêu `2.8%`:
   - Phí giao dịch tự tăng từ `0.30%` lên tối đa `1.50%`.
   - Tỷ lệ đốt phí tự tăng từ `40%` lên tối đa `75%`.
5. **Các hố đốt tiền (Token & Coin Sinks)**:
   - Mở ô đất nông trại (đốt 45% Xu).
   - Mua hạt giống (đốt 25% Xu).
   - Nâng cấp quán ăn (đốt 50% Xu).
   - Giao dịch chứng khoán / coin / vàng (đốt 40%–75% phí).
   - Token hóa RWA (đốt 2.5%–6% Xu + 18% AVT phí đúc).
   - Vòng quay may mắn (đốt 50% vé) & Đoán xu (đốt 65% khi thua).
   - Nút **Đốt AVT tự nguyện** tại Tháp Token Hóa (nhận lại XP & Danh tiếng).

## 4. Token hóa tài sản trong trò chơi (RWA)
Mỗi loại tài sản RWA có **giới hạn cung riêng** và **giá đúc tăng dần theo độ khan hiếm + CPI**:
$$\text{scarcityFactor} = 1 + 1.5 \times \frac{\text{mintedCount}}{\text{maxSupply}}$$

| Mã | Tài sản | Giới hạn | Cổ tức / chu kỳ |
|---|---|---:|---|
| `dFARM` | Sổ Đất Nông Trại Hạng S | 50,000 | +95 Xu & +0.4 AVT (+8% tốc độ cây) |
| `eBIST` | Cổ Phần Quán Ăn Phố Cổ | 25,000 | +245 Xu & +1.0 AVT |
| `pPLAZ` | Thẻ Doanh Thu Khu Giải Trí | 10,000 | +440 Xu & +1.8 AVT |
| `gAVT` | Chứng Chỉ Vàng Ký Quỹ | 5,000 | +320 Xu & +2.6 AVT |

## 5. Mô hình Biến động Thị trường (`marketEngine.js`)
Giá mỗi tài sản ở mỗi tick kết hợp:
- **Drift theo chu kỳ vĩ mô**: `Bull`, `Sideways`, `Correction`, `Safe-Haven`.
- **Tương quan chéo**: Vàng `XAU` có hệ số tương quan âm (`-0.35`) với rủi ro chung để làm tài sản trú ẩn thực tế.
- **Mean Reversion (Ornstein-Uhlenbeck)** giữ giá dao động hợp lý quanh vùng giá trị nội tại.
- **Fat-tail Jump Diffusion**: tạo râu nến đột biến khi có biến động mạnh.
- **Tin tức vĩ mô**: 12 nhóm sự kiện tác động trực tiếp lên từng ngành cổ phiếu / coin / vàng.
