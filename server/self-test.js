/**
 * server/self-test.js
 * Kiểm thử nhanh các mô-đun dùng chung: Tokenomics 1 tỷ, halving, chống lạm phát,
 * Market Engine OHLCV và giới hạn bất biến.
 */
const assert = require('assert');
const C = require('../public/js/shared/constants');
const T = require('../public/js/shared/tokenomics');
const M = require('../public/js/shared/marketEngine');

// 1. Kiểm tra trần cung 1 tỷ
const tState = T.createInitialTokenState();
assert.strictEqual(tState.totalSupplyCap, 1_000_000_000, 'Tổng cung phải đúng 1 tỷ');
const d1 = T.computeDifficulty(tState);
assert(d1 >= 1, 'Độ khó khởi điểm >= 1');

// 2. Mô phỏng tăng phát hành -> độ khó phải tăng dần
tState.mintedMining += 200_000_000;
const d2 = T.computeDifficulty(tState);
assert(d2 > d1, `Độ khó phải tăng khi phát hành thêm (${d1} -> ${d2})`);

// 3. Thử mint vượt trần -> phải bị chặn tại cap miningPool
const r = T.mintActivityReward(tState, 50, 'test');
assert(r > 0 && r < 50, 'Thưởng thực tế phải giảm theo độ khó');
tState.mintedMining = C.TOKENOMICS.ALLOCATIONS.miningPool.cap;
const rZero = T.mintActivityReward(tState, 50, 'overcap');
assert.strictEqual(rZero, 0, 'Không được vượt cap miningPool');

// 4. Đốt coin & tăng lạm phát -> phí động tăng
const baseFee = T.computeAntiInflationParams(tState).dynamicTradeFee;
tState.inflationRate = 0.095;
const highFee = T.computeAntiInflationParams(tState).dynamicTradeFee;
assert(highFee > baseFee, 'Phí giao dịch động phải tăng khi lạm phát cao');

T.burnCoin(tState, 10000, 'test burn');
assert(tState.burnHistory.length >= 1, 'Phải ghi nhận lịch sử đốt');

// 5. Kiểm tra Market Engine sinh nến hợp lệ
const mState = M.createInitialMarketState();
assert.strictEqual(Object.keys(mState.assets).length, C.MARKET_ASSETS.length);
for (let i = 0; i < 20; i++) {
  M.tickMarket(mState, { inflationRate: 0.04, interestRate: 0.05, burnRatio: 0.02, difficulty: d2 }, i % 4 === 0);
}
for (const a of Object.values(mState.assets)) {
  assert(a.price > 0 && Number.isFinite(a.price), `Giá ${a.id} phải dương hữu hạn`);
  assert(a.candles.length >= 45, `Nến ${a.id} phải đầy đủ`);
}

// 6. RWA Quote hợp lệ
const q = T.getRwaMintQuote(tState, C.RWA_TEMPLATES[0]);
assert(q.coinCost > 0 && q.avtCost > 0 && q.burnCoinAmt > 0, 'Báo giá RWA phải hợp lệ');

console.log('✓ Tất cả bài kiểm thử Tokenomics & Market Engine đều PASS!');
console.log(`  - Độ khó: ${d1} -> ${d2} | Epoch: ${T.computeEpoch(tState)}`);
console.log(`  - Phí động: ${(baseFee * 100).toFixed(2)}% -> ${(highFee * 100).toFixed(2)}%`);
console.log(`  - Số tài sản thị trường: ${Object.keys(mState.assets).length}`);
