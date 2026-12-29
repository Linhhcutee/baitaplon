/**
 * public/js/chartRenderer.js
 * Vẽ biểu đồ nến OHLCV + đường MA7/MA20 + cột Volume + Crosshair tương tác.
 */
(function (root) {
  function drawCandlestickChart(canvas, asset, hoverIndex = -1) {
    if (!canvas || !asset || !asset.candles || !asset.candles.length) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, rect.width);
    const h = Math.max(180, rect.height);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Nền giấy sáng sạch kiểu TradingView Light
    ctx.fillStyle = '#fcfbf7';
    ctx.fillRect(0, 0, w, h);

    const candles = asset.candles.slice(-55);
    const pad = { top: 20, right: 64, bottom: 26, left: 10 };
    const cw = w - pad.left - pad.right;
    const ch = h - pad.top - pad.bottom;
    const priceH = ch * 0.78;
    const volH = ch * 0.18;

    let minP = Infinity;
    let maxP = -Infinity;
    let maxV = 1;
    for (const c of candles) {
      if (c.l < minP) minP = c.l;
      if (c.h > maxP) maxP = c.h;
      if (c.v > maxV) maxV = c.v;
    }
    const range = Math.max(minP * 0.01, maxP - minP);
    minP -= range * 0.08;
    maxP += range * 0.08;
    const yOf = (p) => pad.top + ((maxP - p) / (maxP - minP)) * priceH;

    // Lưới ngang mảnh
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    for (let i = 0; i <= 4; i++) {
      const p = minP + ((maxP - minP) * i) / 4;
      const y = yOf(p);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
      const fmt = p >= 1000 ? p.toFixed(0) : p >= 10 ? p.toFixed(2) : p.toFixed(4);
      ctx.fillText(fmt, w - pad.right + 6, y + 3);
    }

    const step = cw / candles.length;
    const bodyW = Math.max(3, Math.min(10, step * 0.62));

    // Cột Volume
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const x = pad.left + i * step + step / 2;
      const vh = (c.v / maxV) * volH;
      const up = c.c >= c.o;
      ctx.fillStyle = up ? 'rgba(22, 163, 74, 0.28)' : 'rgba(220, 38, 38, 0.28)';
      ctx.fillRect(x - bodyW / 2, pad.top + ch - vh, bodyW, vh);
    }

    // Nến OHLC
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const x = pad.left + i * step + step / 2;
      const up = c.c >= c.o;
      const color = up ? '#15803d' : '#dc2626';
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, yOf(c.h));
      ctx.lineTo(x, yOf(c.l));
      ctx.stroke();

      const top = yOf(Math.max(c.o, c.c));
      const bot = yOf(Math.min(c.o, c.c));
      ctx.fillRect(x - bodyW / 2, top, bodyW, Math.max(2, bot - top));
    }

    // Đường trung bình động MA7 & MA20
    function drawMA(period, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < candles.length; i++) {
        if (i < period - 1) continue;
        let sum = 0;
        for (let k = i - period + 1; k <= i; k++) sum += candles[k].c;
        const x = pad.left + i * step + step / 2;
        const y = yOf(sum / period);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    drawMA(7, '#0284c7');
    drawMA(20, '#d97706');

    // Đường giá hiện tại
    const lastY = yOf(asset.price);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = asset.changePct >= 0 ? '#15803d' : '#dc2626';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(pad.left, lastY); ctx.lineTo(w - pad.right, lastY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = asset.changePct >= 0 ? '#15803d' : '#dc2626';
    ctx.fillRect(w - pad.right + 2, lastY - 9, pad.right - 4, 18);
    ctx.fillStyle = '#fff';
    const curFmt = asset.price >= 1000 ? asset.price.toFixed(0) : asset.price >= 10 ? asset.price.toFixed(2) : asset.price.toFixed(4);
    ctx.fillText(curFmt, w - pad.right + 6, lastY + 3.5);

    // Chú thích MA
    ctx.fillStyle = '#0284c7';
    ctx.fillText('MA7', pad.left + 6, 13);
    ctx.fillStyle = '#d97706';
    ctx.fillText('MA20', pad.left + 40, 13);

    // Crosshair tooltip khi di chuột
    if (hoverIndex >= 0 && hoverIndex < candles.length) {
      const c = candles[hoverIndex];
      const hx = pad.left + hoverIndex * step + step / 2;
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.4)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, pad.top); ctx.lineTo(hx, pad.top + ch); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`O:${c.o} H:${c.h} L:${c.l} C:${c.c} V:${c.v}`, pad.left + 84, 13);
    }
  }

  root.AVT_CHART = { drawCandlestickChart };
})(window);
