/**
 * public/js/worldRenderer.js
 * Bộ render thế giới 2D top-down phong cách Avatar Việt Nam:
 * - Quảng trường trung tâm với đài phun nước, cây xanh, ghế đá
 * - Khu Nông Trại: ô đất trồng cây sống động, vật nuôi di chuyển, nhà kho mái ngói
 * - Khu Quán Ăn Phố Cổ: đèn lồng, bàn ăn ngoài trời, đầu bếp & khách NPC
 * - Sàn Tài Chính: tòa tháp kính + bảng điện tử chứng khoán/coin chạy chữ
 * - Tháp Token Hóa: lõi token quay tròn, vòng tiến độ 1 tỷ, lò đốt coin rực sáng
 * - Khu Giải Trí & Hồ Câu: vòng quay Ferris quay, hồ nước gợn sóng, cầu gỗ câu cá
 * - Nhân vật chibi Avatar tùy biến + tên + bong bóng chat + cảm xúc + mưa/nắng + floating text
 */
(function (root) {
  const C = root.AVT_CONSTANTS;

  // Layout tọa độ các ô đất nông trại trong Canvas
  const PLOT_COLS = 4;
  const PLOT_ROWS = 4;
  const PLOT_START_X = 155;
  const PLOT_START_Y = 265;
  const PLOT_SIZE = 74;
  const PLOT_GAP = 14;

  // Cây xanh trang trí quanh thị trấn
  const TREES = [
    { x: 55, y: 70, s: 1.1 }, { x: 755, y: 80, s: 0.95 }, { x: 1435, y: 75, s: 1.05 },
    { x: 2145, y: 95, s: 1.15 }, { x: 65, y: 730, s: 1.0 }, { x: 65, y: 1410, s: 1.1 },
    { x: 1030, y: 1410, s: 1.0 }, { x: 2135, y: 1410, s: 1.05 }, { x: 1040, y: 735, s: 0.9 },
    { x: 745, y: 695, s: 0.85 }, { x: 1445, y: 695, s: 0.85 }, { x: 1020, y: 840, s: 0.9 }
  ];

  // Khách NPC đi dạo / ăn trong quán
  const AMBIENT_NPCS = [
    { name: 'Cô Ba', x: 960, y: 420, homeX: 980, homeY: 420, shirt: '#e76f51', hair: '#2c221e', hat: 'straw', skin: '#f0c29e', phase: 0.5 },
    { name: 'Chú Tư', x: 1210, y: 430, homeX: 1200, homeY: 430, shirt: '#264653', hair: '#1f2937', hat: 'cap', skin: '#d9a074', phase: 1.9 },
    { name: 'Bé Na', x: 1040, y: 740, homeX: 1060, homeY: 735, shirt: '#f43f5e', hair: '#5c3c24', hat: 'none', skin: '#f9d7c0', phase: 3.1 },
    { name: 'Trader Minh', x: 1740, y: 500, homeX: 1750, homeY: 505, shirt: '#0284c7', hair: '#1f2937', hat: 'none', skin: '#f0c29e', phase: 4.4 },
    { name: 'Kỹ sư Lan', x: 560, y: 1030, homeX: 570, homeY: 1035, shirt: '#0d9488', hair: '#2c221e', hat: 'none', skin: '#f9d7c0', phase: 2.2 },
    { name: 'Lão Ngư', x: 1420, y: 1125, homeX: 1420, homeY: 1125, shirt: '#b45309', hair: '#64748b', hat: 'straw', skin: '#d9a074', phase: 5.5 }
  ];

  function createWorldRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const cam = { x: 1080, y: 720, zoom: 1 };
    const floatingTexts = [];
    const raindrops = Array.from({ length: 70 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 900,
      len: 10 + Math.random() * 12,
      spd: 380 + Math.random() * 160
    }));
    const embers = Array.from({ length: 18 }, () => ({
      x: (Math.random() - 0.5) * 40,
      y: Math.random() * -55,
      r: 2 + Math.random() * 3,
      spd: 22 + Math.random() * 30
    }));
    let hoveredPlot = -1;
    let time = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(320, Math.round(rect.width * dpr));
      canvas.height = Math.max(240, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cam.zoom = rect.width < 680 ? 0.72 : rect.width < 1024 ? 0.88 : 1.0;
    }

    function addFloatingText(x, y, text, color = '#15803d') {
      floatingTexts.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
    }

    function screenToWorld(sx, sy) {
      const rect = canvas.getBoundingClientRect();
      const wx = (sx - rect.width / 2) / cam.zoom + cam.x;
      const wy = (sy - rect.height / 2) / cam.zoom + cam.y;
      return { x: wx, y: wy };
    }

    function getPlotRect(index) {
      const col = index % PLOT_COLS;
      const row = Math.floor(index / PLOT_COLS);
      return {
        x: PLOT_START_X + col * (PLOT_SIZE + PLOT_GAP),
        y: PLOT_START_Y + row * (PLOT_SIZE + PLOT_GAP),
        w: PLOT_SIZE,
        h: PLOT_SIZE
      };
    }

    function hitTest(sx, sy, plotsCount) {
      const p = screenToWorld(sx, sy);
      // 1. Kiểm tra click ô đất nông trại
      for (let i = 0; i < plotsCount; i++) {
        const r = getPlotRect(i);
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          return { type: 'plot', index: i, worldPos: p };
        }
      }
      // 2. Kiểm tra click cổng công trình để mở UI nhanh
      const portals = [
        { zone: 'restaurant', x: 960, y: 170, w: 300, h: 175 },
        { zone: 'finance', x: 1620, y: 160, w: 340, h: 240 },
        { zone: 'token', x: 350, y: 860, w: 420, h: 270 },
        { zone: 'entertainment', x: 1200, y: 920, w: 720, h: 360 }
      ];
      for (const pt of portals) {
        if (p.x >= pt.x && p.x <= pt.x + pt.w && p.y >= pt.y && p.y <= pt.y + pt.h) {
          return { type: 'zone_portal', zone: pt.zone, worldPos: p };
        }
      }
      return { type: 'ground', worldPos: p };
    }

    function setHover(sx, sy, plotsCount) {
      const p = screenToWorld(sx, sy);
      hoveredPlot = -1;
      for (let i = 0; i < plotsCount; i++) {
        const r = getPlotRect(i);
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
          hoveredPlot = i;
          break;
        }
      }
      return hoveredPlot;
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawTree(x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      const sway = Math.sin(time * 1.4 + x * 0.02) * 2.5;
      // Bóng
      ctx.fillStyle = 'rgba(20, 45, 25, 0.16)';
      ctx.beginPath();
      ctx.ellipse(6, 18, 28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Thân cây
      ctx.fillStyle = '#7c4a2d';
      roundRect(-7, -8, 14, 28, 4);
      ctx.fill();
      // Tán lá nhiều lớp
      ctx.fillStyle = '#2d7a3e';
      ctx.beginPath(); ctx.arc(sway, -22, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f9c4e';
      ctx.beginPath(); ctx.arc(-14 + sway * 0.8, -12, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15 + sway * 0.8, -14, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#65bf5f';
      ctx.beginPath(); ctx.arc(-6 + sway, -30, 14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawAvatar(x, y, opts) {
      const {
        name = 'Bạn',
        avatar = { skin: '#f9d7c0', hair: '#2c221e', shirt: '#2a9d8f', hat: 'straw' },
        dir = 'down',
        moving = false,
        isSelf = false,
        chatText = null,
        emote = null,
        level = 1,
        bobPhase = 0
      } = opts;

      const walk = moving ? Math.sin(time * 12 + bobPhase) * 4.5 : Math.sin(time * 2.6 + bobPhase) * 1.1;
      const legSwing = moving ? Math.sin(time * 12 + bobPhase) * 5 : 0;

      ctx.save();
      ctx.translate(x, y);

      // Bóng chân
      ctx.fillStyle = 'rgba(15, 35, 20, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 18, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Vòng sáng người chơi hiện tại
      if (isSelf) {
        ctx.strokeStyle = 'rgba(255, 245, 175, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 18, 21 + Math.sin(time * 4) * 2, 9.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Chân
      ctx.fillStyle = '#334155';
      roundRect(-8, 6 + legSwing * 0.4, 6.5, 12, 3); ctx.fill();
      roundRect(1.5, 6 - legSwing * 0.4, 6.5, 12, 3); ctx.fill();

      // Thân áo
      ctx.fillStyle = avatar.shirt || '#2a9d8f';
      roundRect(-11, -10 + walk * 0.35, 22, 20, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Cổ áo
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(-4, -9 + walk * 0.35);
      ctx.lineTo(0, -4 + walk * 0.35);
      ctx.lineTo(4, -9 + walk * 0.35);
      ctx.fill();

      // Đầu chibi to dễ thương kiểu Avatar
      const headY = -22 + walk * 0.45;
      ctx.fillStyle = avatar.skin || '#f9d7c0';
      ctx.beginPath();
      ctx.arc(0, headY, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,35,20,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Tóc
      ctx.fillStyle = avatar.hair || '#2c221e';
      ctx.beginPath();
      ctx.arc(0, headY - 3, 14.8, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fill();
      if (dir !== 'up') {
        // Mái tóc
        ctx.beginPath();
        ctx.moveTo(-14, headY - 5);
        ctx.quadraticCurveTo(-5, headY - 12, 0, headY - 6);
        ctx.quadraticCurveTo(7, headY - 13, 14, headY - 4);
        ctx.lineTo(14, headY - 10);
        ctx.lineTo(-14, headY - 10);
        ctx.closePath();
        ctx.fill();

        // Mắt
        const eyeOff = dir === 'left' ? -3 : dir === 'right' ? 3 : 0;
        ctx.fillStyle = '#1f2937';
        ctx.beginPath(); ctx.arc(-4.5 + eyeOff, headY + 1, 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(4.5 + eyeOff, headY + 1, 2.1, 0, Math.PI * 2); ctx.fill();
        // Ánh sáng mắt
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-3.9 + eyeOff, headY + 0.3, 0.75, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(5.1 + eyeOff, headY + 0.3, 0.75, 0, Math.PI * 2); ctx.fill();
        // Má hồng
        ctx.fillStyle = 'rgba(244, 114, 130, 0.35)';
        ctx.beginPath(); ctx.ellipse(-8 + eyeOff, headY + 5, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(8 + eyeOff, headY + 5, 3, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        // Miệng cười
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(eyeOff, headY + 5.2, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      // Mũ
      if (avatar.hat === 'straw') {
        // Nón lá Việt Nam
        ctx.fillStyle = '#f3d37a';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, headY - 26);
        ctx.lineTo(-22, headY - 6);
        ctx.quadraticCurveTo(0, headY - 1, 22, headY - 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (avatar.hat === 'cap') {
        ctx.fillStyle = '#2563eb';
        ctx.beginPath(); ctx.arc(0, headY - 6, 14.5, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(dir === 'left' ? -18 : -4, headY - 8, 20, 4.5);
      } else if (avatar.hat === 'chef') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(-6, headY - 19, 7, 0, Math.PI * 2);
        ctx.arc(0, headY - 22, 8.5, 0, Math.PI * 2);
        ctx.arc(6, headY - 19, 7, 0, Math.PI * 2);
        ctx.fill();
        roundRect(-12, headY - 16, 24, 9, 3);
        ctx.fill(); ctx.stroke();
      } else if (avatar.hat === 'crown') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-10, headY - 11);
        ctx.lineTo(-12, headY - 24);
        ctx.lineTo(-4, headY - 17);
        ctx.lineTo(0, headY - 27);
        ctx.lineTo(4, headY - 17);
        ctx.lineTo(12, headY - 24);
        ctx.lineTo(10, headY - 11);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }

      // Nhãn tên + cấp độ
      ctx.font = '600 11.5px "Be Vietnam Pro", system-ui, sans-serif';
      const label = isSelf ? `${name} (Lv.${level})` : name;
      const tw = ctx.measureText(label).width;
      const pillY = headY - (avatar.hat && avatar.hat !== 'none' ? 37 : 26);
      ctx.fillStyle = isSelf ? 'rgba(20, 83, 45, 0.88)' : 'rgba(15, 23, 42, 0.72)';
      roundRect(-tw / 2 - 7, pillY - 9, tw + 14, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#fefce8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, pillY);

      // Cảm xúc nổi
      if (emote) {
        ctx.font = '20px system-ui, sans-serif';
        ctx.fillText(emote, 0, pillY - 22 + Math.sin(time * 8) * 3);
      }

      // Bong bóng chat trên đầu
      if (chatText) {
        ctx.font = '500 11.5px "Be Vietnam Pro", system-ui, sans-serif';
        const showTxt = chatText.length > 34 ? chatText.slice(0, 33) + '…' : chatText;
        const cw = ctx.measureText(showTxt).width;
        const by = pillY - 28;
        ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.lineWidth = 1.2;
        roundRect(-cw / 2 - 9, by - 12, cw + 18, 22, 8);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillText(showTxt, 0, by - 1);
      }

      ctx.restore();
    }

    function drawZoneSign(x, y, icon, title, subtitle, bg = '#fffbeb', accent = '#15803d') {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      roundRect(x - 102, y + 3, 208, 42, 11);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      roundRect(x - 105, y, 210, 42, 11);
      ctx.fill(); ctx.stroke();

      ctx.font = '700 13.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${icon} ${title}`, x, y + 15);
      ctx.font = '500 10.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(subtitle, x, y + 31);
      ctx.restore();
    }

    function drawRoadsAndGround() {
      // Cỏ nền tươi ấm có họa tiết mảng nhẹ
      ctx.fillStyle = '#7ec068';
      ctx.fillRect(0, 0, C.WORLD_WIDTH, C.WORLD_HEIGHT);

      // Các mảng cỏ đan xen tự nhiên
      ctx.fillStyle = '#74b65f';
      for (let i = 0; i < 16; i++) {
        const gx = (i * 317) % C.WORLD_WIDTH;
        const gy = (i * 223) % C.WORLD_HEIGHT;
        ctx.beginPath();
        ctx.ellipse(gx, gy, 150, 90, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Đường đá lát chính nối 5 khu vực
      ctx.fillStyle = '#e5d3b3';
      roundRect(0, 680, C.WORLD_WIDTH, 96, 10); ctx.fill();
      roundRect(1020, 0, 120, C.WORLD_HEIGHT, 10); ctx.fill();
      roundRect(700, 320, 100, 400, 10); ctx.fill();
      roundRect(1400, 320, 100, 400, 10); ctx.fill();

      // Viền đường
      ctx.strokeStyle = '#c4ae86';
      ctx.lineWidth = 4;
      ctx.strokeRect(-4, 680, C.WORLD_WIDTH + 8, 96);

      // Quảng trường trung tâm hình tròn
      ctx.fillStyle = '#efe2c6';
      ctx.beginPath();
      ctx.arc(1080, 728, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9b288';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Đài phun nước trung tâm
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(1080, 728, 44, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      const r1 = 12 + (time * 20) % 28;
      ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - r1 / 40)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(1080, 728, r1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(1080, 728, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(1080, 728, 5 + Math.sin(time * 9) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawFarmZone(playerState, isRaining) {
      // Nền đất nông trại ấm áp + hàng rào gỗ
      ctx.fillStyle = '#95c973';
      roundRect(80, 110, 620, 540, 26); ctx.fill();
      ctx.strokeStyle = '#8a5a36';
      ctx.lineWidth = 8;
      ctx.stroke();

      // Nhà kho mái ngói đỏ
      ctx.fillStyle = '#fef3c7';
      roundRect(150, 130, 175, 92, 8); ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#b94a33';
      ctx.beginPath();
      ctx.moveTo(132, 160);
      ctx.lineTo(237, 102);
      ctx.lineTo(342, 160);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Cửa gỗ
      ctx.fillStyle = '#78350f';
      roundRect(216, 172, 42, 50, 4); ctx.fill();

      // Chuồng vật nuôi bên phải nông trại
      ctx.fillStyle = '#d6be8a';
      roundRect(515, 255, 160, 260, 14); ctx.fill();
      ctx.strokeStyle = '#8a5a36'; ctx.lineWidth = 4; ctx.stroke();
      ctx.font = '600 12px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#451a03';
      ctx.textAlign = 'center';
      ctx.fillText('Trang trại chăn nuôi', 595, 278);

      // Vẽ gà / bò của người chơi
      const animals = playerState.animals || [];
      animals.forEach((an, idx) => {
        const ax = 548 + (idx % 2) * 82 + Math.sin(time * 1.4 + idx) * 14;
        const ay = 320 + Math.floor(idx / 2) * 62 + Math.cos(time * 1.1 + idx) * 7;
        ctx.font = an.type === 'cow' ? '34px system-ui, sans-serif' : '26px system-ui, sans-serif';
        ctx.fillText(an.type === 'cow' ? '🐄' : '🐔', ax, ay);
        if (an.ready) {
          ctx.font = '18px system-ui, sans-serif';
          ctx.fillText(an.type === 'cow' ? '🥛' : '🥚', ax + 18, ay - 18 + Math.sin(time * 6) * 3);
        }
      });

      // Các ô đất trồng cây
      const plots = playerState.plots || [];
      const now = Date.now();
      for (let i = 0; i < plots.length; i++) {
        const p = plots[i];
        const r = getPlotRect(i);
        const isHover = i === hoveredPlot;

        // Nền đất
        ctx.fillStyle = !p.unlocked
          ? '#a89f8d'
          : (p.watered || isRaining)
            ? '#6b4226'
            : '#8d5b37';
        roundRect(r.x, r.y, r.w, r.h, 11);
        ctx.fill();
        ctx.strokeStyle = isHover ? '#fde047' : p.unlocked ? '#4d2c17' : '#6b7280';
        ctx.lineWidth = isHover ? 3.5 : 2;
        ctx.stroke();

        // Luống cày
        if (p.unlocked) {
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          for (let ry = 16; ry <= 56; ry += 16) {
            roundRect(r.x + 8, r.y + ry, r.w - 16, 5, 2.5);
            ctx.fill();
          }
        }

        if (!p.unlocked) {
          ctx.font = '20px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('🔒', r.x + r.w / 2, r.y + r.h / 2 - 6);
          ctx.font = '600 10px "Be Vietnam Pro", system-ui, sans-serif';
          ctx.fillStyle = '#f8fafc';
          ctx.fillText('Mở ô', r.x + r.w / 2, r.y + r.h / 2 + 16);
        } else if (p.cropId) {
          const crop = C.CROPS[p.cropId];
          const progress = Math.min(1, Math.max(0, (now - p.plantedAt) / (p.durationMs || crop.growSec * 1000)));
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2 - 4;

          if (progress < 0.35) {
            ctx.font = '22px system-ui, sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🌱', cx, cy);
          } else if (progress < 1) {
            ctx.font = '28px system-ui, sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🌿', cx, cy);
          } else {
            // Chín vàng tỏa sáng
            ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
            ctx.beginPath();
            ctx.arc(cx, cy, 24 + Math.sin(time * 5 + i) * 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '32px system-ui, sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(crop.icon, cx, cy + Math.sin(time * 4 + i) * 2);
          }

          // Thanh tiến độ nhỏ phía dưới ô đất
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          roundRect(r.x + 8, r.y + r.h - 12, r.w - 16, 6, 3);
          ctx.fill();
          ctx.fillStyle = progress >= 1 ? '#facc15' : '#4ade80';
          roundRect(r.x + 8, r.y + r.h - 12, (r.w - 16) * progress, 6, 3);
          ctx.fill();
        } else {
          ctx.font = '600 10.5px "Be Vietnam Pro", system-ui, sans-serif';
          ctx.fillStyle = 'rgba(255,248,220,0.75)';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('+ Gieo hạt', r.x + r.w / 2, r.y + r.h / 2);
        }
      }

      drawZoneSign(410, 608, '🌾', 'Nông Trại Avatar', 'Click ô đất để trồng / thu hoạch', '#f7fee7', '#15803d');
    }

    function drawRestaurantZone(playerState) {
      // Sân gạch quán ăn ấm áp
      ctx.fillStyle = '#e8d5c0';
      roundRect(810, 120, 580, 500, 24); ctx.fill();
      ctx.strokeStyle = '#a16244'; ctx.lineWidth = 6; ctx.stroke();

      // Tòa nhà Quán ăn Phố Cổ
      ctx.fillStyle = '#fef3c7';
      roundRect(910, 175, 380, 160, 10); ctx.fill();
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3; ctx.stroke();

      // Mái ngói cong + sọc bạt đỏ kem
      ctx.fillStyle = '#c2410c';
      roundRect(892, 148, 416, 48, 12); ctx.fill();
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3; ctx.stroke();
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#fef9c3';
        ctx.fillRect(906 + i * 39, 194, 39, 18);
      }

      // Đèn lồng Hội An treo lắc lư
      for (let i = 0; i < 5; i++) {
        const lx = 945 + i * 77;
        const sway = Math.sin(time * 2 + i) * 3;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.ellipse(lx + sway, 224, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(lx - 4 + sway, 234, 8, 3);
      }

      // Tên quán
      ctx.font = '700 18px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#7c2d12';
      ctx.textAlign = 'center';
      ctx.fillText(`🍜 QUÁN ĂN PHỐ CỔ • Lv.${playerState.restaurant?.level || 1}`, 1100, 266);
      const cookingCount = (playerState.restaurant?.cooking || []).length;
      ctx.font = '600 12px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#9a3412';
      ctx.fillText(
        cookingCount > 0 ? `🔥 Đang nấu ${cookingCount} món ăn...` : `Danh tiếng: ${playerState.restaurant?.reputation || 0} ⭐`,
        1100, 292
      );

      // Các bàn ăn gỗ ngoài trời
      const tables = [
        { x: 930, y: 405 }, { x: 1100, y: 405 }, { x: 1270, y: 405 },
        { x: 980, y: 495 }, { x: 1220, y: 495 }
      ];
      tables.forEach((t, idx) => {
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.beginPath(); ctx.ellipse(t.x + 3, t.y + 4, 34, 21, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(t.x, t.y, 33, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Món ăn trên bàn
        ctx.font = '18px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(idx % 2 === 0 ? '🍲' : '🥗', t.x, t.y - 2);
      });

      drawZoneSign(1100, 565, '🍜', 'Quán Ăn Phố Cổ', 'Click để nấu ăn & mở rộng bàn', '#fff7ed', '#c2410c');
    }

    function drawFinanceZone(market) {
      // Quảng trường đá cẩm thạch tài chính
      ctx.fillStyle = '#dce7ee';
      roundRect(1490, 120, 620, 520, 24); ctx.fill();
      ctx.strokeStyle = '#335c75'; ctx.lineWidth = 5; ctx.stroke();

      // Tháp Kính & Đồng
      ctx.fillStyle = '#1e3a4c';
      roundRect(1600, 150, 400, 235, 16); ctx.fill();
      ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 4; ctx.stroke();

      // Ô cửa kính phản quang
      ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.fillRect(1622 + c * 60, 174 + r * 36, 46, 24);
        }
      }

      // Bảng LED hiển thị giá trực tiếp trên mặt tòa nhà
      ctx.fillStyle = '#0f172a';
      roundRect(1618, 290, 364, 58, 8); ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();

      if (market && market.assets) {
        const showIds = ['BTC', 'XAU', 'AVT', 'TECH'];
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        showIds.forEach((id, i) => {
          const a = market.assets[id];
          if (!a) return;
          const up = a.changePct >= 0;
          const tx = 1632 + (i % 2) * 176;
          const ty = 312 + Math.floor(i / 2) * 24;
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(`${a.id} ${a.price}`, tx, ty);
          ctx.fillStyle = up ? '#4ade80' : '#f87171';
          ctx.fillText(`${up ? '+' : ''}${a.changePct}%`, tx + 106, ty);
        });
      }

      ctx.font = '700 15px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText('🏛️ SÀN CHỨNG KHOÁN • COIN • VÀNG', 1800, 370);

      // Tượng bò vàng mini phía trước
      ctx.font = '38px system-ui, sans-serif';
      ctx.fillText('🐂', 1730, 445);
      ctx.fillText('🪙', 1870, 445);

      drawZoneSign(1800, 565, '📈', 'Trung Tâm Tài Chính', 'Click để xem nến OHLC & giao dịch', '#f0f9ff', '#0369a1');
    }

    function drawTokenZone(tokenSummary) {
      // Nền quảng trường Token hóa
      ctx.fillStyle = '#ede4cc';
      roundRect(140, 810, 820, 540, 26); ctx.fill();
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 6; ctx.stroke();

      // Vòng tròn phát hành 1 tỷ AVT trên nền đá
      const cx = 550;
      const cy = 1010;
      const mintedPct = (tokenSummary?.mintProgressPct || 23) / 100;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 22;
      ctx.beginPath(); ctx.arc(cx, cy, 128, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 128, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * mintedPct);
      ctx.stroke();

      // Bệ tinh thể AVT ở giữa
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Token AVT quay bồng bềnh
      const floatY = Math.sin(time * 3) * 8;
      const scaleX = Math.max(0.25, Math.abs(Math.cos(time * 1.4)));
      ctx.save();
      ctx.translate(cx, cy - 10 + floatY);
      ctx.scale(scaleX, 1);
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#854d0e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#422006';
      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AVT', 0, 1);
      ctx.restore();

      ctx.font = '700 13px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#78350f';
      ctx.textAlign = 'center';
      ctx.fillText(`Cung: 1 Tỷ • Epoch ${tokenSummary?.epoch || 3} • Độ khó x${tokenSummary?.difficulty || 1}`, cx, cy + 52);

      // Lò đốt token chống lạm phát (Burn Furnace)
      ctx.fillStyle = '#44403c';
      roundRect(235, 975, 92, 74, 18); ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath(); ctx.arc(281, 985, 28 + Math.sin(time * 10) * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(281, 982, 16 + Math.cos(time * 12) * 2, 0, Math.PI * 2); ctx.fill();
      for (const e of embers) {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
        ctx.beginPath();
        ctx.arc(281 + e.x, 975 + e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = '700 11.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#9a3412';
      ctx.fillText('🔥 Lò Đốt Chống Lạm Phát', 281, 1072);

      // Bảng RWA Token hóa tài sản
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 3;
      roundRect(755, 945, 165, 118, 12); ctx.fill(); ctx.stroke();
      ctx.font = '700 12.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#78350f';
      ctx.fillText('📜 Token Hóa RWA', 837, 970);
      ctx.font = '500 11px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#451a03';
      ctx.fillText('dFARM • eBIST', 837, 996);
      ctx.fillText('pPLAZ • gAVT', 837, 1016);
      ctx.fillStyle = '#15803d';
      ctx.fillText('Cổ tức thực mỗi chu kỳ', 837, 1042);

      drawZoneSign(550, 1265, '🪙', 'Tháp Token Hóa 1 Tỷ AVT', 'Click để Stake, Đốt & Token hóa RWA', '#fefce8', '#a16207');
    }

    function drawEntertainmentZone() {
      // Sân lễ hội & cỏ xanh ven hồ
      ctx.fillStyle = '#89c9a8';
      roundRect(1140, 800, 960, 560, 26); ctx.fill();
      ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 5; ctx.stroke();

      // Hồ câu cá gợn sóng
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#d4b483'; ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(1390, 1110, 190, 120, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      // Gợn nước
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const rr = 22 + ((time * 18 + i * 26) % 72);
        ctx.beginPath();
        ctx.ellipse(1360 + i * 22, 1105 + i * 10, rr, rr * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Lá sen
      ctx.fillStyle = '#16a34a';
      ctx.beginPath(); ctx.arc(1290, 1130, 14, 0.2, Math.PI * 1.9); ctx.fill();
      ctx.beginPath(); ctx.arc(1495, 1140, 12, 0.5, Math.PI * 2.1); ctx.fill();

      // Cầu gỗ câu cá
      ctx.fillStyle = '#92400e';
      roundRect(1370, 975, 46, 115, 6); ctx.fill();
      ctx.strokeStyle = '#451a03'; ctx.lineWidth = 2; ctx.stroke();

      // Vòng quay Ferris quay liên tục
      const fx = 1860;
      const fy = 1020;
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(fx - 52, fy + 115); ctx.lineTo(fx, fy); ctx.lineTo(fx + 52, fy + 115);
      ctx.stroke();

      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(fx, fy, 86, 0, Math.PI * 2); ctx.stroke();
      const colors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#14b8a6', '#eab308', '#8b5cf6'];
      for (let i = 0; i < 8; i++) {
        const ang = time * 0.45 + (i * Math.PI) / 4;
        const gx = fx + Math.cos(ang) * 86;
        const gy = fy + Math.sin(ang) * 86;
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(gx, gy); ctx.stroke();
        ctx.fillStyle = colors[i];
        roundRect(gx - 10, gy - 8, 20, 18, 5); ctx.fill();
      }

      // Lều Vòng quay may mắn
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 3;
      roundRect(1625, 1070, 130, 82, 12); ctx.fill(); ctx.stroke();
      ctx.font = '32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎡', 1690, 1110);
      ctx.font = '700 11.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillStyle = '#854d0e';
      ctx.fillText('Vòng Quay & Đoán Xu', 1690, 1138);

      drawZoneSign(1620, 1275, '🎡', 'Khu Giải Trí & Hồ Câu', 'Click để câu cá, quay số & chơi minigame', '#f0fdfa', '#0f766e');
    }

    function render(dt, state) {
      time += dt;
      // Cập nhật embers lò đốt
      for (const e of embers) {
        e.y -= e.spd * dt;
        if (e.y < -65) {
          e.y = -4;
          e.x = (Math.random() - 0.5) * 42;
        }
      }

      // Camera đi theo người chơi mượt mà (lerp)
      const me = state.player;
      const rect = canvas.getBoundingClientRect();
      const targetX = Math.max(rect.width / (2 * cam.zoom), Math.min(C.WORLD_WIDTH - rect.width / (2 * cam.zoom), me.x));
      const targetY = Math.max(rect.height / (2 * cam.zoom), Math.min(C.WORLD_HEIGHT - rect.height / (2 * cam.zoom), me.y));
      cam.x += (targetX - cam.x) * Math.min(1, dt * 6);
      cam.y += (targetY - cam.y) * Math.min(1, dt * 6);

      ctx.save();
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.translate(rect.width / 2, rect.height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      drawRoadsAndGround();
      drawFarmZone(state, state.weather === 'rain');
      drawRestaurantZone(state);
      drawFinanceZone(state.market);
      drawTokenZone(state.tokenSummary);
      drawEntertainmentZone();

      // Cây xanh trang trí
      for (const tr of TREES) drawTree(tr.x, tr.y, tr.s);

      // Thu thập & sắp xếp depth Y cho toàn bộ nhân vật (NPC + người chơi online + bản thân)
      const renderables = [];

      // NPC thị trấn
      for (const npc of AMBIENT_NPCS) {
        const nx = npc.homeX + Math.sin(time * 0.45 + npc.phase) * 26;
        const ny = npc.homeY + Math.cos(time * 0.35 + npc.phase) * 14;
        renderables.push({
          y: ny,
          draw: () => drawAvatar(nx, ny, {
            name: npc.name,
            avatar: npc,
            dir: 'down',
            moving: true,
            isSelf: false,
            bobPhase: npc.phase
          })
        });
      }

      // Người chơi khác trên server 100 người
      if (state.remotePlayers) {
        for (const rp of state.remotePlayers.values()) {
          const chat = state.chatBubbles.get(rp.id);
          renderables.push({
            y: rp.y,
            draw: () => drawAvatar(rp.x, rp.y, {
              name: rp.name,
              avatar: rp.avatar,
              dir: rp.dir || 'down',
              moving: rp.moving || false,
              isSelf: false,
              emote: rp.emote && rp.emoteUntil > Date.now() ? rp.emote : null,
              chatText: chat && chat.until > Date.now() ? chat.text : null,
              level: rp.level || 1
            })
          });
        }
      }

      // Bản thân người chơi
      const myChat = state.chatBubbles.get(me.id);
      renderables.push({
        y: me.y,
        draw: () => drawAvatar(me.x, me.y, {
          name: me.name,
          avatar: me.avatar,
          dir: me.dir,
          moving: me.moving,
          isSelf: true,
          emote: me.emote && me.emoteUntil > Date.now() ? me.emote : null,
          chatText: myChat && myChat.until > Date.now() ? myChat.text : null,
          level: state.level || 1
        })
      });

      renderables.sort((a, b) => a.y - b.y);
      for (const item of renderables) item.draw();

      // Floating texts (+Xu, +AVT, +XP)
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.life -= dt;
        ft.y -= 36 * dt;
        if (ft.life <= 0) {
          floatingTexts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life / 0.5);
        ctx.font = '800 14.5px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();

      // Hiệu ứng thời tiết (Mưa tự tưới cây / Hoàng hôn ấm)
      if (state.weather === 'rain') {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 35, 60, 0.14)';
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (const d of raindrops) {
          d.y += d.spd * dt;
          d.x -= d.spd * 0.18 * dt;
          if (d.y > rect.height) { d.y = -20; d.x = Math.random() * (rect.width + 120); }
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - 4, d.y + d.len);
        }
        ctx.stroke();
        ctx.restore();
      } else if (state.weather === 'golden') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.10)';
        ctx.fillRect(0, 0, rect.width, rect.height);
      }
    }

    resize();
    return {
      resize,
      render,
      hitTest,
      setHover,
      addFloatingText,
      getPlotRect,
      setCamera: (x, y) => { cam.x = x; cam.y = y; }
    };
  }

  root.AVT_WORLD = { createWorldRenderer };
})(window);
