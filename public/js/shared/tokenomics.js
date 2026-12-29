/**
 * shared/tokenomics.js
 * Bộ máy Tokenomics tổng cung cố định 1,000,000,000 AVT:
 * - Epoch halving & đường cong tăng độ khó khai thác
 * - Cơ chế đốt token (Burn) & phí động chống lạm phát
 * - Chỉ số CPI / Lạm phát & Lãi suất ngân hàng trung ương
 * - Token hóa tài sản trong trò chơi (RWA Mint / Burn / Dividend)
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    const constants = require('./constants');
    module.exports = factory(constants);
  } else {
    root.AVT_TOKENOMICS = factory(root.AVT_CONSTANTS);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  const T = C.TOKENOMICS;

  function createInitialTokenState() {
    // Khởi đầu đã phát hành một phần thanh khoản/quỹ để thị trường hoạt động thực tế
    return {
      totalSupplyCap: T.TOTAL_SUPPLY,
      mintedMining: 18_500_000,     // Đã khai thác từ cộng đồng trước đó
      mintedStaking: 12_000_000,
      mintedLiquidity: 150_000_000, // Mở khóa tạo thanh khoản sàn
      mintedTreasury: 40_000_000,
      mintedTeam: 10_000_000,       // Đang vesting chậm
      totalBurned: 4_250_000,       // Tổng AVT đã đốt vĩnh viễn
      coinBurned: 1_850_000,        // Tổng Xu (Coin game) đã đốt
      totalStaked: 28_400_000,      // Tổng AVT đang khóa staking
      globalCoinSupply: 42_000_000, // Cung tiền M2 trong server
      cpiIndex: 100.0,              // Chỉ số giá tiêu dùng gốc 100
      inflationRate: 0.031,         // Lạm phát năm (3.1%)
      interestRate: 0.045,          // Lãi suất cơ bản (4.5%)
      epoch: 3,
      difficulty: 1.0,
      activePlayersEstimate: 18,
      rwaMinted: {
        deed_farm: 1240,
        equity_bistro: 615,
        pass_plaza: 210,
        vault_gold: 145
      },
      burnHistory: [],              // Lưu các sự kiện đốt gần nhất
      lastUpdate: Date.now()
    };
  }

  function getTotalMinted(state) {
    return (
      (state.mintedMining || 0) +
      (state.mintedStaking || 0) +
      (state.mintedLiquidity || 0) +
      (state.mintedTreasury || 0) +
      (state.mintedTeam || 0)
    );
  }

  function getCirculatingSupply(state) {
    const minted = getTotalMinted(state);
    return Math.max(0, minted - (state.totalBurned || 0) - (state.totalStaked || 0));
  }

  function getRemainingReserve(state) {
    return Math.max(0, T.TOTAL_SUPPLY - getTotalMinted(state));
  }

  /**
   * Epoch tăng mỗi 100 triệu AVT được phát hành (1..10)
   */
  function computeEpoch(state) {
    const minted = getTotalMinted(state);
    return Math.min(10, Math.floor(minted / T.EPOCH_SIZE) + 1);
  }

  /**
   * Đường cong độ khó tăng dần + halving:
   * Khi tổng cung đã phát hành tiến gần 1 tỷ, hệ số độ khó tăng vọt
   * giúp nguồn cung khan hiếm, bảo vệ giá trị dài hạn.
   */
  function computeDifficulty(state) {
    const minted = getTotalMinted(state);
    const ratio = Math.min(0.999, minted / T.TOTAL_SUPPLY);
    const epoch = computeEpoch(state);
    const halvingPenalty = Math.pow(1.22, epoch - 1);
    const scarcityCurve = 1 + Math.pow(ratio, 2.2) * 18;
    return Number((halvingPenalty * scarcityCurve).toFixed(3));
  }

  /**
   * Phí giao dịch & thuế đốt động theo mức độ lạm phát.
   * Lạm phát cao -> tự động nâng phí đốt để hút tiền dư thừa.
   */
  function computeAntiInflationParams(state) {
    const excessInflation = Math.max(0, state.inflationRate - T.INFLATION_TARGET);
    const dynamicTradeFee = Math.min(0.015, T.BASE_TRADE_FEE + excessInflation * 0.14);
    const dynamicBurnShare = Math.min(0.75, T.BASE_BURN_SHARE + excessInflation * 2.5);
    const seedPriceMultiplier = Number((state.cpiIndex / 100).toFixed(3));
    const rewardMultiplier = Number((1 / Math.max(1, computeDifficulty(state))).toFixed(4));
    const stakingApr = Math.max(
      0.04,
      Math.min(0.28, state.interestRate + 0.035 + (state.totalBurned / Math.max(1, getTotalMinted(state))) * 0.5)
    );
    return {
      dynamicTradeFee,
      dynamicBurnShare,
      seedPriceMultiplier,
      rewardMultiplier,
      stakingApr,
      tokenizeFeeRate: Math.min(0.06, T.TOKENIZE_FEE_RATE + excessInflation * 0.25)
    };
  }

  /**
   * Tính lượng AVT thưởng thực tế từ hoạt động (nông trại, quán ăn, giải trí)
   * KHÔNG BAO GIỜ vượt quá quỹ miningPool hoặc trần tổng 1 tỷ.
   */
  function mintActivityReward(state, baseAvt, sourceLabel) {
    const difficulty = computeDifficulty(state);
    const miningRemaining = Math.max(0, T.ALLOCATIONS.miningPool.cap - state.mintedMining);
    const totalRemaining = getRemainingReserve(state);
    const rawReward = baseAvt / Math.max(1, difficulty);
    const actual = Math.max(0, Math.min(rawReward, miningRemaining, totalRemaining));
    if (actual > 0) {
      state.mintedMining += actual;
      state.epoch = computeEpoch(state);
      state.difficulty = computeDifficulty(state);
    }
    return Number(actual.toFixed(4));
  }

  /**
   * Đốt AVT vĩnh viễn khỏi lưu thông (chống lạm phát)
   */
  function burnAvt(state, amount, reason) {
    const safeAmt = Math.max(0, Number(amount) || 0);
    if (safeAmt <= 0) return 0;
    state.totalBurned += safeAmt;
    state.burnHistory.unshift({
      ts: Date.now(),
      type: 'AVT',
      amount: Number(safeAmt.toFixed(4)),
      reason: reason || 'Phí hệ thống'
    });
    if (state.burnHistory.length > 30) state.burnHistory.length = 30;
    return safeAmt;
  }

  /**
   * Đốt Xu (Coin game) vĩnh viễn để kiểm soát cung tiền M2
   */
  function burnCoin(state, amount, reason) {
    const safeAmt = Math.max(0, Number(amount) || 0);
    if (safeAmt <= 0) return 0;
    state.coinBurned += safeAmt;
    state.globalCoinSupply = Math.max(1_000_000, state.globalCoinSupply - safeAmt);
    state.burnHistory.unshift({
      ts: Date.now(),
      type: 'COIN',
      amount: Math.round(safeAmt),
      reason: reason || 'Thuế/phí chống lạm phát'
    });
    if (state.burnHistory.length > 30) state.burnHistory.length = 30;
    return safeAmt;
  }

  /**
   * Ghi nhận lượng coin mới bơm ra từ game để tính lạm phát thực tế
   */
  function recordCoinEmission(state, amount) {
    const safeAmt = Math.max(0, Number(amount) || 0);
    state.globalCoinSupply += safeAmt;
  }

  /**
   * Cập nhật chu kỳ vĩ mô (CPI, lạm phát, lãi suất ngân hàng trung ương)
   */
  function stepMacro(state, activePlayers, marketVolatility) {
    state.activePlayersEstimate = Math.max(1, activePlayers || state.activePlayersEstimate || 12);
    const coinPerPlayer = state.globalCoinSupply / (state.activePlayersEstimate + 15);
    const burnRatio = state.coinBurned / Math.max(1, state.globalCoinSupply + state.coinBurned);

    // Mục tiêu lạm phát chịu ảnh hưởng bởi cung tiền/người chơi, tốc độ đốt và biến động thị trường
    const pressure = (coinPerPlayer - 1_200_000) / 4_000_000;
    const targetInfl = Math.max(
      0.008,
      Math.min(0.145, 0.029 + pressure * 0.045 - burnRatio * 0.04 + (marketVolatility - 0.015) * 0.25)
    );
    state.inflationRate = state.inflationRate * 0.92 + targetInfl * 0.08 + (Math.random() - 0.5) * 0.0012;
    state.inflationRate = Math.max(0.005, Math.min(0.16, state.inflationRate));

    // CPI nhích dần theo lạm phát (rất chậm để dễ chịu khi chơi)
    const cpiDrift = (state.inflationRate - T.INFLATION_TARGET) * 0.12;
    state.cpiIndex = Math.max(92, Math.min(185, state.cpiIndex * (1 + cpiDrift * 0.015)));

    // Ngân hàng trung ương phản ứng theo quy tắc Taylor đơn giản
    const desiredRate = Math.max(0.015, Math.min(0.12, 0.02 + state.inflationRate * 1.15));
    state.interestRate = state.interestRate * 0.94 + desiredRate * 0.06;

    // Cập nhật epoch & độ khó
    state.epoch = computeEpoch(state);
    state.difficulty = computeDifficulty(state);
    state.lastUpdate = Date.now();
  }

  /**
   * Tính chi phí thực tế khi token hóa 1 tài sản trong game (có điều chỉnh CPI & độ khó)
   */
  function getRwaMintQuote(state, template) {
    const params = computeAntiInflationParams(state);
    const mintedCount = (state.rwaMinted && state.rwaMinted[template.id]) || 0;
    const scarcityFactor = 1 + (mintedCount / template.maxSupply) * 1.5;
    const coinCost = Math.round(template.mintCoinCost * params.seedPriceMultiplier * scarcityFactor);
    const avtCost = Number((template.mintAvtCost * (1 + Math.log10(Math.max(1, state.difficulty)))).toFixed(2));
    const burnCoinAmt = Math.round(coinCost * params.tokenizeFeeRate);
    const burnAvtAmt = Number((avtCost * 0.18).toFixed(2));
    return {
      coinCost,
      avtCost,
      burnCoinAmt,
      burnAvtAmt,
      mintedCount,
      remaining: Math.max(0, template.maxSupply - mintedCount),
      scarcityFactor: Number(scarcityFactor.toFixed(2))
    };
  }

  function getSummary(state) {
    const totalMinted = getTotalMinted(state);
    const circulating = getCirculatingSupply(state);
    const remaining = getRemainingReserve(state);
    const params = computeAntiInflationParams(state);
    return {
      totalSupplyCap: T.TOTAL_SUPPLY,
      totalMinted: Math.round(totalMinted),
      circulating: Math.round(circulating),
      remaining: Math.round(remaining),
      totalBurned: Math.round(state.totalBurned),
      coinBurned: Math.round(state.coinBurned),
      totalStaked: Math.round(state.totalStaked),
      mintProgressPct: Number(((totalMinted / T.TOTAL_SUPPLY) * 100).toFixed(2)),
      burnPct: Number(((state.totalBurned / T.TOTAL_SUPPLY) * 100).toFixed(3)),
      epoch: computeEpoch(state),
      difficulty: computeDifficulty(state),
      cpiIndex: Number(state.cpiIndex.toFixed(2)),
      inflationRatePct: Number((state.inflationRate * 100).toFixed(2)),
      interestRatePct: Number((state.interestRate * 100).toFixed(2)),
      tradeFeePct: Number((params.dynamicTradeFee * 100).toFixed(2)),
      burnSharePct: Number((params.dynamicBurnShare * 100).toFixed(1)),
      stakingAprPct: Number((params.stakingApr * 100).toFixed(2)),
      seedPriceMultiplier: params.seedPriceMultiplier,
      rewardMultiplier: params.rewardMultiplier,
      tokenizeFeePct: Number((params.tokenizeFeeRate * 100).toFixed(2)),
      allocations: {
        mining: state.mintedMining,
        staking: state.mintedStaking,
        liquidity: state.mintedLiquidity,
        treasury: state.mintedTreasury,
        team: state.mintedTeam
      },
      rwaMinted: state.rwaMinted || {},
      burnHistory: state.burnHistory || []
    };
  }

  return {
    createInitialTokenState,
    getTotalMinted,
    getCirculatingSupply,
    getRemainingReserve,
    computeEpoch,
    computeDifficulty,
    computeAntiInflationParams,
    mintActivityReward,
    burnAvt,
    burnCoin,
    recordCoinEmission,
    stepMacro,
    getRwaMintQuote,
    getSummary
  };
});
