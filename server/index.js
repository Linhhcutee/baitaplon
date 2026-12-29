/**
 * server/index.js
 * Server Node.js HTTP + WebSocket hỗ trợ tối đa 100 người chơi đồng thời.
 * - Phục vụ static frontend từ /public
 * - Đồng bộ giá Chứng khoán / Coin / Vàng, tin tức vĩ mô, Tokenomics 1 tỷ & Burn Pool
 * - Đồng bộ vị trí Avatar, chat khu vực, cảm xúc & bảng xếp hạng tài sản
 * - Lưu trữ world-state.json nguyên tử
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const C = require('../public/js/shared/constants');
const Tokenomics = require('../public/js/shared/tokenomics');
const Market = require('../public/js/shared/marketEngine');
const { loadWorldState, saveWorldState } = require('./persistence');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_PLAYERS = C.MAX_PLAYERS || 100;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Khởi tạo hoặc phục hồi trạng thái thế giới
const saved = loadWorldState();
const worldState = {
  tokenomics: (saved && saved.tokenomics) || Tokenomics.createInitialTokenState(),
  market: (saved && saved.market) || Market.createInitialMarketState(),
  leaderboard: (saved && saved.leaderboard) || {}, // playerId -> profile snapshot
  chatHistory: (saved && saved.chatHistory) || [
    {
      id: 'sys-0',
      playerId: 'system',
      name: 'Hệ thống',
      zone: 'town',
      text: 'Chào mừng đến Avatar City Economy! Server hỗ trợ tối đa 100 người chơi.',
      ts: Date.now()
    }
  ],
  savedAt: Date.now()
};

// Kết nối WebSocket đang hoạt động: clientId -> { ws, player }
const clients = new Map();
let tickCounter = 0;

function sanitizeText(str, maxLen = 140) {
  return String(str || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function getLeaderboardList() {
  return Object.values(worldState.leaderboard)
    .sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0))
    .slice(0, 100);
}

function getPublicPlayers() {
  const list = [];
  for (const [, entry] of clients) {
    if (entry.player) list.push(entry.player);
  }
  return list;
}

function broadcast(payload, excludeId = null) {
  const msg = JSON.stringify(payload);
  for (const [id, entry] of clients) {
    if (excludeId && id === excludeId) continue;
    if (entry.ws.readyState === 1) {
      try {
        entry.ws.send(msg);
      } catch (_) {}
    }
  }
}

function compactMarketSnapshot() {
  const assets = {};
  for (const [id, a] of Object.entries(worldState.market.assets)) {
    assets[id] = {
      id: a.id,
      price: a.price,
      changePct: a.changePct,
      high24: a.high24,
      low24: a.low24,
      volume: a.volume,
      lastCandle: a.candles[a.candles.length - 1]
    };
  }
  return {
    regime: worldState.market.regime,
    fearGreed: worldState.market.fearGreed,
    tickCount: worldState.market.tickCount,
    lastTickAt: worldState.market.lastTickAt,
    latestNews: worldState.market.activeNews[0] || null,
    assets
  };
}

// REST API + Static File Server
function handleHttp(req, res) {
  const reqUrl = (req.url || '/').split('?')[0];

  if (reqUrl === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }

  if (reqUrl === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({
      ok: true,
      online: clients.size,
      maxPlayers: MAX_PLAYERS,
      epoch: Tokenomics.computeEpoch(worldState.tokenomics),
      difficulty: Tokenomics.computeDifficulty(worldState.tokenomics),
      uptimeSec: Math.round(process.uptime())
    }));
  }

  if (reqUrl === '/api/world') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({
      online: clients.size,
      maxPlayers: MAX_PLAYERS,
      players: getPublicPlayers(),
      tokenomics: Tokenomics.getSummary(worldState.tokenomics),
      marketRegime: worldState.market.regime,
      fearGreed: worldState.market.fearGreed,
      leaderboard: getLeaderboardList().slice(0, 20)
    }));
  }

  if (reqUrl === '/api/market') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(worldState.market));
  }

  if (reqUrl === '/api/tokenomics') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(Tokenomics.getSummary(worldState.tokenomics)));
  }

  if (reqUrl === '/api/leaderboard') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({
      total: Object.keys(worldState.leaderboard).length,
      online: clients.size,
      list: getLeaderboardList()
    }));
  }

  // Phục vụ file tĩnh trong /public
  let filePath = reqUrl === '/' ? '/index.html' : reqUrl;
  const resolved = path.normalize(path.join(PUBLIC_DIR, filePath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    res.end(content);
  });
}

const server = http.createServer(handleHttp);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  if (clients.size >= MAX_PLAYERS) {
    ws.send(JSON.stringify({
      type: 'server_full',
      message: `Server đã đầy (${MAX_PLAYERS}/${MAX_PLAYERS} người chơi). Đang chuyển sang chế độ Offline.`
    }));
    ws.close(1013, 'Server full');
    return;
  }

  let clientId = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  clients.set(clientId, { ws, player: null, lastChatAt: 0 });

  ws.send(JSON.stringify({
    type: 'welcome',
    clientId,
    online: clients.size,
    maxPlayers: MAX_PLAYERS,
    market: worldState.market,
    tokenomics: worldState.tokenomics,
    players: getPublicPlayers(),
    chatHistory: worldState.chatHistory.slice(-25),
    leaderboard: getLeaderboardList().slice(0, 25)
  }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (_) {
      return;
    }
    const entry = clients.get(clientId);
    if (!entry) return;

    switch (msg.type) {
      case 'join': {
        const pid = sanitizeText(msg.playerId || clientId, 48) || clientId;
        // Nếu người chơi reconnect cùng ID, cập nhật key
        if (pid !== clientId) {
          clients.delete(clientId);
          clientId = pid;
          clients.set(clientId, entry);
        }
        entry.player = {
          id: clientId,
          name: sanitizeText(msg.name || 'Cư dân', 24) || 'Cư dân',
          x: Math.max(40, Math.min(C.WORLD_WIDTH - 40, Number(msg.x) || 1050)),
          y: Math.max(40, Math.min(C.WORLD_HEIGHT - 40, Number(msg.y) || 720)),
          dir: ['down', 'up', 'left', 'right'].includes(msg.dir) ? msg.dir : 'down',
          zone: sanitizeText(msg.zone || 'town', 20),
          level: Math.max(1, Number(msg.level) || 1),
          avatar: msg.avatar || { skin: '#f9d7c0', hair: '#2c221e', shirt: '#2a9d8f', hat: 'straw' },
          emote: null,
          updatedAt: Date.now()
        };
        broadcast({ type: 'player_joined', player: entry.player, online: clients.size }, clientId);
        ws.send(JSON.stringify({ type: 'online_count', online: clients.size, maxPlayers: MAX_PLAYERS }));
        break;
      }

      case 'move': {
        if (!entry.player) return;
        entry.player.x = Math.max(40, Math.min(C.WORLD_WIDTH - 40, Number(msg.x) || entry.player.x));
        entry.player.y = Math.max(40, Math.min(C.WORLD_HEIGHT - 40, Number(msg.y) || entry.player.y));
        entry.player.dir = ['down', 'up', 'left', 'right'].includes(msg.dir) ? msg.dir : entry.player.dir;
        entry.player.zone = sanitizeText(msg.zone || entry.player.zone, 20);
        entry.player.updatedAt = Date.now();
        broadcast({
          type: 'player_moved',
          id: entry.player.id,
          x: entry.player.x,
          y: entry.player.y,
          dir: entry.player.dir,
          zone: entry.player.zone
        }, clientId);
        break;
      }

      case 'update_avatar': {
        if (!entry.player) return;
        if (msg.name) entry.player.name = sanitizeText(msg.name, 24);
        if (msg.avatar) entry.player.avatar = msg.avatar;
        if (msg.level) entry.player.level = Math.max(1, Number(msg.level) || 1);
        broadcast({ type: 'player_updated', player: entry.player });
        break;
      }

      case 'emote': {
        if (!entry.player) return;
        const emote = sanitizeText(msg.emote, 8);
        entry.player.emote = emote;
        broadcast({ type: 'player_emote', id: entry.player.id, emote });
        break;
      }

      case 'chat': {
        if (!entry.player) return;
        const now = Date.now();
        if (now - entry.lastChatAt < 800) return; // chống spam
        const text = sanitizeText(msg.text, 140);
        if (!text) return;
        entry.lastChatAt = now;
        const chatMsg = {
          id: 'c_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 5),
          playerId: entry.player.id,
          name: entry.player.name,
          zone: entry.player.zone,
          text,
          ts: now
        };
        worldState.chatHistory.push(chatMsg);
        if (worldState.chatHistory.length > 60) worldState.chatHistory.shift();
        broadcast({ type: 'chat', message: chatMsg });
        break;
      }

      case 'sync_profile': {
        if (!entry.player) return;
        const netWorth = Math.max(0, Number(msg.netWorth) || 0);
        worldState.leaderboard[entry.player.id] = {
          id: entry.player.id,
          name: sanitizeText(msg.name || entry.player.name, 24),
          level: Math.max(1, Number(msg.level) || entry.player.level || 1),
          netWorth: Math.round(netWorth),
          avtBalance: Number((Number(msg.avtBalance) || 0).toFixed(2)),
          rwaCount: Math.max(0, Number(msg.rwaCount) || 0),
          reputation: Math.max(0, Number(msg.reputation) || 0),
          updatedAt: Date.now()
        };
        break;
      }

      case 'economy_event': {
        // Cập nhật ledger chung (có giới hạn an toàn để chống spoof cực đoan)
        const ev = msg.event;
        if (ev === 'mint_activity') {
          const base = Math.max(0, Math.min(30, Number(msg.baseAvt) || 0));
          Tokenomics.mintActivityReward(worldState.tokenomics, base, sanitizeText(msg.reason, 40));
        } else if (ev === 'burn_coin') {
          const amt = Math.max(0, Math.min(500000, Number(msg.amount) || 0));
          Tokenomics.burnCoin(worldState.tokenomics, amt, sanitizeText(msg.reason, 40));
        } else if (ev === 'burn_avt') {
          const amt = Math.max(0, Math.min(20000, Number(msg.amount) || 0));
          Tokenomics.burnAvt(worldState.tokenomics, amt, sanitizeText(msg.reason, 40));
        } else if (ev === 'coin_emission') {
          const amt = Math.max(0, Math.min(250000, Number(msg.amount) || 0));
          Tokenomics.recordCoinEmission(worldState.tokenomics, amt);
        } else if (ev === 'trade') {
          const assetId = sanitizeText(msg.assetId, 10);
          const side = msg.side === 'sell' ? 'sell' : 'buy';
          const notional = Math.max(0, Math.min(2_000_000, Number(msg.notional) || 0));
          Market.applyOrderImpact(worldState.market, assetId, side, notional);
          if (msg.burnFeeCoin) {
            Tokenomics.burnCoin(worldState.tokenomics, Math.min(50000, Number(msg.burnFeeCoin) || 0), `Phí giao dịch ${assetId}`);
          }
        } else if (ev === 'rwa_mint') {
          const tid = sanitizeText(msg.templateId, 24);
          if (!worldState.tokenomics.rwaMinted) worldState.tokenomics.rwaMinted = {};
          worldState.tokenomics.rwaMinted[tid] = (worldState.tokenomics.rwaMinted[tid] || 0) + 1;
        } else if (ev === 'stake_delta') {
          const delta = Math.max(-500000, Math.min(500000, Number(msg.delta) || 0));
          worldState.tokenomics.totalStaked = Math.max(0, worldState.tokenomics.totalStaked + delta);
        }
        break;
      }

      case 'ping':
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now(), online: clients.size }));
        break;
    }
  });

  ws.on('close', () => {
    clients.delete(clientId);
    broadcast({ type: 'player_left', id: clientId, online: clients.size });
  });

  ws.on('error', () => {
    clients.delete(clientId);
  });
});

// Vòng lặp thị trường & vĩ mô (tick mỗi 2.5s, đóng nến mới mỗi 10s)
const MARKET_INTERVAL = setInterval(() => {
  tickCounter += 1;
  const newCandle = tickCounter % 4 === 0;
  const burnRatio = worldState.tokenomics.totalBurned / Math.max(1, Tokenomics.getTotalMinted(worldState.tokenomics));
  const res = Market.tickMarket(worldState.market, {
    inflationRate: worldState.tokenomics.inflationRate,
    interestRate: worldState.tokenomics.interestRate,
    burnRatio,
    difficulty: Tokenomics.computeDifficulty(worldState.tokenomics)
  }, newCandle);

  Tokenomics.stepMacro(worldState.tokenomics, clients.size + 8, res.avgVolatility);

  broadcast({
    type: 'market_tick',
    newCandle,
    market: compactMarketSnapshot(),
    tokenomics: worldState.tokenomics,
    online: clients.size
  });

  if (tickCounter % 6 === 0) {
    broadcast({ type: 'leaderboard', list: getLeaderboardList().slice(0, 25) });
  }
}, 2500);

// Lưu định kỳ mỗi 15 giây
const SAVE_INTERVAL = setInterval(() => {
  worldState.savedAt = Date.now();
  saveWorldState(worldState);
}, 15000);

function shutdown() {
  clearInterval(MARKET_INTERVAL);
  clearInterval(SAVE_INTERVAL);
  worldState.savedAt = Date.now();
  saveWorldState(worldState);
  console.log('\n[server] Đã lưu dữ liệu thế giới. Tắt server an toàn.');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`  Avatar City Economy 2D Server`);
  console.log(`  URL: http://localhost:${PORT}`);
  console.log(`  WebSocket: ws://localhost:${PORT}/ws`);
  console.log(`  Giới hạn: ${MAX_PLAYERS} người chơi đồng thời`);
  console.log(`  Cung tổng AVT: ${C.TOKENOMICS.TOTAL_SUPPLY.toLocaleString('vi-VN')} AVT`);
  console.log(`==================================================`);
});
