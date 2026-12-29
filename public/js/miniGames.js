/**
 * public/js/miniGames.js
 * Các mini-game tại Khu Giải Trí:
 * 1. Vòng Quay May Mắn (có phí đốt chống lạm phát)
 * 2. Câu Cá Bên Hồ (thanh căn thời gian)
 * 3. Đoán Xu Cao / Thấp (Hi-Lo)
 */
(function (root) {
  const WHEEL_SLICES = [
    { label: '+150 Xu', color: '#fde68a', reward: { coins: 150 } },
    { label: '+2 AVT', color: '#bbf7d0', reward: { avt: 2 } },
    { label: 'Đốt 10%', color: '#fecaca', reward: { burnNote: true } },
    { label: '+600 Xu', color: '#bfdbfe', reward: { coins: 600 } },
    { label: '+5 AVT', color: '#a7f3d0', reward: { avt: 5 } },
    { label: 'Chúc may mắn', color: '#e2e8f0', reward: { xp: 20 } },
    { label: '+1.200 Xu', color: '#fed7aa', reward: { coins: 1200 } },
    { label: 'JACKPOT +20 AVT', color: '#fef08a', reward: { avt: 20, coins: 800 } }
  ];

  function drawWheel(canvas, angle) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = Math.min(canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = size / 2 - 14;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const sliceAng = (Math.PI * 2) / WHEEL_SLICES.length;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (let i = 0; i < WHEEL_SLICES.length; i++) {
      const s = WHEEL_SLICES[i];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, i * sliceAng, (i + 1) * sliceAng);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.rotate(i * sliceAng + sliceAng / 2);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, r - 10, 0);
      ctx.restore();
    }
    ctx.restore();

    // Tâm vòng quay
    ctx.fillStyle = '#b45309';
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '800 11px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('QUAY', cx, cy);

    // Mũi tên chỉ trên đỉnh
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r + 10);
    ctx.lineTo(cx - 10, cy - r - 12);
    ctx.lineTo(cx + 10, cy - r - 12);
    ctx.closePath();
    ctx.fill();
  }

  function pickFish(fishMap, accuracy) {
    // accuracy 0..1: gần tâm thanh căn thì cá càng hiếm
    const list = Object.values(fishMap);
    const boost = accuracy > 0.85 ? 2.6 : accuracy > 0.6 ? 1.4 : 0.7;
    const weighted = list.map((f) => ({
      f,
      w: f.id === 'golden' ? f.weight * boost : f.id === 'lobster' ? f.weight * (0.8 + accuracy) : f.weight
    }));
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * total;
    for (const x of weighted) {
      r -= x.w;
      if (r <= 0) return x.f;
    }
    return list[0];
  }

  root.AVT_MINIGAMES = {
    WHEEL_SLICES,
    drawWheel,
    pickFish
  };
})(window);
