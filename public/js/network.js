/**
 * public/js/network.js
 * Kết nối WebSocket tới server 100 người chơi.
 * Nếu không có server (mở file trực tiếp hoặc mất mạng), tự động chuyển về Offline mode mượt mà.
 */
(function (root) {
  function createNetworkClient(callbacks) {
    let ws = null;
    let connected = false;
    let reconnectTimer = null;
    let lastMoveSent = 0;
    let manuallyOffline = false;
    let playerRef = null;

    function getWsUrl() {
      if (location.protocol === 'file:') return null;
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${location.host}/ws`;
    }

    function connect(playerInfo) {
      playerRef = playerInfo || playerRef;
      if (manuallyOffline) return;
      const url = getWsUrl();
      if (!url) {
        callbacks.onStatus?.('offline', 1, 100, 'Chế độ Offline (chạy trực tiếp)');
        return;
      }

      try {
        ws = new WebSocket(url);
      } catch (_) {
        callbacks.onStatus?.('offline', 1, 100, 'Chế độ Offline');
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        connected = true;
        callbacks.onStatus?.('online', 1, 100, 'Đã kết nối server');
        if (playerRef) {
          send({
            type: 'join',
            playerId: playerRef.id,
            name: playerRef.name,
            x: playerRef.x,
            y: playerRef.y,
            dir: playerRef.dir,
            zone: playerRef.zone,
            level: playerRef.level,
            avatar: playerRef.avatar
          });
        }
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        switch (msg.type) {
          case 'welcome':
            callbacks.onWelcome?.(msg);
            callbacks.onStatus?.('online', msg.online, msg.maxPlayers, `Online ${msg.online}/${msg.maxPlayers}`);
            break;
          case 'online_count':
            callbacks.onStatus?.('online', msg.online, msg.maxPlayers, `Online ${msg.online}/${msg.maxPlayers}`);
            break;
          case 'server_full':
            manuallyOffline = true;
            callbacks.onStatus?.('offline', msg.maxPlayers || 100, 100, msg.message || 'Server đầy');
            break;
          case 'market_tick':
            callbacks.onMarketTick?.(msg);
            break;
          case 'player_joined':
          case 'player_updated':
            callbacks.onPlayerUpdate?.(msg.player, msg.online);
            break;
          case 'player_moved':
            callbacks.onPlayerMoved?.(msg);
            break;
          case 'player_left':
            callbacks.onPlayerLeft?.(msg.id, msg.online);
            break;
          case 'player_emote':
            callbacks.onPlayerEmote?.(msg.id, msg.emote);
            break;
          case 'chat':
            callbacks.onChat?.(msg.message);
            break;
          case 'leaderboard':
            callbacks.onLeaderboard?.(msg.list);
            break;
        }
      };

      ws.onclose = () => {
        connected = false;
        callbacks.onStatus?.('offline', 1, 100, 'Offline (dữ liệu lưu trên máy)');
        if (!manuallyOffline) scheduleReconnect();
      };

      ws.onerror = () => {
        connected = false;
      };
    }

    function scheduleReconnect() {
      if (reconnectTimer || location.protocol === 'file:') return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!connected && !manuallyOffline) connect(playerRef);
      }, 6000);
    }

    function send(obj) {
      if (ws && connected && ws.readyState === 1) {
        try { ws.send(JSON.stringify(obj)); } catch (_) {}
      }
    }

    function sendMove(x, y, dir, zone) {
      const now = Date.now();
      if (!connected || now - lastMoveSent < 110) return;
      lastMoveSent = now;
      send({ type: 'move', x: Math.round(x), y: Math.round(y), dir, zone });
    }

    function sendEconomy(event, data) {
      send({ type: 'economy_event', event, ...data });
    }

    return {
      connect,
      send,
      sendMove,
      sendEconomy,
      isConnected: () => connected,
      toggleOffline: (forceOff) => {
        manuallyOffline = forceOff;
        if (forceOff && ws) {
          ws.close();
          ws = null;
          connected = false;
          callbacks.onStatus?.('offline', 1, 100, 'Offline thủ công');
        } else if (!forceOff) {
          connect(playerRef);
        }
      }
    };
  }

  root.AVT_NET = { createNetworkClient };
})(window);
