/**
 * public/js/storage.js
 * Lưu trữ dữ liệu người chơi offline trong localStorage với:
 * - Schema có version để dễ dàng nâng cấp về sau
 * - Tính toán thu nhập ngoại tuyến (offline progress catch-up)
 * - Xuất / nhập file JSON sao lưu dữ liệu
 */
(function (root) {
  const C = root.AVT_CONSTANTS;
  const T = root.AVT_TOKENOMICS;
  const M = root.AVT_MARKET;

  const SAVE_KEY = 'avatar_city_economy_save_v1';
  const SAVE_VERSION = 1;

  function makeInitialPlayerState() {
    const plots = [];
    for (let i = 0; i < 16; i++) {
      plots.push({
        index: i,
        unlocked: i < 8,
        cropId: i < 2 ? 'wheat' : i === 2 ? 'tomato' : null,
        plantedAt: i < 3 ? Date.now() - 12000 : 0,
        durationMs: i < 2 ? 18000 : i === 2 ? 32000 : 0,
        watered: i < 3
      });
    }

    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      player: {
        id: 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        name: 'Cư Dân Mới',
        x: 1080,
        y: 800,
        dir: 'down',
        zone: 'town',
        avatar: { skin: '#f9d7c0', hair: '#2c221e', shirt: '#2a9d8f', hat: 'straw' }
      },
      coins: 5000,         // Tiền mặt Xu trong game
      avt: 150,            // Token AVT gốc (tổng cung 1 tỷ)
      stakedAvt: 0,        // AVT đang khóa staking chống lạm phát
      level: 1,
      xp: 0,
      xpNext: 120,
      selectedSeed: 'wheat',
      inventory: {
        wheat: 3,
        tomato: 2,
        strawberry: 0,
        coffee: 0,
        grape: 0,
        mushroom: 0,
        egg: 1,
        milk: 0,
        carp: 0,
        salmon: 1,
        lobster: 0,
        golden: 0
      },
      plots,
      animals: [
        { id: 'a1', type: 'chicken', lastCollect: Date.now(), ready: false }
      ],
      restaurant: {
        level: 1,
        reputation: 5,
        tables: 2,
        hasChef: false, // Thuê đầu bếp tự động nấu & bán
        totalServed: 0,
        totalRevenue: 0,
        cooking: []
      },
      portfolio: {
        // assetId -> { qty, avgPrice }
        AVF: { qty: 10, avgPrice: 48.5 },
        XAU: { qty: 0.2, avgPrice: 2680 }
      },
      rwaHoldings: {
        // templateId -> count
        deed_farm: 0,
        equity_bistro: 0,
        pass_plaza: 0,
        vault_gold: 0
      },
      stats: {
        harvested: 0,
        fishCaught: 0,
        trades: 0,
        burnedByPlayer: 0,
        avtMinedByPlayer: 0
      },
      // Lưu trạng thái kinh tế cục bộ để chơi Offline hoàn chỉnh
      offlineTokenomics: T.createInitialTokenState(),
      offlineMarket: M.createInitialMarketState(),
      lastDividendAt: Date.now(),
      txLog: [
        { ts: Date.now(), text: 'Tặng 5.000 Xu & 150 AVT khởi nghiệp tại Avatar City!' }
      ]
    };
  }

  function migrateState(data) {
    const base = makeInitialPlayerState();
    if (!data || typeof data !== 'object') return base;
    // Merge an toàn để tránh lỗi khi thêm tính năng mới
    return {
      ...base,
      ...data,
      version: SAVE_VERSION,
      player: { ...base.player, ...(data.player || {}), avatar: { ...base.player.avatar, ...(data.player?.avatar || {}) } },
      inventory: { ...base.inventory, ...(data.inventory || {}) },
      restaurant: { ...base.restaurant, ...(data.restaurant || {}), cooking: Array.isArray(data.restaurant?.cooking) ? data.restaurant.cooking : [] },
      portfolio: data.portfolio || base.portfolio,
      rwaHoldings: { ...base.rwaHoldings, ...(data.rwaHoldings || {}) },
      stats: { ...base.stats, ...(data.stats || {}) },
      plots: Array.isArray(data.plots) && data.plots.length === 16 ? data.plots : base.plots,
      animals: Array.isArray(data.animals) ? data.animals : base.animals,
      offlineTokenomics: data.offlineTokenomics || base.offlineTokenomics,
      offlineMarket: data.offlineMarket && data.offlineMarket.assets ? data.offlineMarket : base.offlineMarket,
      txLog: Array.isArray(data.txLog) ? data.txLog.slice(0, 40) : base.txLog
    };
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return { state: makeInitialPlayerState(), offlineReport: null, isNew: true };
      const parsed = JSON.parse(raw);
      const state = migrateState(parsed);
      const offlineReport = computeOfflineProgress(state);
      return { state, offlineReport, isNew: false };
    } catch (err) {
      console.warn('[storage] Lỗi đọc save:', err);
      return { state: makeInitialPlayerState(), offlineReport: null, isNew: true };
    }
  }

  function computeOfflineProgress(state) {
    const now = Date.now();
    const awaySec = Math.floor((now - (state.savedAt || now)) / 1000);
    if (awaySec < 25) return null;
    const cappedSec = Math.min(awaySec, 12 * 3600); // tối đa tính 12 giờ ngoại tuyến

    let earnedCoins = 0;
    let earnedAvt = 0;
    let ripeCrops = 0;

    // Đếm cây đã chín
    for (const p of state.plots) {
      if (p.unlocked && p.cropId) {
        const crop = C.CROPS[p.cropId];
        if (crop && now - p.plantedAt >= (p.durationMs || crop.growSec * 1000)) {
          ripeCrops += 1;
        }
      }
    }

    // Vật nuôi sẵn sàng thu hoạch
    let readyAnimals = 0;
    for (const a of state.animals) {
      const def = C.ANIMALS[a.type];
      if (def && now - a.lastCollect >= def.produceSec * 1000) {
        a.ready = true;
        readyAnimals += 1;
      }
    }

    // Quán ăn tự động nếu đã thuê đầu bếp
    if (state.restaurant.hasChef) {
      const cycles = Math.floor(cappedSec / 45);
      const autoCoin = Math.round(cycles * (85 + state.restaurant.level * 45));
      earnedCoins += autoCoin;
      state.restaurant.totalRevenue += autoCoin;
    }

    // Lợi tức staking & RWA
    const cycles = Math.floor(cappedSec / 60);
    if (cycles > 0) {
      if (state.stakedAvt > 0) {
        earnedAvt += Number((state.stakedAvt * 0.00018 * cycles).toFixed(3));
      }
      for (const tpl of C.RWA_TEMPLATES) {
        const cnt = state.rwaHoldings[tpl.id] || 0;
        if (cnt > 0) {
          earnedCoins += Math.round(cnt * tpl.dividendPerCycle * 0.45 * cycles);
          earnedAvt += Number((cnt * tpl.avtDividend * 0.35 * cycles).toFixed(3));
        }
      }
    }

    if (earnedCoins > 0) state.coins += earnedCoins;
    if (earnedAvt > 0) state.avt = Number((state.avt + earnedAvt).toFixed(4));
    state.savedAt = now;

    if (earnedCoins === 0 && earnedAvt === 0 && ripeCrops === 0 && readyAnimals === 0) return null;
    return { awaySec, earnedCoins, earnedAvt, ripeCrops, readyAnimals };
  }

  function saveGame(state) {
    try {
      state.savedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('[storage] Lỗi lưu localStorage:', err);
      return false;
    }
  }

  function exportJson(state) {
    saveGame(state);
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avatar-city-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJson(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const migrated = migrateState(parsed);
          saveGame(migrated);
          resolve(migrated);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Không đọc được file'));
      reader.readAsText(file);
    });
  }

  function resetGame() {
    localStorage.removeItem(SAVE_KEY);
    return makeInitialPlayerState();
  }

  root.AVT_STORAGE = {
    SAVE_KEY,
    SAVE_VERSION,
    makeInitialPlayerState,
    loadGame,
    saveGame,
    exportJson,
    importJson,
    resetGame
  };
})(window);
