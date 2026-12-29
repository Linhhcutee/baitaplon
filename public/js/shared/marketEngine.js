/**
 * shared/marketEngine.js
 * Bộ mô phỏng thị trường tài chính sát thực tế:
 * - Chuyển động Brown hình học (GBM) + Hồi quy trung bình (Ornstein-Uhlenbeck)
 * - Cú sốc tin tức (Jump Diffusion) tạo râu nến & xu hướng tăng/giảm thật
 * - Chu kỳ vĩ mô (Bull / Sideways / Correction / Safe-Haven)
 * - Tương quan nghịch khi rủi ro tăng (Vàng XAU tăng giá lúc Stock/Coin đỏ)
 * - Sinh nến OHLCV (Open, High, Low, Close, Volume) & Fear-Greed Index
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    const constants = require('./constants');
    module.exports = factory(constants);
  } else {
    root.AVT_MARKET = factory(root.AVT_CONSTANTS);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  const MAX_CANDLES = 80;

  const NEWS_EVENTS = [
    { headline: 'Sản lượng nông sản vụ mới tăng 18%, cổ phiếu nông nghiệp khởi sắc', target: ['AVF', 'BIST'], impact: 0.045, regime: 'bull' },
    { headline: 'Ngân hàng Trung ương giữ lãi suất ổn định, thanh khoản cải thiện', target: ['BANK', 'LUX', 'TECH'], impact: 0.032, regime: 'bull' },
    { headline: 'Dòng tiền tổ chức đổ mạnh vào quỹ ETF tiền số', target: ['BTC', 'ETH', 'SOL'], impact: 0.068, regime: 'bull' },
    { headline: 'Cộng đồng vừa đốt lượng lớn AVT, độ khan hiếm tăng vọt!', target: ['AVT'], impact: 0.085, regime: 'bull' },
    { headline: 'Lo ngại lạm phát quay lại, nhà đầu tư trú ẩn vào Vàng 9999', target: ['XAU'], impact: 0.035, regime: 'safehaven' },
    { headline: 'Áp lực chốt lời diện rộng trên nhóm công nghệ & Crypto', target: ['TECH', 'BTC', 'ETH', 'SOL', 'DOGE'], impact: -0.055, regime: 'correction' },
    { headline: 'Chuỗi quán ăn Phố Cổ mở thêm chi nhánh mới tại khu giải trí', target: ['BIST', 'AVT'], impact: 0.048, regime: 'sideways' },
    { headline: 'Lãi suất huy động tăng nhẹ gây áp lực ngắn hạn lên cổ phiếu', target: ['BANK', 'LUX', 'ENER'], impact: -0.025, regime: 'correction' },
    { headline: 'Năng lượng xanh nhận gói tín dụng ưu đãi quy mô lớn', target: ['ENER', 'TECH'], impact: 0.042, regime: 'bull' },
    { headline: 'Cơn sốt Meme Coin bùng nổ trên mạng xã hội', target: ['DOGE', 'SOL'], impact: 0.095, regime: 'bull' },
    { headline: 'Tin đồn siết quy định ký quỹ, thị trường rung lắc mạnh', target: ['BTC', 'DOGE', 'AVT'], impact: -0.062, regime: 'correction' },
    { headline: 'Giá vàng thế giới vượt đỉnh nhờ nhu cầu tích trữ cuối năm', target: ['XAU'], impact: 0.028, regime: 'safehaven' }
  ];

  // Sinh số ngẫu nhiên phân phối chuẩn (Box-Muller)
  function randn() {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  function roundPrice(val, basePrice) {
    if (basePrice >= 1000) return Number(val.toFixed(1));
    if (basePrice >= 10) return Number(val.toFixed(2));
    return Number(val.toFixed(4));
  }

  function createInitialMarketState() {
    const assets = {};
    const now = Date.now();
    for (const def of C.MARKET_ASSETS) {
      const candles = [];
      let p = def.basePrice * (0.94 + Math.random() * 0.12);
      // Tạo sẵn 45 nến lịch sử để mở chart thấy ngay biểu đồ đẹp
      for (let i = 45; i >= 1; i--) {
        const ts = now - i * 10000;
        const open = p;
        const shock = randn() * def.vol * 0.85;
        const close = Math.max(def.basePrice * 0.35, open * (1 + shock + def.drift));
        const high = Math.max(open, close) * (1 + Math.abs(randn() * def.vol * 0.45));
        const low = Math.min(open, close) * (1 - Math.abs(randn() * def.vol * 0.45));
        const vol = Math.round((80 + Math.random() * 320) * (1 + Math.abs(shock) * 40));
        candles.push({
          t: ts,
          o: roundPrice(open, def.basePrice),
          h: roundPrice(high, def.basePrice),
          l: roundPrice(low, def.basePrice),
          c: roundPrice(close, def.basePrice),
          v: vol
        });
        p = close;
      }
      const prev24 = candles[0].o;
      assets[def.id] = {
        id: def.id,
        name: def.name,
        sector: def.sector,
        type: def.type,
        color: def.color,
        basePrice: def.basePrice,
        vol: def.vol,
        drift: def.drift,
        dividendApr: def.dividendApr || 0,
        price: roundPrice(p, def.basePrice),
        openRef: roundPrice(prev24, def.basePrice),
        changePct: Number((((p - prev24) / prev24) * 100).toFixed(2)),
        high24: Math.max(...candles.map((c) => c.h)),
        low24: Math.min(...candles.map((c) => c.l)),
        volume: candles.reduce((s, c) => s + c.v, 0),
        momentum: 0,
        candles
      };
    }

    return {
      regime: 'sideways', // bull | sideways | correction | safehaven
      regimeTicksLeft: 18,
      fearGreed: 54,
      tickCount: 0,
      lastTickAt: now,
      activeNews: [
        {
          ts: now,
          headline: 'Thị trường Avatar City mở cửa phiên giao dịch mới — chỉ số ổn định',
          target: ['ALL'],
          impact: 0
        }
      ],
      assets
    };
  }

  /**
   * Bước mô phỏng giá tiếp theo.
   * @param {object} market Trạng thái thị trường hiện tại
   * @param {object} macro { inflationRate, interestRate, burnRatio, difficulty }
   * @param {boolean} newCandle Có đóng nến mới hay cập nhật nến đang chạy
   */
  function tickMarket(market, macro, newCandle) {
    market.tickCount = (market.tickCount || 0) + 1;
    const now = Date.now();
    market.lastTickAt = now;

    // 1. Chuyển đổi chu kỳ thị trường tự nhiên
    market.regimeTicksLeft -= 1;
    if (market.regimeTicksLeft <= 0) {
      const r = Math.random();
      if (r < 0.32) market.regime = 'bull';
      else if (r < 0.62) market.regime = 'sideways';
      else if (r < 0.84) market.regime = 'correction';
      else market.regime = 'safehaven';
      market.regimeTicksLeft = 14 + Math.floor(Math.random() * 20);
    }

    // 2. Xác suất xuất hiện tin tức vĩ mô thực tế
    let newsBoostMap = {};
    if (Math.random() < 0.085) {
      const ev = NEWS_EVENTS[Math.floor(Math.random() * NEWS_EVENTS.length)];
      market.activeNews.unshift({
        ts: now,
        headline: ev.headline,
        target: ev.target,
        impact: ev.impact
      });
      if (market.activeNews.length > 18) market.activeNews.length = 18;
      if (ev.regime) {
        market.regime = ev.regime;
        market.regimeTicksLeft = Math.max(8, market.regimeTicksLeft);
      }
      for (const id of ev.target) {
        newsBoostMap[id] = (newsBoostMap[id] || 0) + ev.impact;
      }
    }

    const infl = (macro && macro.inflationRate) || 0.03;
    const rate = (macro && macro.interestRate) || 0.045;
    const burnRatio = (macro && macro.burnRatio) || 0.005;
    const globalRiskFactor = randn(); // Tương quan chéo toàn thị trường

    let avgChange = 0;
    let avgVol = 0;
    const list = Object.values(market.assets);

    for (const a of list) {
      // Drift theo chu kỳ vĩ mô
      let regimeDrift = 0;
      if (a.type === 'gold') {
        if (market.regime === 'safehaven') regimeDrift = 0.0028;
        else if (market.regime === 'correction') regimeDrift = 0.0018;
        else if (market.regime === 'bull') regimeDrift = -0.0005;
        // Vàng hưởng lợi khi lạm phát cao
        regimeDrift += (infl - 0.028) * 0.04;
      } else if (a.type === 'crypto') {
        if (market.regime === 'bull') regimeDrift = 0.0042;
        else if (market.regime === 'correction') regimeDrift = -0.0045;
        else if (market.regime === 'safehaven') regimeDrift = -0.0016;
        // Native AVT hưởng lợi từ tốc độ đốt & độ khó tăng dần
        if (a.id === 'AVT') {
          regimeDrift += Math.min(0.006, burnRatio * 0.12);
        }
      } else {
        // Cổ phiếu nhạy với lãi suất ngân hàng
        if (market.regime === 'bull') regimeDrift = 0.0025;
        else if (market.regime === 'correction') regimeDrift = -0.0028;
        regimeDrift -= (rate - 0.045) * 0.02;
      }

      // Hồi quy trung bình mềm (Ornstein-Uhlenbeck) để giá không bay vô hạn hoặc về 0
      const meanTarget = a.id === 'AVT'
        ? a.basePrice * (1 + Math.min(8, Math.log1p(macro.difficulty || 1) * 0.9))
        : a.basePrice * (1 + (a.type === 'gold' ? (infl - 0.02) * 3 : 0.08));
      const meanReversion = ((meanTarget - a.price) / Math.max(0.0001, meanTarget)) * 0.008;

      // Cú sốc tin tức
      const newsShock = newsBoostMap[a.id] ? newsBoostMap[a.id] * (0.45 + Math.random() * 0.55) : 0;

      // Hệ số tương quan: Vàng tương quan âm nhẹ với rủi ro chung
      const corr = a.type === 'gold' ? -0.35 : a.type === 'crypto' ? 0.55 : 0.42;
      const noise = (globalRiskFactor * corr + randn() * Math.sqrt(1 - corr * corr)) * a.vol * 0.45;

      // Đuôi béo (fat-tail jump) thỉnh thoảng tạo râu nến mạnh
      const jump = Math.random() < 0.015 ? randn() * a.vol * 2.1 : 0;

      a.momentum = a.momentum * 0.72 + (regimeDrift + newsShock) * 0.28;
      const ret = Math.max(-0.14, Math.min(0.16, a.drift + regimeDrift + meanReversion + a.momentum + noise + jump + newsShock * 0.5));

      const oldPrice = a.price;
      const minFloor = a.basePrice * 0.18;
      const maxCeil = a.basePrice * (a.id === 'AVT' ? 35 : 8.5);
      const nextPrice = roundPrice(Math.max(minFloor, Math.min(maxCeil, oldPrice * (1 + ret))), a.basePrice);
      a.price = nextPrice;

      // Cập nhật nến OHLC
      const last = a.candles[a.candles.length - 1];
      const tickVol = Math.round((15 + Math.random() * 65) * (1 + Math.abs(ret) * 60));
      if (newCandle || !last) {
        const wickUp = Math.max(oldPrice, nextPrice) * (1 + Math.abs(randn() * a.vol * 0.22));
        const wickDn = Math.min(oldPrice, nextPrice) * (1 - Math.abs(randn() * a.vol * 0.22));
        a.candles.push({
          t: now,
          o: oldPrice,
          h: roundPrice(wickUp, a.basePrice),
          l: roundPrice(Math.max(minFloor * 0.9, wickDn), a.basePrice),
          c: nextPrice,
          v: tickVol
        });
        if (a.candles.length > MAX_CANDLES) a.candles.shift();
      } else {
        last.c = nextPrice;
        if (nextPrice > last.h) last.h = nextPrice;
        if (nextPrice < last.l) last.l = nextPrice;
        last.v += tickVol;
      }

      const ref = a.candles[0] ? a.candles[0].o : a.openRef;
      a.changePct = Number((((a.price - ref) / Math.max(0.0001, ref)) * 100).toFixed(2));
      a.high24 = Math.max(...a.candles.map((c) => c.h));
      a.low24 = Math.min(...a.candles.map((c) => c.l));
      a.volume = a.candles.reduce((s, c) => s + c.v, 0);

      avgChange += a.changePct;
      avgVol += a.vol;
    }

    avgChange /= Math.max(1, list.length);
    avgVol /= Math.max(1, list.length);

    // Chỉ số Tham lam & Sợ hãi (Fear & Greed 0..100)
    const regimeBonus = market.regime === 'bull' ? 14 : market.regime === 'correction' ? -18 : market.regime === 'safehaven' ? -8 : 0;
    const fgTarget = Math.max(8, Math.min(95, 50 + avgChange * 1.9 + regimeBonus));
    market.fearGreed = Math.round(market.fearGreed * 0.85 + fgTarget * 0.15);

    return { avgVolatility: avgVol };
  }

  /**
   * Tác động trực tiếp từ lệnh mua/bán của người chơi lên giá (slippage/price impact nhỏ)
   */
  function applyOrderImpact(market, assetId, side, notionalValue) {
    const a = market.assets[assetId];
    if (!a) return;
    const liquidityDepth = a.type === 'crypto' ? 250000 : a.type === 'gold' ? 900000 : 450000;
    const impact = Math.min(0.025, (notionalValue / liquidityDepth) * (side === 'buy' ? 1 : -1));
    const next = roundPrice(Math.max(a.basePrice * 0.15, a.price * (1 + impact)), a.basePrice);
    a.price = next;
    const last = a.candles[a.candles.length - 1];
    if (last) {
      last.c = next;
      if (next > last.h) last.h = next;
      if (next < last.l) last.l = next;
      last.v += Math.round(Math.max(10, notionalValue / 120));
    }
  }

  function getRegimeLabel(regime) {
    switch (regime) {
      case 'bull': return { text: 'Tăng trưởng (Bull)', color: '#15803d' };
      case 'correction': return { text: 'Điều chỉnh (Bear)', color: '#b91c1c' };
      case 'safehaven': return { text: 'Trú ẩn Vàng', color: '#a16207' };
      default: return { text: 'Đi ngang (Sideway)', color: '#475569' };
    }
  }

  function getFearGreedLabel(fg) {
    if (fg >= 75) return 'Tham lam cực độ';
    if (fg >= 58) return 'Tham lam';
    if (fg >= 42) return 'Trung lập';
    if (fg >= 25) return 'Sợ hãi';
    return 'Sợ hãi tột độ';
  }

  return {
    createInitialMarketState,
    tickMarket,
    applyOrderImpact,
    getRegimeLabel,
    getFearGreedLabel,
    NEWS_EVENTS
  };
});
