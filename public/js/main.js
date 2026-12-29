/**
 * public/js/main.js
 * Bộ điều khiển trung tâm Avatar City Economy 2D:
 * - Game loop 60fps, điều khiển WASD / Arrow / Click / Touch D-pad
 * - Đồng bộ Online (server 100 người chơi) & Tự động chuyển Offline lưu localStorage
 * - Quản lý toàn bộ nghiệp vụ Nông trại, Quán ăn, Chứng khoán/Coin/Vàng, Token hóa 1 tỷ & Giải trí
 */
(function () {
  const C = window.AVT_CONSTANTS;
  const T = window.AVT_TOKENOMICS;
  const M = window.AVT_MARKET;
  const S = window.AVT_STORAGE;
  const Audio = window.AVT_AUDIO;
  const Chart = window.AVT_CHART;
  const Mini = window.AVT_MINIGAMES;

  // ===== Tải dữ liệu người chơi offline =====
  const loaded = S.loadGame();
  let state = loaded.state;
  const remotePlayers = new Map();
  const chatBubbles = new Map();
  let chatMessages = [
    { name: 'Hệ thống', text: 'Chào mừng đến Avatar City! Dữ liệu được tự động lưu trên trình duyệt.', sys: true, ts: Date.now() }
  ];
  let leaderboard = [];
  let netStatus = { mode: 'offline', online: 1, max: C.MAX_PLAYERS, text: 'Offline' };
  let activeModal = null; // null | farm | restaurant | finance | token | entertainment | leaderboard | profile
  let selectedAssetId = 'AVT';
  let marketFilter = 'all';
  let entTab = 'wheel'; // wheel | fish | hilo
  let chartHoverIdx = -1;
  let weather = 'sunny'; // sunny | rain | golden

  // Mini-game states
  let wheelAngle = 0;
  let wheelSpinning = false;
  let fishRunning = false;
  let fishPos = 50;
  let fishDir = 1;
  let fishRaf = 0;
  let lastHiloResult = null;

  // Di chuyển nhân vật
  const keys = new Set();
  let moveTarget = null;
  const touchDirs = new Set();

  // DOM refs
  const canvas = document.getElementById('worldCanvas');
  const world = window.AVT_WORLD.createWorldRenderer(canvas);
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const chatDrawer = document.getElementById('chatDrawer');

  // ===== Helpers định dạng =====
  const fmt = (n) => Math.round(n).toLocaleString('vi-VN');
  const fmtDec = (n, d = 2) => Number(n).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtPrice = (p, base) => base >= 1000 ? p.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) : base >= 10 ? p.toFixed(2) : p.toFixed(4);

  function getActiveMarket() {
    return net.isConnected() && serverMarket ? serverMarket : state.offlineMarket;
  }
  function getActiveTokenomics() {
    return net.isConnected() && serverTokenomics ? serverTokenomics : state.offlineTokenomics;
  }

  let serverMarket = null;
  let serverTokenomics = null;

  function toast(text, type = 'ok') {
    const stack = document.getElementById('toastStack');
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'err' ? ' err' : type === 'warn' ? ' warn' : '');
    el.textContent = text;
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3200);
  }

  function addLog(text) {
    state.txLog.unshift({ ts: Date.now(), text });
    if (state.txLog.length > 40) state.txLog.length = 40;
  }

  function gainXp(amount) {
    state.xp += amount;
    while (state.xp >= state.xpNext) {
      state.xp -= state.xpNext;
      state.level += 1;
      state.xpNext = Math.round(state.xpNext * 1.38);
      const bonus = 450 * state.level;
      state.coins += bonus;
      toast(`🎉 Lên cấp ${state.level}! Thưởng +${fmt(bonus)} Xu`);
      Audio.win();
      world.addFloatingText(state.player.x, state.player.y - 45, `LEVEL UP ${state.level}!`, '#ca8a04');
      net.send({ type: 'update_avatar', name: state.player.name, avatar: state.player.avatar, level: state.level });
    }
  }

  function mintAvt(baseAvt, reason) {
    const tk = getActiveTokenomics();
    const actual = T.mintActivityReward(tk, baseAvt, reason);
    if (actual > 0) {
      state.avt = Number((state.avt + actual).toFixed(4));
      state.stats.avtMinedByPlayer = Number((state.stats.avtMinedByPlayer + actual).toFixed(4));
      net.sendEconomy('mint_activity', { baseAvt, reason });
    }
    return actual;
  }

  function burnCoinFee(amount, reason) {
    const amt = Math.round(Math.max(0, amount));
    if (amt <= 0) return;
    const tk = getActiveTokenomics();
    T.burnCoin(tk, amt, reason);
    state.stats.burnedByPlayer += amt;
    net.sendEconomy('burn_coin', { amount: amt, reason });
  }

  function burnAvtFee(amount, reason) {
    const amt = Number(Math.max(0, amount).toFixed(4));
    if (amt <= 0) return;
    const tk = getActiveTokenomics();
    T.burnAvt(tk, amt, reason);
    net.sendEconomy('burn_avt', { amount: amt, reason });
  }

  function computeNetWorth() {
    const market = getActiveMarket();
    let total = state.coins;
    const avtPrice = market.assets.AVT?.price || 12.5;
    total += (state.avt + state.stakedAvt) * avtPrice;
    for (const [id, pos] of Object.entries(state.portfolio || {})) {
      const a = market.assets[id];
      if (a && pos.qty > 0) total += pos.qty * a.price;
    }
    for (const tpl of C.RWA_TEMPLATES) {
      total += (state.rwaHoldings[tpl.id] || 0) * tpl.mintCoinCost * 0.95;
    }
    return Math.round(total);
  }

  // ===== Network Client (100 người chơi) =====
  const net = window.AVT_NET.createNetworkClient({
    onStatus: (mode, online, max, text) => {
      netStatus = { mode, online, max, text };
      const dot = document.getElementById('netDot');
      dot.classList.toggle('online', mode === 'online');
      document.getElementById('netText').textContent = mode === 'online' ? `Online ${online}/${max}` : 'Offline';
      document.getElementById('chatOnline').textContent = String(online);
    },
    onWelcome: (msg) => {
      serverMarket = msg.market;
      serverTokenomics = msg.tokenomics;
      remotePlayers.clear();
      for (const p of msg.players || []) {
        if (p.id !== state.player.id) remotePlayers.set(p.id, { ...p, moving: false });
      }
      if (Array.isArray(msg.chatHistory)) {
        chatMessages = msg.chatHistory.map((m) => ({ ...m, sys: m.playerId === 'system' }));
        renderChat();
      }
      leaderboard = msg.leaderboard || [];
      updateHud();
    },
    onMarketTick: (msg) => {
      if (serverMarket && msg.market) {
        serverMarket.regime = msg.market.regime;
        serverMarket.fearGreed = msg.market.fearGreed;
        serverMarket.tickCount = msg.market.tickCount;
        if (msg.market.latestNews) {
          const exists = serverMarket.activeNews[0]?.ts === msg.market.latestNews.ts;
          if (!exists) {
            serverMarket.activeNews.unshift(msg.market.latestNews);
            if (serverMarket.activeNews.length > 18) serverMarket.activeNews.length = 18;
          }
        }
        for (const [id, snap] of Object.entries(msg.market.assets || {})) {
          const target = serverMarket.assets[id];
          if (!target) continue;
          target.price = snap.price;
          target.changePct = snap.changePct;
          target.high24 = snap.high24;
          target.low24 = snap.low24;
          target.volume = snap.volume;
          if (snap.lastCandle) {
            if (msg.newCandle) {
              target.candles.push(snap.lastCandle);
              if (target.candles.length > 80) target.candles.shift();
            } else if (target.candles.length > 0) {
              target.candles[target.candles.length - 1] = snap.lastCandle;
            }
          }
        }
      }
      if (msg.tokenomics) serverTokenomics = msg.tokenomics;
      if (activeModal === 'finance') refreshFinanceLive();
      if (activeModal === 'token') renderModalContent();
      updateHud();
    },
    onPlayerUpdate: (p, online) => {
      if (p.id !== state.player.id) {
        remotePlayers.set(p.id, { ...p, moving: false });
      }
      if (online) netStatus.online = online;
    },
    onPlayerMoved: (msg) => {
      const rp = remotePlayers.get(msg.id);
      if (rp) {
        rp.x = msg.x; rp.y = msg.y; rp.dir = msg.dir; rp.zone = msg.zone;
        rp.moving = true; rp.lastMoveAt = Date.now();
      }
    },
    onPlayerLeft: (id, online) => {
      remotePlayers.delete(id);
      if (online) netStatus.online = online;
    },
    onPlayerEmote: (id, emote) => {
      const rp = remotePlayers.get(id);
      if (rp) { rp.emote = emote; rp.emoteUntil = Date.now() + 2600; }
    },
    onChat: (m) => {
      chatMessages.push({ ...m, sys: m.playerId === 'system' });
      if (chatMessages.length > 50) chatMessages.shift();
      chatBubbles.set(m.playerId, { text: m.text, until: Date.now() + 5500 });
      renderChat();
    },
    onLeaderboard: (list) => {
      leaderboard = list || [];
      if (activeModal === 'leaderboard') renderModalContent();
    }
  });

  // ===== HUD & Chat =====
  function updateHud() {
    const tk = getActiveTokenomics();
    const summary = T.getSummary(tk);
    const market = getActiveMarket();

    document.getElementById('hudName').textContent = state.player.name;
    document.getElementById('hudLevel').textContent = state.level;
    document.getElementById('hudXpText').textContent = `${state.xp}/${state.xpNext} XP`;
    document.getElementById('hudCoins').textContent = fmt(state.coins);
    document.getElementById('hudAvt').textContent = fmtDec(state.avt, 2);
    document.getElementById('hudNetWorth').textContent = fmt(computeNetWorth());
    document.getElementById('hudMacro').textContent = `${summary.cpiIndex} · ${summary.inflationRatePct}%`;
    document.getElementById('hudAvatarDot').textContent =
      state.player.avatar.hat === 'crown' ? '👑' :
      state.player.avatar.hat === 'chef' ? '👨‍🍳' :
      state.player.avatar.hat === 'straw' ? '🧑‍🌾' : '🧑';

    const latestNews = market.activeNews?.[0];
    if (latestNews) {
      document.getElementById('newsText').textContent = latestNews.headline;
    }
  }

  function renderChat() {
    const box = document.getElementById('chatMessages');
    box.innerHTML = chatMessages.map((m) => `
      <div class="chat-msg ${m.sys ? 'sys' : ''}">
        <strong>${escapeHtml(m.name)}:</strong> ${escapeHtml(m.text)}
      </div>
    `).join('');
    box.scrollTop = box.scrollHeight;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ===== Nghiệp vụ Nông Trại =====
  function interactPlot(index) {
    const p = state.plots[index];
    if (!p) return;
    const tk = getActiveTokenomics();
    const params = T.computeAntiInflationParams(tk);
    const pr = world.getPlotRect(index);
    const fx = pr.x + pr.w / 2;
    const fy = pr.y;

    if (!p.unlocked) {
      const unlockCost = Math.round((800 + (index - 7) * 650) * params.seedPriceMultiplier);
      if (state.coins < unlockCost) {
        Audio.error();
        return toast(`Cần ${fmt(unlockCost)} Xu để mở ô đất này`, 'err');
      }
      state.coins -= unlockCost;
      burnCoinFee(unlockCost * 0.45, 'Phí mở rộng nông trại');
      p.unlocked = true;
      Audio.coin();
      toast(`Đã mở khóa ô đất #${index + 1}! (Đốt 45% phí chống lạm phát)`);
      world.addFloatingText(fx, fy, 'MỞ ĐẤT!', '#15803d');
      afterAction();
      return;
    }

    if (!p.cropId) {
      const crop = C.CROPS[state.selectedSeed] || C.CROPS.wheat;
      if (state.level < crop.levelReq) {
        Audio.error();
        return toast(`Cần đạt Lv.${crop.levelReq} để trồng ${crop.name}`, 'warn');
      }
      const cost = Math.round(crop.seedCost * params.seedPriceMultiplier);
      if (state.coins < cost) {
        Audio.error();
        return toast(`Không đủ ${fmt(cost)} Xu mua hạt giống ${crop.name}`, 'err');
      }
      state.coins -= cost;
      burnCoinFee(cost * 0.25, 'Mua hạt giống');
      const deedBonus = 1 - Math.min(0.45, (state.rwaHoldings.deed_farm || 0) * 0.08);
      p.cropId = crop.id;
      p.plantedAt = Date.now();
      p.durationMs = Math.round(crop.growSec * 1000 * deedBonus);
      p.watered = weather === 'rain';
      Audio.plant();
      world.addFloatingText(fx, fy, `-${fmt(cost)} Xu`, '#b45309');
      afterAction();
      return;
    }

    const crop = C.CROPS[p.cropId];
    const now = Date.now();
    const ready = now - p.plantedAt >= (p.durationMs || crop.growSec * 1000);
    if (!ready) {
      if (!p.watered) {
        p.watered = true;
        // Tưới nước rút ngắn 25% thời gian còn lại
        const remain = p.plantedAt + p.durationMs - now;
        p.durationMs -= Math.round(remain * 0.25);
        Audio.water();
        world.addFloatingText(fx, fy, '💧 Tưới nhanh -25%', '#0284c7');
        afterAction();
      } else {
        const leftSec = Math.ceil((p.plantedAt + p.durationMs - now) / 1000);
        toast(`${crop.name} còn ${leftSec}s nữa sẽ chín`, 'warn');
      }
      return;
    }

    // Thu hoạch
    state.inventory[crop.id] = (state.inventory[crop.id] || 0) + 1;
    state.stats.harvested += 1;
    const earnedAvt = mintAvt(crop.avtReward, `Thu hoạch ${crop.name}`);
    gainXp(crop.xp);
    p.cropId = null;
    p.watered = false;
    Audio.harvest();
    world.addFloatingText(fx, fy, `+1 ${crop.icon}  +${earnedAvt.toFixed(2)} AVT`, '#15803d');
    addLog(`Thu hoạch ${crop.name}: +1 kho, +${earnedAvt.toFixed(2)} AVT`);
    afterAction();
  }

  function harvestAll() {
    let count = 0;
    const now = Date.now();
    state.plots.forEach((p, idx) => {
      if (p.unlocked && p.cropId) {
        const crop = C.CROPS[p.cropId];
        if (now - p.plantedAt >= (p.durationMs || crop.growSec * 1000)) {
          interactPlot(idx);
          count += 1;
        }
      }
    });
    if (count === 0) toast('Chưa có cây nào chín để thu hoạch', 'warn');
    else toast(`Đã thu hoạch ${count} ô đất!`);
  }

  function plantAll() {
    let count = 0;
    state.plots.forEach((p, idx) => {
      if (p.unlocked && !p.cropId) {
        const crop = C.CROPS[state.selectedSeed];
        const params = T.computeAntiInflationParams(getActiveTokenomics());
        const cost = Math.round(crop.seedCost * params.seedPriceMultiplier);
        if (state.coins >= cost && state.level >= crop.levelReq) {
          interactPlot(idx);
          count += 1;
        }
      }
    });
    if (count > 0) toast(`Đã gieo ${count} ô ${C.CROPS[state.selectedSeed].name}!`);
    else toast('Không còn ô trống hoặc không đủ Xu/Level', 'warn');
  }

  function sellProduce(id) {
    const qty = state.inventory[id] || 0;
    if (qty <= 0) return;
    const def = C.CROPS[id] || C.FISH[id] || (id === 'egg' ? { name: 'Trứng gà', sellPrice: 110 } : id === 'milk' ? { name: 'Sữa tươi', sellPrice: 360 } : null);
    if (!def) return;
    const params = T.computeAntiInflationParams(getActiveTokenomics());
    const revenue = Math.round(qty * def.sellPrice * params.seedPriceMultiplier);
    state.inventory[id] = 0;
    state.coins += revenue;
    net.sendEconomy('coin_emission', { amount: revenue });
    Audio.coin();
    toast(`Đã bán ${qty} ${def.name} thu +${fmt(revenue)} Xu`);
    addLog(`Bán ${qty} ${def.name} → +${fmt(revenue)} Xu`);
    afterAction();
  }

  function buyAnimal(type) {
    const def = C.ANIMALS[type];
    if (!def) return;
    if (state.animals.length >= 6) return toast('Chuồng nuôi đã tối đa 6 con', 'warn');
    const params = T.computeAntiInflationParams(getActiveTokenomics());
    const cost = Math.round(def.cost * params.seedPriceMultiplier);
    if (state.coins < cost) return toast(`Cần ${fmt(cost)} Xu để mua ${def.name}`, 'err');
    state.coins -= cost;
    burnCoinFee(cost * 0.35, `Mua ${def.name}`);
    state.animals.push({ id: 'an_' + Date.now(), type, lastCollect: Date.now(), ready: false });
    Audio.coin();
    toast(`Đã mua 1 ${def.name}!`);
    afterAction();
  }

  function collectAnimals() {
    let n = 0;
    const now = Date.now();
    for (const a of state.animals) {
      const def = C.ANIMALS[a.type];
      if (a.ready || now - a.lastCollect >= def.produceSec * 1000) {
        state.inventory[def.produceId] = (state.inventory[def.produceId] || 0) + 1;
        a.lastCollect = now;
        a.ready = false;
        mintAvt(def.avtReward, `Thu hoạch ${def.produceName}`);
        gainXp(def.xp);
        n += 1;
      }
    }
    if (n > 0) { Audio.harvest(); toast(`Đã thu hoạch ${n} sản phẩm chăn nuôi!`); }
    else toast('Vật nuôi chưa sẵn sàng cho sản phẩm', 'warn');
    afterAction();
  }

  // ===== Nghiệp vụ Quán Ăn =====
  function cookRecipe(recipeId) {
    const rec = C.RECIPES[recipeId];
    if (!rec) return;
    const maxSlots = state.restaurant.tables + 1;
    if (state.restaurant.cooking.length >= maxSlots) {
      return toast(`Bếp đang đầy (${maxSlots} món). Nâng cấp bàn ăn để nấu thêm!`, 'warn');
    }
    for (const [ing, need] of Object.entries(rec.ingredients)) {
      if ((state.inventory[ing] || 0) < need) {
        Audio.error();
        return toast(`Thiếu nguyên liệu ${ing} (cần ${need})`, 'err');
      }
    }
    for (const [ing, need] of Object.entries(rec.ingredients)) {
      state.inventory[ing] -= need;
    }
    const speedBonus = 1 - Math.min(0.45, (state.restaurant.level - 1) * 0.08);
    state.restaurant.cooking.push({
      id: 'ck_' + Date.now() + Math.random().toString(36).slice(2, 5),
      recipeId,
      startedAt: Date.now(),
      durationMs: Math.round(rec.cookSec * 1000 * speedBonus)
    });
    Audio.cook();
    toast(`Đang chế biến ${rec.name}...`);
    afterAction();
  }

  function upgradeRestaurant() {
    const params = T.computeAntiInflationParams(getActiveTokenomics());
    const cost = Math.round((2200 * Math.pow(1.65, state.restaurant.level - 1)) * params.seedPriceMultiplier);
    if (state.coins < cost) return toast(`Cần ${fmt(cost)} Xu để nâng cấp quán`, 'err');
    state.coins -= cost;
    burnCoinFee(cost * 0.5, 'Phí nâng cấp quán ăn');
    state.restaurant.level += 1;
    state.restaurant.tables = Math.min(8, state.restaurant.tables + 1);
    Audio.win();
    toast(`Nâng cấp Quán ăn lên Lv.${state.restaurant.level}! (+1 bàn ăn & tăng tốc nấu)`);
    afterAction();
  }

  function hireChef() {
    if (state.restaurant.hasChef) return toast('Bạn đã có đầu bếp tự động!');
    const cost = 4500;
    if (state.coins < cost) return toast(`Cần ${fmt(cost)} Xu để thuê đầu bếp tự động`, 'err');
    state.coins -= cost;
    burnCoinFee(cost * 0.3, 'Hợp đồng đầu bếp');
    state.restaurant.hasChef = true;
    Audio.win();
    toast('Đã thuê Đầu bếp tự động! Quán ăn sẽ tự kiếm tiền kể cả khi Offline.');
    afterAction();
  }

  // ===== Nghiệp vụ Đầu tư Chứng khoán / Coin / Vàng =====
  function executeTrade(side, amountCoins) {
    const market = getActiveMarket();
    const tk = getActiveTokenomics();
    const params = T.computeAntiInflationParams(tk);
    const asset = market.assets[selectedAssetId];
    if (!asset) return;

    const val = Number(amountCoins);
    if (!Number.isFinite(val) || val <= 0) return toast('Nhập số Xu hợp lệ', 'err');

    const feeRate = params.dynamicTradeFee;
    const fee = Math.round(val * feeRate);
    const burnAmt = Math.round(fee * params.dynamicBurnShare);

    if (side === 'buy') {
      const totalCost = val + fee;
      if (state.coins < totalCost) {
        Audio.error();
        return toast(`Cần ${fmt(totalCost)} Xu (gồm phí ${fmt(fee)} Xu)`, 'err');
      }
      const qty = val / asset.price;
      state.coins -= totalCost;
      if (selectedAssetId === 'AVT') {
        state.avt = Number((state.avt + qty).toFixed(4));
      } else {
        const cur = state.portfolio[selectedAssetId] || { qty: 0, avgPrice: asset.price };
        const newQty = cur.qty + qty;
        cur.avgPrice = ((cur.qty * cur.avgPrice) + val) / newQty;
        cur.qty = newQty;
        state.portfolio[selectedAssetId] = cur;
      }
      M.applyOrderImpact(market, selectedAssetId, 'buy', val);
      burnCoinFee(burnAmt, `Phí mua ${asset.id}`);
      net.sendEconomy('trade', { assetId: selectedAssetId, side: 'buy', notional: val, burnFeeCoin: burnAmt });
      state.stats.trades += 1;
      gainXp(6);
      Audio.trade();
      toast(`Mua ${fmtDec(qty, asset.basePrice >= 100 ? 4 : 2)} ${asset.id} (đốt ${fmt(burnAmt)} Xu phí)`);
      addLog(`Mua ${asset.id} trị giá ${fmt(val)} Xu @ ${fmtPrice(asset.price, asset.basePrice)}`);
    } else {
      const qtyToSell = val / asset.price;
      if (selectedAssetId === 'AVT') {
        if (state.avt < qtyToSell - 1e-6) {
          Audio.error();
          return toast(`Bạn chỉ có ${fmtDec(state.avt, 2)} AVT`, 'err');
        }
        const actualQty = Math.min(state.avt, qtyToSell);
        const gross = actualQty * asset.price;
        const f = Math.round(gross * feeRate);
        const b = Math.round(f * params.dynamicBurnShare);
        state.avt = Number(Math.max(0, state.avt - actualQty).toFixed(4));
        state.coins += Math.max(0, Math.round(gross - f));
        burnCoinFee(b, 'Phí bán AVT');
        net.sendEconomy('trade', { assetId: 'AVT', side: 'sell', notional: gross, burnFeeCoin: b });
        Audio.trade();
        toast(`Bán ${fmtDec(actualQty, 2)} AVT thu +${fmt(gross - f)} Xu`);
      } else {
        const cur = state.portfolio[selectedAssetId];
        if (!cur || cur.qty <= 0) return toast(`Bạn chưa nắm giữ ${asset.id}`, 'err');
        const actualQty = Math.min(cur.qty, qtyToSell);
        const gross = actualQty * asset.price;
        const f = Math.round(gross * feeRate);
        const b = Math.round(f * params.dynamicBurnShare);
        cur.qty = Math.max(0, cur.qty - actualQty);
        if (cur.qty < 1e-7) delete state.portfolio[selectedAssetId];
        state.coins += Math.max(0, Math.round(gross - f));
        M.applyOrderImpact(market, selectedAssetId, 'sell', gross);
        burnCoinFee(b, `Phí bán ${asset.id}`);
        net.sendEconomy('trade', { assetId: selectedAssetId, side: 'sell', notional: gross, burnFeeCoin: b });
        Audio.trade();
        toast(`Bán ${fmtDec(actualQty, 4)} ${asset.id} thu +${fmt(gross - f)} Xu`);
      }
      state.stats.trades += 1;
      gainXp(5);
    }
    afterAction();
  }

  // ===== Nghiệp vụ Token Hóa & Staking =====
  function stakeAvt(amt) {
    const val = Number(amt);
    if (!Number.isFinite(val) || val <= 0 || state.avt < val) return toast('Số lượng AVT stake không hợp lệ', 'err');
    state.avt = Number((state.avt - val).toFixed(4));
    state.stakedAvt = Number((state.stakedAvt + val).toFixed(4));
    getActiveTokenomics().totalStaked += val;
    net.sendEconomy('stake_delta', { delta: val });
    Audio.coin();
    toast(`Đã khóa ${fmtDec(val, 2)} AVT vào Staking Vault để hưởng lãi suất thực!`);
    afterAction();
  }

  function unstakeAvt(amt) {
    const val = Number(amt);
    if (!Number.isFinite(val) || val <= 0 || state.stakedAvt < val) return toast('Số lượng rút không hợp lệ', 'err');
    state.stakedAvt = Number((state.stakedAvt - val).toFixed(4));
    state.avt = Number((state.avt + val).toFixed(4));
    getActiveTokenomics().totalStaked = Math.max(0, getActiveTokenomics().totalStaked - val);
    net.sendEconomy('stake_delta', { delta: -val });
    Audio.coin();
    toast(`Đã rút ${fmtDec(val, 2)} AVT về ví!`);
    afterAction();
  }

  function manualBurnAvt(amt) {
    const val = Number(amt);
    if (!Number.isFinite(val) || val <= 0 || state.avt < val) return toast('Không đủ AVT để đốt', 'err');
    state.avt = Number((state.avt - val).toFixed(4));
    burnAvtFee(val, `${state.player.name} đốt đóng góp giảm lạm phát`);
    state.restaurant.reputation += Math.max(1, Math.round(val / 5));
    gainXp(Math.max(5, Math.round(val * 0.8)));
    Audio.burn();
    toast(`🔥 Đã đốt vĩnh viễn ${fmtDec(val, 2)} AVT! Danh tiếng & XP tăng lên.`);
    afterAction();
  }

  function mintRwa(templateId) {
    const tpl = C.RWA_TEMPLATES.find((x) => x.id === templateId);
    if (!tpl) return;
    const tk = getActiveTokenomics();
    const quote = T.getRwaMintQuote(tk, tpl);
    if (quote.remaining <= 0) return toast(`${tpl.symbol} đã đúc hết giới hạn!`, 'err');
    if (state.coins < quote.coinCost || state.avt < quote.avtCost) {
      Audio.error();
      return toast(`Cần ${fmt(quote.coinCost)} Xu & ${quote.avtCost} AVT để token hóa`, 'err');
    }
    state.coins -= quote.coinCost;
    state.avt = Number((state.avt - quote.avtCost).toFixed(4));
    burnCoinFee(quote.burnCoinAmt, `Token hóa ${tpl.symbol}`);
    burnAvtFee(quote.burnAvtAmt, `Phí đúc ${tpl.symbol}`);
    state.rwaHoldings[tpl.id] = (state.rwaHoldings[tpl.id] || 0) + 1;
    if (!tk.rwaMinted) tk.rwaMinted = {};
    tk.rwaMinted[tpl.id] = (tk.rwaMinted[tpl.id] || 0) + 1;
    net.sendEconomy('rwa_mint', { templateId: tpl.id });
    gainXp(65);
    Audio.win();
    toast(`📜 Token hóa thành công +1 ${tpl.symbol}! Nhận cổ tức tự động mỗi chu kỳ.`);
    addLog(`Mint thành công 1 ${tpl.name} (${tpl.symbol})`);
    afterAction();
  }

  // ===== Khu Giải Trí Mini-Games =====
  function spinLuckyWheel() {
    if (wheelSpinning) return;
    const ticket = 200;
    if (state.coins < ticket) {
      Audio.error();
      return toast(`Cần ${ticket} Xu mua vé quay`, 'err');
    }
    state.coins -= ticket;
    burnCoinFee(Math.round(ticket * 0.5), 'Vé Vòng quay may mắn');
    wheelSpinning = true;
    const extra = 5 * Math.PI * 2 + Math.random() * Math.PI * 2;
    const startAng = wheelAngle;
    const startT = performance.now();
    const dur = 2400;

    function anim(now) {
      const p = Math.min(1, (now - startT) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      wheelAngle = startAng + extra * ease;
      const wc = document.getElementById('wheelCanvas');
      if (wc) Mini.drawWheel(wc, wheelAngle);
      if (p < 1) {
        requestAnimationFrame(anim);
      } else {
        wheelSpinning = false;
        const norm = (((-Math.PI / 2 - wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / ((Math.PI * 2) / Mini.WHEEL_SLICES.length));
        const prize = Mini.WHEEL_SLICES[idx];
        if (prize.reward.coins) state.coins += prize.reward.coins;
        if (prize.reward.avt) state.avt = Number((state.avt + prize.reward.avt).toFixed(4));
        if (prize.reward.xp) gainXp(prize.reward.xp);
        if (prize.reward.burnNote) {
          burnCoinFee(20, 'Hố đen đốt coin may mắn');
          toast('🔥 Ô Đốt chống lạm phát! 20 Xu được thiêu hủy cho cộng đồng.', 'warn');
        } else {
          Audio.win();
          toast(`🎡 Trúng giải: ${prize.label}!`);
        }
        afterAction();
      }
    }
    requestAnimationFrame(anim);
  }

  function startFishingLoop() {
    if (fishRunning) return;
    fishRunning = true;
    const step = () => {
      if (!fishRunning) return;
      fishPos += fishDir * 2.2;
      if (fishPos >= 97) { fishPos = 97; fishDir = -1; }
      if (fishPos <= 3) { fishPos = 3; fishDir = 1; }
      const needle = document.getElementById('fishNeedle');
      if (needle) needle.style.left = `${fishPos}%`;
      fishRaf = requestAnimationFrame(step);
    };
    fishRaf = requestAnimationFrame(step);
  }

  function pullFishingRod() {
    if (!fishRunning) {
      startFishingLoop();
      const btn = document.getElementById('btnFishAction');
      if (btn) btn.textContent = '🎣 GIẬT CẦN NGAY!';
      return;
    }
    fishRunning = false;
    cancelAnimationFrame(fishRaf);
    const fee = 30;
    if (state.coins >= fee) {
      state.coins -= fee;
      burnCoinFee(fee, 'Mồi câu hồ giải trí');
    }
    const accuracy = Math.max(0, 1 - Math.abs(fishPos - 50) / 50);
    const fish = Mini.pickFish(C.FISH, accuracy);
    state.inventory[fish.id] = (state.inventory[fish.id] || 0) + 1;
    state.stats.fishCaught += 1;
    const avt = mintAvt(fish.rarity === 'Cực hiếm' ? 4.5 : fish.rarity === 'Hiếm' ? 2.1 : 0.7, `Câu được ${fish.name}`);
    gainXp(fish.xp);
    Audio.splash();
    toast(`${fish.icon} Câu được ${fish.name} (${fish.rarity})! +${avt.toFixed(2)} AVT`);
    afterAction();
  }

  function playHiLo(choice, bet) {
    const val = Math.round(Number(bet));
    if (!Number.isFinite(val) || val < 50) return toast('Cược tối thiểu 50 Xu', 'err');
    if (state.coins < val) return toast('Không đủ Xu', 'err');
    const roll = 1 + Math.floor(Math.random() * 100);
    const win = (choice === 'high' && roll > 52) || (choice === 'low' && roll < 49);
    const houseEdgeBurn = Math.round(val * 0.04);
    if (win) {
      const profit = Math.round(val * 0.96);
      state.coins += profit;
      burnCoinFee(houseEdgeBurn, 'Phí bàn Đoán xu');
      lastHiloResult = { roll, win: true, text: `Số ${roll} — THẮNG +${fmt(profit)} Xu!` };
      Audio.win();
    } else {
      state.coins -= val;
      burnCoinFee(Math.round(val * 0.65), 'Thuế đốt thua Đoán xu');
      lastHiloResult = { roll, win: false, text: `Số ${roll} — Thua -${fmt(val)} Xu (65% được đốt chống lạm phát)` };
      Audio.error();
    }
    afterAction();
  }

  // ===== Render Modals =====
  function openModal(id) {
    activeModal = id;
    fishRunning = false;
    cancelAnimationFrame(fishRaf);
    modalBackdrop.classList.remove('hidden');
    document.querySelectorAll('.dock-btn[data-open]').forEach((b) => b.classList.toggle('active', b.dataset.open === id));
    renderModalContent();
  }

  function closeModal() {
    activeModal = null;
    fishRunning = false;
    cancelAnimationFrame(fishRaf);
    modalBackdrop.classList.add('hidden');
    document.querySelectorAll('.dock-btn[data-open]').forEach((b) => b.classList.remove('active'));
  }

  function afterAction() {
    updateHud();
    S.saveGame(state);
    if (activeModal) renderModalContent();
  }

  function renderModalContent() {
    if (!activeModal) return;
    const tk = getActiveTokenomics();
    const summary = T.getSummary(tk);
    const params = T.computeAntiInflationParams(tk);
    const market = getActiveMarket();

    if (activeModal === 'farm') {
      modalTitle.textContent = '🌾 Nông Trại Avatar';
      const now = Date.now();
      const seedBtns = Object.values(C.CROPS).map((c) => {
        const price = Math.round(c.seedCost * params.seedPriceMultiplier);
        const locked = state.level < c.levelReq;
        return `<button class="btn btn-sm ${state.selectedSeed === c.id ? 'btn-primary' : ''}" data-seed="${c.id}" ${locked ? 'disabled' : ''}>
          ${c.icon} ${c.name} (${fmt(price)} Xu${locked ? ` · Lv.${c.levelReq}` : ''})
        </button>`;
      }).join('');

      const plotCards = state.plots.map((p, idx) => {
        if (!p.unlocked) {
          const cost = Math.round((800 + (idx - 7) * 650) * params.seedPriceMultiplier);
          return `<div class="plot-card locked" data-plot="${idx}"><span class="big">🔒</span><strong>Ô #${idx + 1}</strong><div><small>${fmt(cost)} Xu</small></div></div>`;
        }
        if (!p.cropId) {
          return `<div class="plot-card" data-plot="${idx}"><span class="big">🟫</span><strong>Trống</strong><div><small>Click gieo hạt</small></div></div>`;
        }
        const crop = C.CROPS[p.cropId];
        const left = Math.max(0, Math.ceil((p.plantedAt + (p.durationMs || crop.growSec * 1000) - now) / 1000));
        const pct = Math.min(100, Math.round(((now - p.plantedAt) / (p.durationMs || crop.growSec * 1000)) * 100));
        return `<div class="plot-card ${left === 0 ? 'ready' : ''}" data-plot="${idx}">
          <span class="big">${left === 0 ? crop.icon : pct < 40 ? '🌱' : '🌿'}</span>
          <strong>${crop.name}</strong>
          <div><small>${left === 0 ? '✨ Thu hoạch!' : `${left}s${p.watered ? ' 💧' : ''}`}</small></div>
        </div>`;
      }).join('');

      const invRows = Object.entries(state.inventory)
        .filter(([, q]) => q > 0)
        .map(([id, q]) => {
          const def = C.CROPS[id] || C.FISH[id] || (id === 'egg' ? { icon: '🥚', name: 'Trứng gà', sellPrice: 110 } : { icon: '🥛', name: 'Sữa tươi', sellPrice: 360 });
          return `<button class="btn btn-sm" data-sell="${id}">${def.icon} ${def.name}: <strong>${q}</strong> (Bán)</button>`;
        }).join('') || '<small class="text-muted">Kho đang trống.</small>';

      modalBody.innerHTML = `
        <div class="row between">
          <div class="row">
            <button class="btn btn-primary" id="btnHarvestAll">✨ Thu hoạch tất cả</button>
            <button class="btn btn-amber" id="btnPlantAll">🌱 Gieo kín ô trống</button>
          </div>
          <span class="badge badge-amber">Giá giống CPI x${params.seedPriceMultiplier} · Độ khó AVT x${summary.difficulty}</span>
        </div>
        <div class="panel-box">
          <h3>Chọn hạt giống</h3>
          <div class="row">${seedBtns}</div>
        </div>
        <div class="farm-plots-grid">${plotCards}</div>
        <div class="grid-2">
          <div class="panel-box">
            <h3>🐄 Chăn nuôi (${state.animals.length}/6)</h3>
            <div class="row" style="margin-bottom:8px;">
              <button class="btn btn-sm" data-buy-animal="chicken">🐔 Mua Gà (${fmt(C.ANIMALS.chicken.cost * params.seedPriceMultiplier)} Xu)</button>
              <button class="btn btn-sm" data-buy-animal="cow">🐄 Mua Bò (${fmt(C.ANIMALS.cow.cost * params.seedPriceMultiplier)} Xu)</button>
              <button class="btn btn-sm btn-primary" id="btnCollectAnimals">Thu hoạch</button>
            </div>
            <div>${state.animals.map((a) => `${C.ANIMALS[a.type].icon}${a.ready ? '✨' : ''}`).join(' ') || 'Chưa có vật nuôi'}</div>
          </div>
          <div class="panel-box">
            <h3>🎒 Kho nông sản & cá (Click để bán)</h3>
            <div class="row">${invRows}</div>
          </div>
        </div>
      `;

      modalBody.querySelectorAll('[data-seed]').forEach((b) => b.onclick = () => { state.selectedSeed = b.dataset.seed; renderModalContent(); });
      modalBody.querySelectorAll('[data-plot]').forEach((c) => c.onclick = () => interactPlot(Number(c.dataset.plot)));
      modalBody.querySelectorAll('[data-sell]').forEach((b) => b.onclick = () => sellProduce(b.dataset.sell));
      modalBody.querySelectorAll('[data-buy-animal]').forEach((b) => b.onclick = () => buyAnimal(b.dataset.buyAnimal));
      document.getElementById('btnHarvestAll').onclick = harvestAll;
      document.getElementById('btnPlantAll').onclick = plantAll;
      document.getElementById('btnCollectAnimals').onclick = collectAnimals;
      return;
    }

    if (activeModal === 'restaurant') {
      modalTitle.textContent = '🍜 Quán Ăn Phố Cổ';
      const now = Date.now();
      const upgCost = Math.round((2200 * Math.pow(1.65, state.restaurant.level - 1)) * params.seedPriceMultiplier);
      const recipesHtml = Object.values(C.RECIPES).map((r) => {
        const ings = Object.entries(r.ingredients).map(([ing, need]) => {
          const have = state.inventory[ing] || 0;
          return `<span class="badge ${have >= need ? 'badge-green' : 'badge-red'}">${ing}: ${have}/${need}</span>`;
        }).join(' ');
        const can = Object.entries(r.ingredients).every(([ing, need]) => (state.inventory[ing] || 0) >= need);
        return `<div class="panel-box">
          <div class="row between">
            <strong>${r.icon} ${r.name}</strong>
            <span class="mono" style="color:var(--green);font-weight:700;">+${fmt(r.price)} Xu</span>
          </div>
          <div class="row" style="margin:6px 0;">${ings}</div>
          <div class="row between">
            <small>⏱ ${r.cookSec}s · +${r.rep} ⭐ · +${(r.avtReward / summary.difficulty).toFixed(2)} AVT</small>
            <button class="btn btn-sm btn-primary" data-cook="${r.id}" ${can ? '' : 'disabled'}>Nấu bán</button>
          </div>
        </div>`;
      }).join('');

      const cookingHtml = state.restaurant.cooking.map((ck) => {
        const rec = C.RECIPES[ck.recipeId];
        const pct = Math.min(100, Math.round(((now - ck.startedAt) / ck.durationMs) * 100));
        return `<div style="margin-bottom:6px;">
          <div class="row between"><small>${rec.icon} ${rec.name}</small><small class="mono">${pct}%</small></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('') || '<small>Bếp đang rảnh — hãy chọn món để chế biến từ nông sản!</small>';

      modalBody.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><div class="label">Cấp quán</div><div class="value">Lv.${state.restaurant.level}</div></div>
          <div class="kpi"><div class="label">Số bàn / Slot</div><div class="value">${state.restaurant.tables} / ${state.restaurant.tables + 1}</div></div>
          <div class="kpi"><div class="label">Danh tiếng</div><div class="value">${state.restaurant.reputation} ⭐</div></div>
          <div class="kpi"><div class="label">Tổng doanh thu</div><div class="value">${fmt(state.restaurant.totalRevenue)}</div></div>
        </div>
        <div class="row">
          <button class="btn btn-amber" id="btnUpgRest">⬆️ Nâng cấp quán (${fmt(upgCost)} Xu)</button>
          <button class="btn ${state.restaurant.hasChef ? 'btn-primary' : 'btn-blue'}" id="btnHireChef" ${state.restaurant.hasChef ? 'disabled' : ''}>
            ${state.restaurant.hasChef ? '👨‍🍳 Đã có Đầu bếp tự động' : '👨‍🍳 Thuê Đầu bếp tự động (4,500 Xu)'}
          </button>
        </div>
        <div class="panel-box"><h3>🔥 Bếp đang hoạt động</h3>${cookingHtml}</div>
        <div class="grid-2">${recipesHtml}</div>
      `;
      modalBody.querySelectorAll('[data-cook]').forEach((b) => b.onclick = () => cookRecipe(b.dataset.cook));
      document.getElementById('btnUpgRest').onclick = upgradeRestaurant;
      document.getElementById('btnHireChef').onclick = hireChef;
      return;
    }

    if (activeModal === 'finance') {
      modalTitle.textContent = '📈 Trung Tâm Tài Chính — Chứng Khoán · Coin · Vàng';
      const regime = M.getRegimeLabel(market.regime);
      const filtered = Object.values(market.assets).filter((a) => marketFilter === 'all' || a.type === marketFilter);
      const sel = market.assets[selectedAssetId] || filtered[0];
      selectedAssetId = sel.id;
      const myQty = sel.id === 'AVT' ? state.avt : (state.portfolio[sel.id]?.qty || 0);
      const myAvg = sel.id === 'AVT' ? sel.basePrice : (state.portfolio[sel.id]?.avgPrice || sel.price);
      const pnlPct = myQty > 0 ? (((sel.price - myAvg) / Math.max(0.0001, myAvg)) * 100).toFixed(2) : '0.00';

      modalBody.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><div class="label">Chu kỳ thị trường</div><div class="value" style="font-size:13.5px;color:${regime.color}">${regime.text}</div></div>
          <div class="kpi"><div class="label">Tham lam & Sợ hãi</div><div class="value">${market.fearGreed}/100</div><div class="sub">${M.getFearGreedLabel(market.fearGreed)}</div></div>
          <div class="kpi"><div class="label">Lãi suất NH TW</div><div class="value">${summary.interestRatePct}%</div><div class="sub">Lạm phát: ${summary.inflationRatePct}%</div></div>
          <div class="kpi"><div class="label">Phí giao dịch động</div><div class="value">${summary.tradeFeePct}%</div><div class="sub">Đốt ${summary.burnSharePct}% phí</div></div>
        </div>
        <div class="tab-bar">
          <button class="tab-btn ${marketFilter === 'all' ? 'active' : ''}" data-mfilter="all">Tất cả (12)</button>
          <button class="tab-btn ${marketFilter === 'stock' ? 'active' : ''}" data-mfilter="stock">Chứng khoán</button>
          <button class="tab-btn ${marketFilter === 'crypto' ? 'active' : ''}" data-mfilter="crypto">Coin / Crypto</button>
          <button class="tab-btn ${marketFilter === 'gold' ? 'active' : ''}" data-mfilter="gold">Vàng 9999</button>
        </div>
        <div class="finance-grid">
          <div class="asset-list" id="assetList">
            ${filtered.map((a) => `
              <div class="asset-item ${a.id === sel.id ? 'active' : ''}" data-asset="${a.id}">
                <div><strong>${a.id}</strong><small>${a.name}</small></div>
                <div style="text-align:right;" class="mono">
                  <div><strong>${fmtPrice(a.price, a.basePrice)}</strong></div>
                  <small class="${a.changePct >= 0 ? 'text-up' : 'text-dn'}">${a.changePct >= 0 ? '+' : ''}${a.changePct}%</small>
                </div>
              </div>
            `).join('')}
          </div>
          <div class="panel-box">
            <div class="row between" style="margin-bottom:8px;">
              <div>
                <h3 style="margin:0;font-size:16px;">${sel.id} — ${sel.name}</h3>
                <small>${sel.sector} · H24: ${sel.high24} · L24: ${sel.low24}</small>
              </div>
              <div style="text-align:right;" class="mono">
                <strong style="font-size:20px;" id="selAssetPrice">${fmtPrice(sel.price, sel.basePrice)}</strong>
                <div class="${sel.changePct >= 0 ? 'text-up' : 'text-dn'}" id="selAssetChange">${sel.changePct >= 0 ? '+' : ''}${sel.changePct}%</div>
              </div>
            </div>
            <div class="chart-wrap"><canvas id="marketChart"></canvas></div>
            <div class="row between" style="margin-top:10px;">
              <div class="row">
                <input type="number" id="tradeAmount" class="input-num" value="500" min="50" step="50" style="width:120px;" />
                <button class="btn btn-sm" data-quick-amt="500">500</button>
                <button class="btn btn-sm" data-quick-amt="2000">2,000</button>
                <button class="btn btn-sm" data-quick-amt="5000">5,000</button>
              </div>
              <div class="row">
                <button class="btn btn-primary" id="btnBuyAsset">MUA ${sel.id}</button>
                <button class="btn btn-danger" id="btnSellAsset">BÁN ${sel.id}</button>
              </div>
            </div>
            <div style="margin-top:8px;font-size:12px;">
              Đang nắm giữ: <strong class="mono">${fmtDec(myQty, sel.basePrice >= 100 ? 4 : 2)} ${sel.id}</strong>
              · Giá trị: <strong class="mono">${fmt(myQty * sel.price)} Xu</strong>
              ${myQty > 0 && sel.id !== 'AVT' ? `· Lãi/Lỗ: <strong class="${Number(pnlPct) >= 0 ? 'text-up' : 'text-dn'}">${pnlPct}%</strong>` : ''}
            </div>
          </div>
        </div>
      `;

      modalBody.querySelectorAll('[data-mfilter]').forEach((b) => b.onclick = () => { marketFilter = b.dataset.mfilter; renderModalContent(); });
      modalBody.querySelectorAll('[data-asset]').forEach((el) => el.onclick = () => { selectedAssetId = el.dataset.asset; renderModalContent(); });
      modalBody.querySelectorAll('[data-quick-amt]').forEach((b) => b.onclick = () => { document.getElementById('tradeAmount').value = b.dataset.quickAmt; });
      document.getElementById('btnBuyAsset').onclick = () => executeTrade('buy', document.getElementById('tradeAmount').value);
      document.getElementById('btnSellAsset').onclick = () => executeTrade('sell', document.getElementById('tradeAmount').value);

      const mc = document.getElementById('marketChart');
      Chart.drawCandlestickChart(mc, sel, chartHoverIdx);
      mc.onmousemove = (e) => {
        const rect = mc.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const candles = sel.candles.slice(-55);
        const idx = Math.floor(((x - 10) / (rect.width - 74)) * candles.length);
        chartHoverIdx = Math.max(0, Math.min(candles.length - 1, idx));
        Chart.drawCandlestickChart(mc, sel, chartHoverIdx);
      };
      mc.onmouseleave = () => { chartHoverIdx = -1; Chart.drawCandlestickChart(mc, sel, -1); };
      return;
    }

    if (activeModal === 'token') {
      modalTitle.textContent = '🪙 Tháp Token Hóa — Tổng Cung 1 Tỷ AVT & Chống Lạm Phát';
      const rwaHtml = C.RWA_TEMPLATES.map((tpl) => {
        const q = T.getRwaMintQuote(tk, tpl);
        const own = state.rwaHoldings[tpl.id] || 0;
        return `<div class="panel-box">
          <div class="row between">
            <strong>${tpl.icon} ${tpl.name} (${tpl.symbol})</strong>
            <span class="badge badge-blue">Sở hữu: ${own}</span>
          </div>
          <p style="font-size:12px;color:var(--ink-muted);margin:6px 0;">${tpl.desc}</p>
          <div style="font-size:11.5px;margin-bottom:8px;">
            Còn lại: <strong>${fmt(q.remaining)}/${fmt(tpl.maxSupply)}</strong> · Cổ tức: <strong>+${tpl.dividendPerCycle} Xu & +${tpl.avtDividend} AVT/chu kỳ</strong>
          </div>
          <div class="row between">
            <small class="mono">Chi phí: ${fmt(q.coinCost)} Xu + ${q.avtCost} AVT (Đốt ${fmt(q.burnCoinAmt)} Xu)</small>
            <button class="btn btn-sm btn-amber" data-mint-rwa="${tpl.id}">Token hóa</button>
          </div>
        </div>`;
      }).join('');

      const burns = (summary.burnHistory || []).slice(0, 6).map((b) =>
        `<div class="row between" style="font-size:11.5px;padding:3px 0;border-bottom:1px dashed var(--border);">
          <span>🔥 ${escapeHtml(b.reason)}</span>
          <strong class="mono text-dn">-${fmt(b.amount)} ${b.type}</strong>
        </div>`
      ).join('') || '<small>Chưa có giao dịch đốt.</small>';

      modalBody.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><div class="label">Cung tối đa cố định</div><div class="value" style="font-size:15px;">1,000,000,000</div><div class="sub">Đã phát hành: ${summary.mintProgressPct}%</div></div>
          <div class="kpi"><div class="label">Epoch / Độ khó</div><div class="value">E${summary.epoch} · x${summary.difficulty}</div><div class="sub">Hệ số thưởng: ${(summary.rewardMultiplier * 100).toFixed(1)}%</div></div>
          <div class="kpi"><div class="label">Tổng AVT đã đốt</div><div class="value text-dn">${fmt(summary.totalBurned)}</div><div class="sub">Xu đã đốt: ${fmt(summary.coinBurned)}</div></div>
          <div class="kpi"><div class="label">Staking Vault APR</div><div class="value text-up">${summary.stakingAprPct}%</div><div class="sub">Đang khóa: ${fmt(summary.totalStaked)}</div></div>
        </div>
        <div class="panel-box">
          <div class="row between" style="margin-bottom:6px;">
            <strong>Tiến độ phát hành tổng cung 1 tỷ AVT</strong>
            <span class="mono">${fmt(summary.totalMinted)} / 1,000,000,000 AVT</span>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${summary.mintProgressPct}%"></div></div>
          <div class="row" style="margin-top:8px;font-size:11.5px;">
            <span class="badge badge-green">Khai thác 50%</span>
            <span class="badge badge-blue">Staking 20%</span>
            <span class="badge badge-amber">Thanh khoản 15%</span>
            <span class="badge badge-amber">Bình ổn 10%</span>
            <span class="badge badge-red">Team 5%</span>
          </div>
        </div>
        <div class="grid-2">
          <div class="panel-box">
            <h3>🔒 Staking Vault (Giảm cung lưu thông)</h3>
            <p style="font-size:12px;margin:0 0 8px;">Đang Stake: <strong class="mono">${fmtDec(state.stakedAvt, 2)} AVT</strong> · Ví khả dụng: <strong class="mono">${fmtDec(state.avt, 2)} AVT</strong></p>
            <div class="row">
              <input id="stakeAmt" type="number" class="input-num" value="25" min="1" style="width:100px;" />
              <button class="btn btn-sm btn-primary" id="btnStake">Khóa Stake</button>
              <button class="btn btn-sm" id="btnUnstake">Rút về ví</button>
              <button class="btn btn-sm btn-danger" id="btnBurnAvt">🔥 Đốt AVT</button>
            </div>
          </div>
          <div class="panel-box">
            <h3>🔥 Lò đốt chống lạm phát gần đây</h3>
            ${burns}
          </div>
        </div>
        <h3 style="margin:2px 0 -4px;">📜 Token Hóa Tài Sản Trong Game (RWA)</h3>
        <div class="grid-2">${rwaHtml}</div>
      `;

      document.getElementById('btnStake').onclick = () => stakeAvt(document.getElementById('stakeAmt').value);
      document.getElementById('btnUnstake').onclick = () => unstakeAvt(document.getElementById('stakeAmt').value);
      document.getElementById('btnBurnAvt').onclick = () => manualBurnAvt(document.getElementById('stakeAmt').value);
      modalBody.querySelectorAll('[data-mint-rwa]').forEach((b) => b.onclick = () => mintRwa(b.dataset.mintRwa));
      return;
    }

    if (activeModal === 'entertainment') {
      modalTitle.textContent = '🎡 Khu Giải Trí & Hồ Câu Cá';
      let content = '';
      if (entTab === 'wheel') {
        content = `
          <div class="panel-box" style="text-align:center;">
            <canvas id="wheelCanvas" width="280" height="280" style="max-width:100%;"></canvas>
            <div style="margin-top:10px;">
              <button class="btn btn-amber" id="btnSpinWheel" ${wheelSpinning ? 'disabled' : ''}>🎡 Quay ngay (200 Xu · Đốt 50% chống lạm phát)</button>
            </div>
          </div>`;
      } else if (entTab === 'fish') {
        content = `
          <div class="panel-box">
            <h3>🎣 Hồ Câu Cá Thị Trấn</h3>
            <p style="font-size:12.5px;color:var(--ink-muted);">Nhấn bắt đầu rồi giật cần khi kim đỏ đi vào vùng màu xanh để tăng cơ hội câu được <strong>Tôm hùm / Cá rồng vàng</strong>!</p>
            <div class="fish-bar-wrap" style="margin:14px 0;">
              <div class="fish-sweet"></div>
              <div class="fish-needle" id="fishNeedle" style="left:${fishPos}%;"></div>
            </div>
            <div class="row between">
              <button class="btn btn-primary" id="btnFishAction">🎣 Bắt đầu thả cần</button>
              <span>Đã câu được: <strong>${state.stats.fishCaught} con</strong></span>
            </div>
          </div>`;
      } else {
        content = `
          <div class="panel-box">
            <h3>🪙 Đoán Xu Cao / Thấp (1 - 100)</h3>
            <p style="font-size:12.5px;color:var(--ink-muted);">Cao (&gt; 52) hoặc Thấp (&lt; 49). Thắng nhận 1.96x · Thua đốt 65% vào quỹ chống lạm phát.</p>
            <div class="row" style="margin:10px 0;">
              <input id="hiloBet" type="number" class="input-num" value="200" min="50" step="50" style="width:120px;" />
              <button class="btn btn-primary" id="btnHiloHigh">📈 Đoán CAO (&gt;52)</button>
              <button class="btn btn-danger" id="btnHiloLow">📉 Đoán THẤP (&lt;49)</button>
            </div>
            ${lastHiloResult ? `<div class="badge ${lastHiloResult.win ? 'badge-green' : 'badge-red'}" style="font-size:13px;padding:6px 12px;">${lastHiloResult.text}</div>` : ''}
          </div>`;
      }

      modalBody.innerHTML = `
        <div class="tab-bar">
          <button class="tab-btn ${entTab === 'wheel' ? 'active' : ''}" data-ent="wheel">🎡 Vòng quay may mắn</button>
          <button class="tab-btn ${entTab === 'fish' ? 'active' : ''}" data-ent="fish">🎣 Câu cá bên hồ</button>
          <button class="tab-btn ${entTab === 'hilo' ? 'active' : ''}" data-ent="hilo">🪙 Đoán xu Cao/Thấp</button>
        </div>
        ${content}
      `;
      modalBody.querySelectorAll('[data-ent]').forEach((b) => b.onclick = () => { entTab = b.dataset.ent; fishRunning = false; cancelAnimationFrame(fishRaf); renderModalContent(); });
      if (entTab === 'wheel') {
        Mini.drawWheel(document.getElementById('wheelCanvas'), wheelAngle);
        document.getElementById('btnSpinWheel').onclick = spinLuckyWheel;
      } else if (entTab === 'fish') {
        document.getElementById('btnFishAction').onclick = pullFishingRod;
      } else {
        document.getElementById('btnHiloHigh').onclick = () => playHiLo('high', document.getElementById('hiloBet').value);
        document.getElementById('btnHiloLow').onclick = () => playHiLo('low', document.getElementById('hiloBet').value);
      }
      return;
    }

    if (activeModal === 'leaderboard') {
      modalTitle.textContent = `🏆 Bảng Xếp Hạng Server (${netStatus.online}/100 Online)`;
      const myEntry = {
        name: state.player.name + ' (Bạn)',
        level: state.level,
        netWorth: computeNetWorth(),
        avtBalance: state.avt,
        rwaCount: Object.values(state.rwaHoldings).reduce((a, b) => a + b, 0)
      };
      const rows = (leaderboard.length ? leaderboard : [myEntry]).slice(0, 30);
      modalBody.innerHTML = `
        <div class="panel-box">
          <table class="data-table">
            <thead><tr><th>#</th><th>Cư dân</th><th>Lv</th><th>Tài sản ròng</th><th>AVT</th><th>RWA</th></tr></thead>
            <tbody>
              ${rows.map((r, i) => `
                <tr>
                  <td><strong>${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</strong></td>
                  <td>${escapeHtml(r.name)}</td>
                  <td>${r.level}</td>
                  <td class="mono">${fmt(r.netWorth)}</td>
                  <td class="mono">${fmtDec(r.avtBalance || 0, 2)}</td>
                  <td class="mono">${r.rwaCount || 0}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="panel-box">
          <h3>Nhật ký hoạt động của bạn</h3>
          ${state.txLog.slice(0, 10).map((l) => `<div style="font-size:12px;padding:3px 0;border-bottom:1px dashed var(--border);">• ${escapeHtml(l.text)}</div>`).join('')}
        </div>
      `;
      return;
    }

    if (activeModal === 'profile') {
      modalTitle.textContent = '🧑 Nhân Vật Avatar & Lưu Dữ Liệu Offline';
      const swatch = (key) => C.AVATAR_OPTIONS[key].map((col) =>
        `<button class="swatch ${state.player.avatar[key] === col ? 'active' : ''}" style="background:${col}" data-av-key="${key}" data-av-val="${col}"></button>`
      ).join('');
      const hats = [
        { id: 'none', label: 'Không' },
        { id: 'straw', label: 'Nón lá' },
        { id: 'cap', label: 'Mũ lưỡi trai' },
        { id: 'chef', label: 'Mũ đầu bếp' },
        { id: 'crown', label: 'Vương miện' }
      ].map((h) => `<button class="btn btn-sm ${state.player.avatar.hat === h.id ? 'btn-primary' : ''}" data-hat="${h.id}">${h.label}</button>`).join('');

      modalBody.innerHTML = `
        <div class="panel-box">
          <h3>Tùy chỉnh ngoại hình Avatar</h3>
          <div class="row" style="margin-bottom:10px;">
            <label>Tên hiển thị:</label>
            <input id="inpPlayerName" class="input-text" maxlength="24" value="${escapeHtml(state.player.name)}" />
            <button class="btn btn-primary btn-sm" id="btnSaveName">Lưu tên</button>
          </div>
          <div style="margin-bottom:8px;"><small>Màu da:</small><div class="swatch-row">${swatch('skin')}</div></div>
          <div style="margin-bottom:8px;"><small>Màu tóc:</small><div class="swatch-row">${swatch('hair')}</div></div>
          <div style="margin-bottom:8px;"><small>Màu áo:</small><div class="swatch-row">${swatch('shirt')}</div></div>
          <div><small>Mũ / Phụ kiện:</small><div class="row">${hats}</div></div>
        </div>
        <div class="panel-box">
          <h3>💾 Lưu dữ liệu Offline & Sao lưu JSON</h3>
          <p style="font-size:12px;color:var(--ink-muted);margin:0 0 10px;">Game tự động lưu vào trình duyệt mỗi 5 giây (hoạt động cả khi không có Internet/Server). Bạn có thể xuất file JSON để mang sang máy khác.</p>
          <div class="row">
            <button class="btn btn-primary" id="btnSaveNow">💾 Lưu ngay</button>
            <button class="btn btn-blue" id="btnExportJson">⬇️ Xuất JSON</button>
            <label class="btn" style="cursor:pointer;">⬆️ Nhập JSON <input type="file" id="inpImportJson" accept=".json" style="display:none;" /></label>
            <button class="btn btn-danger" id="btnResetSave">🗑️ Chơi lại từ đầu</button>
          </div>
        </div>
        <div class="kpi-grid">
          <div class="kpi"><div class="label">Cây đã thu hoạch</div><div class="value">${state.stats.harvested}</div></div>
          <div class="kpi"><div class="label">Cá đã câu</div><div class="value">${state.stats.fishCaught}</div></div>
          <div class="kpi"><div class="label">Lệnh giao dịch</div><div class="value">${state.stats.trades}</div></div>
          <div class="kpi"><div class="label">AVT đã khai thác</div><div class="value">${fmtDec(state.stats.avtMinedByPlayer, 2)}</div></div>
        </div>
      `;

      document.getElementById('btnSaveName').onclick = () => {
        const val = document.getElementById('inpPlayerName').value.trim().slice(0, 24);
        if (val) {
          state.player.name = val;
          net.send({ type: 'update_avatar', name: val, avatar: state.player.avatar, level: state.level });
          toast('Đã cập nhật tên hiển thị!');
          afterAction();
        }
      };
      modalBody.querySelectorAll('[data-av-key]').forEach((b) => b.onclick = () => {
        state.player.avatar[b.dataset.avKey] = b.dataset.avVal;
        net.send({ type: 'update_avatar', name: state.player.name, avatar: state.player.avatar, level: state.level });
        afterAction();
      });
      modalBody.querySelectorAll('[data-hat]').forEach((b) => b.onclick = () => {
        state.player.avatar.hat = b.dataset.hat;
        net.send({ type: 'update_avatar', name: state.player.name, avatar: state.player.avatar, level: state.level });
        afterAction();
      });
      document.getElementById('btnSaveNow').onclick = () => { S.saveGame(state); toast('Đã lưu dữ liệu offline thành công!'); };
      document.getElementById('btnExportJson').onclick = () => S.exportJson(state);
      document.getElementById('inpImportJson').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          state = await S.importJson(file);
          toast('Đã khôi phục dữ liệu từ file JSON!');
          afterAction();
        } catch (_) { toast('File JSON không hợp lệ', 'err'); }
      };
      document.getElementById('btnResetSave').onclick = () => {
        if (confirm('Bạn chắc chắn muốn xóa dữ liệu và bắt đầu lại?')) {
          state = S.resetGame();
          toast('Đã tạo mới tài khoản!');
          afterAction();
        }
      };
    }
  }

  function refreshFinanceLive() {
    const market = getActiveMarket();
    const sel = market.assets[selectedAssetId];
    if (!sel) return;
    const pEl = document.getElementById('selAssetPrice');
    const cEl = document.getElementById('selAssetChange');
    if (pEl) pEl.textContent = fmtPrice(sel.price, sel.basePrice);
    if (cEl) {
      cEl.textContent = `${sel.changePct >= 0 ? '+' : ''}${sel.changePct}%`;
      cEl.className = sel.changePct >= 0 ? 'text-up' : 'text-dn';
    }
    const mc = document.getElementById('marketChart');
    if (mc) Chart.drawCandlestickChart(mc, sel, chartHoverIdx);
  }

  // ===== Gắn sự kiện điều khiển =====
  window.addEventListener('resize', () => world.resize());
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      keys.add(k);
      moveTarget = null;
    }
    if (k === 'escape' && activeModal) closeModal();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    world.setHover(e.clientX - rect.left, e.clientY - rect.top, state.plots.length);
  });

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const hit = world.hitTest(e.clientX - rect.left, e.clientY - rect.top, state.plots.length);
    if (hit.type === 'plot') {
      interactPlot(hit.index);
    } else if (hit.type === 'zone_portal') {
      moveTarget = hit.worldPos;
      openModal(hit.zone);
    } else {
      moveTarget = hit.worldPos;
    }
  });

  // Touch D-pad
  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    const d = btn.dataset.dir;
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); touchDirs.add(d); moveTarget = null; });
    btn.addEventListener('touchend', () => touchDirs.delete(d));
    btn.addEventListener('mousedown', () => { touchDirs.add(d); moveTarget = null; });
    btn.addEventListener('mouseup', () => touchDirs.delete(d));
  });

  // Dock buttons (teleport + mở panel)
  document.querySelectorAll('.dock-btn[data-open]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.open;
      if (C.ZONES[id]) {
        state.player.x = C.ZONES[id].spawn.x;
        state.player.y = C.ZONES[id].spawn.y;
        state.player.zone = id;
        net.sendMove(state.player.x, state.player.y, state.player.dir, id);
      }
      openModal(id);
    };
  });

  document.getElementById('dockChat').onclick = () => chatDrawer.classList.toggle('hidden');
  document.getElementById('btnCloseChat').onclick = () => chatDrawer.classList.add('hidden');
  document.getElementById('btnCloseModal').onclick = closeModal;
  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });
  document.getElementById('btnProfile').onclick = () => openModal('profile');
  document.getElementById('btnMute').onclick = () => {
    const m = Audio.toggleMute();
    document.getElementById('btnMute').textContent = m ? '🔇' : '🔊';
  };
  document.getElementById('btnWeather').onclick = () => {
    weather = weather === 'sunny' ? 'rain' : weather === 'rain' ? 'golden' : 'sunny';
    document.getElementById('btnWeather').textContent = weather === 'sunny' ? '☀️' : weather === 'rain' ? '🌧️' : '🌇';
    toast(weather === 'rain' ? '🌧️ Trời đổ mưa — cây trồng tự động được tưới nước!' : weather === 'golden' ? '🌇 Hoàng hôn vàng rực rỡ trên Avatar City!' : '☀️ Trời nắng đẹp!');
  };
  document.getElementById('btnNetStatus').onclick = () => {
    if (net.isConnected()) {
      net.toggleOffline(true);
      toast('Đã chuyển sang chế độ Offline (lưu cục bộ)', 'warn');
    } else {
      net.toggleOffline(false);
      toast('Đang thử kết nối lại server 100 người chơi...');
    }
  };

  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.onclick = () => {
      const em = btn.dataset.emote;
      state.player.emote = em;
      state.player.emoteUntil = Date.now() + 2600;
      net.send({ type: 'emote', emote: em });
    };
  });

  document.getElementById('chatForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = document.getElementById('chatInput');
    const text = inp.value.trim();
    if (!text) return;
    inp.value = '';
    if (net.isConnected()) {
      net.send({ type: 'chat', text });
    } else {
      chatMessages.push({ playerId: state.player.id, name: state.player.name, text, ts: Date.now() });
      chatBubbles.set(state.player.id, { text, until: Date.now() + 5500 });
      renderChat();
    }
  };

  // ===== Vòng lặp game & mô phỏng định kỳ =====
  let lastFrame = performance.now();
  let offlineTickCount = 0;

  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    // Xử lý di chuyển người chơi
    let dx = 0;
    let dy = 0;
    if (keys.has('w') || keys.has('arrowup') || touchDirs.has('up')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown') || touchDirs.has('down')) dy += 1;
    if (keys.has('a') || keys.has('arrowleft') || touchDirs.has('left')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright') || touchDirs.has('right')) dx += 1;

    const speed = 250;
    let moving = false;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      state.player.x += (dx / len) * speed * dt;
      state.player.y += (dy / len) * speed * dt;
      state.player.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      moving = true;
    } else if (moveTarget) {
      const tx = moveTarget.x - state.player.x;
      const ty = moveTarget.y - state.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 10) {
        state.player.x += (tx / dist) * speed * dt;
        state.player.y += (ty / dist) * speed * dt;
        state.player.dir = Math.abs(tx) > Math.abs(ty) ? (tx > 0 ? 'right' : 'left') : (ty > 0 ? 'down' : 'up');
        moving = true;
      } else {
        moveTarget = null;
      }
    }
    state.player.x = Math.max(40, Math.min(C.WORLD_WIDTH - 40, state.player.x));
    state.player.y = Math.max(40, Math.min(C.WORLD_HEIGHT - 40, state.player.y));
    state.player.moving = moving;
    if (moving) net.sendMove(state.player.x, state.player.y, state.player.dir, state.player.zone);

    // Làm dịu trạng thái đi lại của người chơi khác
    const ts = Date.now();
    for (const rp of remotePlayers.values()) {
      if (rp.moving && ts - (rp.lastMoveAt || 0) > 250) rp.moving = false;
    }

    // Kiểm tra hoàn tất món ăn & vật nuôi
    let dirty = false;
    for (let i = state.restaurant.cooking.length - 1; i >= 0; i--) {
      const ck = state.restaurant.cooking[i];
      if (ts - ck.startedAt >= ck.durationMs) {
        const rec = C.RECIPES[ck.recipeId];
        state.restaurant.cooking.splice(i, 1);
        const bonusMult = 1 + (state.restaurant.level - 1) * 0.08;
        const rev = Math.round(rec.price * bonusMult);
        state.coins += rev;
        state.restaurant.totalServed += 1;
        state.restaurant.totalRevenue += rev;
        state.restaurant.reputation += rec.rep;
        const avt = mintAvt(rec.avtReward, `Bán ${rec.name}`);
        gainXp(rec.xp);
        Audio.coin();
        toast(`🍽️ Đã bán ${rec.name}! +${fmt(rev)} Xu · +${avt.toFixed(2)} AVT`);
        world.addFloatingText(1100, 380, `+${fmt(rev)} Xu`, '#c2410c');
        dirty = true;
      }
    }
    for (const a of state.animals) {
      if (!a.ready && ts - a.lastCollect >= C.ANIMALS[a.type].produceSec * 1000) a.ready = true;
    }
    if (dirty && (activeModal === 'restaurant' || activeModal === 'farm')) renderModalContent();

    world.render(dt, {
      player: state.player,
      level: state.level,
      plots: state.plots,
      animals: state.animals,
      restaurant: state.restaurant,
      market: getActiveMarket(),
      tokenSummary: T.getSummary(getActiveTokenomics()),
      remotePlayers,
      chatBubbles,
      weather
    });

    requestAnimationFrame(gameLoop);
  }

  // Mô phỏng thị trường OFFLINE (chạy khi không kết nối server)
  setInterval(() => {
    if (!net.isConnected()) {
      offlineTickCount += 1;
      const newCandle = offlineTickCount % 4 === 0;
      const burnRatio = state.offlineTokenomics.totalBurned / Math.max(1, T.getTotalMinted(state.offlineTokenomics));
      const res = M.tickMarket(state.offlineMarket, {
        inflationRate: state.offlineTokenomics.inflationRate,
        interestRate: state.offlineTokenomics.interestRate,
        burnRatio,
        difficulty: T.computeDifficulty(state.offlineTokenomics)
      }, newCandle);
      T.stepMacro(state.offlineTokenomics, 12, res.avgVolatility);
      if (activeModal === 'finance') refreshFinanceLive();
      updateHud();
    }
  }, 2500);

  // Tự động chia cổ tức RWA, Staking & Đầu bếp tự động mỗi 30 giây + sync BXH
  setInterval(() => {
    let divCoin = 0;
    let divAvt = 0;
    if (state.restaurant.hasChef) {
      divCoin += 90 + state.restaurant.level * 40;
      state.restaurant.totalRevenue += divCoin;
    }
    if (state.stakedAvt > 0) {
      divAvt += state.stakedAvt * 0.0005;
    }
    for (const tpl of C.RWA_TEMPLATES) {
      const cnt = state.rwaHoldings[tpl.id] || 0;
      if (cnt > 0) {
        divCoin += cnt * tpl.dividendPerCycle;
        divAvt += cnt * tpl.avtDividend;
      }
    }
    if (divCoin > 0 || divAvt > 0) {
      state.coins += Math.round(divCoin);
      state.avt = Number((state.avt + divAvt).toFixed(4));
      toast(`💰 Cổ tức & thu nhập tự động: +${fmt(divCoin)} Xu · +${fmtDec(divAvt, 2)} AVT`);
    }
    if (net.isConnected()) {
      net.send({
        type: 'sync_profile',
        name: state.player.name,
        level: state.level,
        netWorth: computeNetWorth(),
        avtBalance: state.avt,
        rwaCount: Object.values(state.rwaHoldings).reduce((a, b) => a + b, 0),
        reputation: state.restaurant.reputation
      });
    }
    S.saveGame(state);
    updateHud();
  }, 30000);

  // Tự động lưu mỗi 5 giây & trước khi tắt tab
  setInterval(() => S.saveGame(state), 5000);
  window.addEventListener('beforeunload', () => S.saveGame(state));

  // ===== Khởi động =====
  world.setCamera(state.player.x, state.player.y);
  updateHud();
  renderChat();
  net.connect({ ...state.player, level: state.level });

  if (loaded.offlineReport) {
    const rep = loaded.offlineReport;
    toast(`Chào mừng quay lại (${Math.round(rep.awaySec / 60)} phút offline): +${fmt(rep.earnedCoins)} Xu, +${fmtDec(rep.earnedAvt, 2)} AVT, ${rep.ripeCrops} cây chín!`);
  } else if (loaded.isNew) {
    toast('Chào mừng đến Avatar City! Click ô đất nông trại hoặc thanh dưới cùng để bắt đầu.');
  }

  requestAnimationFrame(gameLoop);
})();
