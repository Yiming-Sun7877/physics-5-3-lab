// Station 3 (Bright 2D Synchronized Track + Dual s-t & v-t Graphs): s-t 与 v-t 双图像互译破坑台
export const S3_CODE = `
const Station3 = (() => {
  let canvas, ctrlEl;
  let rafId = 0, lastTs = 0, disposed = false;

  // 4 signature Jiangsu exam traps!
  const SCENARIOS = {
    slope: {
      title: "① 斜率对比：甲(4 m/s) vs 乙(2 m/s) 同起点出发",
      tMax: 10, sMax: 45, vMax: 6,
      carA: { name: "甲车", color: "#0284c7", s: (t) => 4 * t, v: (t) => 4 },
      carB: { name: "乙车", color: "#d97706", s: (t) => 2 * t, v: (t) => 2 },
      keyNote: "在 s-t 图中，图线越陡（倾斜程度越大），速度越大；在 v-t 图中，水平线越高，速度越大！",
      trap: "千万别把 s-t 图里的斜线当成“爬上坡”！跑道是绝对水平的直线！"
    },
    flat: {
      title: "② 横线头号大坑：s-t 水平线(静止) vs v-t 水平线(匀速)",
      tMax: 10, sMax: 45, vMax: 6,
      carA: { name: "甲(静止在20m)", color: "#e11d48", s: (t) => 20, v: (t) => 0 },
      carB: { name: "乙(匀速3m/s)", color: "#059669", s: (t) => 3 * t, v: (t) => 3 },
      keyNote: "红车甲的 s-t 线是平的 → 路程一直停在 20 m → 静止（v = 0）！绿车乙的 v-t 线是平的 → 速度一直是 3 m/s → 匀速！",
      trap: "读图第一步必须【先看纵轴是 s 还是 v】！同样一条水平线，在 s-t 是静止，在 v-t 是匀速！"
    },
    cross: {
      title: "③ 交点大反转：s-t 交点 = 相遇 ｜ v-t 交点 = 速度相等",
      tMax: 10, sMax: 45, vMax: 6,
      // Car A starts at s=0 with v=4 m/s; Car B starts ahead at s=12m with v=2 m/s -> Meet at t=6s, s=24m!
      carA: { name: "甲(从0追赶,4m/s)", color: "#0284c7", s: (t) => 4 * t, v: (t) => 4 },
      carB: { name: "乙(前12m起跑,2m/s)", color: "#d97706", s: (t) => 12 + 2 * t, v: (t) => 2 },
      keyNote: "t = 6 s 时两车在 s-t 图相交于 s = 24 m → 说明此时甲车恰好追上乙车（相遇）！但两车速度始终不相等（4 ≠ 2）！",
      trap: "口诀：s-t 交点表示“同一位置相遇”；v-t 交点只表示“此刻速度一样”，并不一定相遇！"
    },
    rest: {
      title: "④ 折线休息坑：走 4 s(20 m) → 休息 3 s → 再走 3 s(15 m)",
      tMax: 10, sMax: 45, vMax: 6,
      carA: {
        name: "小明(中途休息3s)", color: "#7c3aed",
        s: (t) => t <= 4 ? 5 * t : (t <= 7 ? 20 : 20 + 5 * (t - 7)),
        v: (t) => t <= 4 ? 5 : (t <= 7 ? 0 : 5)
      },
      carB: { name: "匀速参照(3.5m/s)", color: "#059669", s: (t) => 3.5 * t, v: (t) => 3.5 },
      keyNote: "4~7 s 水平段小明在原地休息（v = 0）！求 0~10 s 全程平均速度时，休息的 3 s 必须算进总时间：v = 35 m / 10 s = 3.5 m/s！",
      trap: "绝对不能漏掉休息的 3 s 而用 35 ÷ 7 = 5 m/s！"
    }
  };

  const state = {
    sc: "flat",
    tCur: 5.0,
    playing: false,
    revealed: false
  };

  function draw() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth || 720, H = canvas.clientHeight || 455;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const spec = SCENARIOS[state.sc];
    const t = state.tCur;
    const sA = spec.carA.s(t), vA = spec.carA.v(t);
    const sB = spec.carB.s(t), vB = spec.carB.v(t);

    // Header (two clean rows so title & live readout NEVER overlap!)
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 13.8px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(spec.title, 14, 21);

    // === TOP TRACK: REAL HORIZONTAL STRAIGHT ROAD ===
    const rx0 = 56, rx1 = W - 46, roadY = 82;
    const toRX = (s) => rx0 + (s / spec.sMax) * (rx1 - rx0);

    ctx.fillStyle = "#0369a1"; ctx.font = "bold 11.5px ui-monospace, monospace"; ctx.textAlign = "left";
    ctx.fillText(\`⏱ t = \${t.toFixed(1)} s ｜ 甲: s = \${sA.toFixed(1)} m, v = \${vA.toFixed(1)} m/s ｜ 乙: s = \${sB.toFixed(1)} m, v = \${vB.toFixed(1)} m/s\`, 16, 40);

    ctx.fillStyle = "#f1f5f9"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(rx0 - 14, roadY - 30, (rx1 - rx0) + 28, 60, 10); ctx.fill(); ctx.stroke();

    // Scale ticks along road (0, 10, 20, 30, 40 m)
    for (let m = 0; m <= 40; m += 10) {
      const x = toRX(m);
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, roadY - 26); ctx.lineTo(x, roadY + 26); ctx.stroke();
      ctx.fillStyle = "#64748b"; ctx.font = "bold 10px Arial, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(m + "m", x, roadY + 42);
    }

    // Draw Car A (upper lane) & Car B (lower lane)
    const drawCar = (x, y, col, label) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.roundRect(x - 16, y - 9, 32, 17, 5); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.font = "bold 9.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(label, x, y + 3);
    };
    drawCar(toRX(sA), roadY - 12, spec.carA.color, "甲");
    drawCar(toRX(sB), roadY + 12, spec.carB.color, "乙");

    // === BOTTOM DUAL GRAPHS SIDE BY SIDE: LEFT = s-t, RIGHT = v-t ===
    const gTop = 166, gBot = 382, gH = gBot - gTop;
    const gap = 58;
    const gW = (W - 96 - gap) / 2;

    const drawPlot = (ox, title, yLabel, yMax, fnA, fnB, isST) => {
      const toX = (tt) => ox + (tt / spec.tMax) * gW;
      const toY = (val) => gBot - (val / yMax) * gH;

      // Card background
      ctx.fillStyle = "#fafafa"; ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(ox - 34, gTop - 28, gW + 52, gH + 58, 10); ctx.fill(); ctx.stroke();

      ctx.fillStyle = isST ? "#0369a1" : "#be123c";
      ctx.font = "bold 12.5px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(title, ox + gW / 2, gTop - 10);

      // Grid
      ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
      for (let tt = 2; tt <= 10; tt += 2) {
        ctx.beginPath(); ctx.moveTo(toX(tt), gTop); ctx.lineTo(toX(tt), gBot); ctx.stroke();
      }
      const yStep = isST ? 10 : 1;
      for (let yy = yStep; yy <= yMax; yy += yStep) {
        ctx.beginPath(); ctx.moveTo(ox, toY(yy)); ctx.lineTo(ox + gW, toY(yy)); ctx.stroke();
      }

      // Axes
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox, gTop - 4); ctx.lineTo(ox, gBot); ctx.lineTo(ox + gW + 8, gBot);
      ctx.stroke();

      ctx.fillStyle = "#334155"; ctx.font = "bold 10px Arial, sans-serif";
      ctx.textAlign = "right";
      for (let yy = 0; yy <= yMax; yy += (isST ? 10 : 2)) {
        ctx.fillText(String(yy), ox - 5, toY(yy) + 3.5);
      }
      ctx.fillStyle = isST ? "#0369a1" : "#be123c";
      ctx.fillText(yLabel, ox + 16, gTop - 8);

      ctx.fillStyle = "#334155"; ctx.textAlign = "center";
      for (let tt = 0; tt <= 10; tt += 2) ctx.fillText(String(tt), toX(tt), gBot + 14);
      ctx.fillText("t/s", ox + gW + 14, gBot + 3);

      // Full curve (faded) + traced up to tCur (bold!)
      const traceCurve = (fn, col) => {
        ctx.save();
        ctx.strokeStyle = col; ctx.globalAlpha = 0.25; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k <= 100; k++) {
          const tt = (k / 100) * spec.tMax;
          const px = toX(tt), py = toY(fn(tt));
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.globalAlpha = 1.0; ctx.lineWidth = 3.2;
        ctx.beginPath();
        const steps = Math.max(2, Math.round((t / spec.tMax) * 100));
        for (let k = 0; k <= steps; k++) {
          const tt = (k / 100) * spec.tMax;
          const px = toX(tt), py = toY(fn(tt));
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      };
      traceCurve(fnA, spec.carA.color);
      traceCurve(fnB, spec.carB.color);

      // Vertical time cursor line
      const tx = toX(t);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "#475569"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(tx, gTop); ctx.lineTo(tx, gBot); ctx.stroke();
      ctx.restore();

      // Live dots
      for (const [fn, col] of [[fnA, spec.carA.color], [fnB, spec.carB.color]]) {
        ctx.beginPath(); ctx.arc(tx, toY(fn(t)), 5.2, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke();
      }
    };

    drawPlot(46, "【左图】路程-时间图像 (s-t)", "s/m", spec.sMax, spec.carA.s, spec.carB.s, true);
    drawPlot(46 + gW + gap, "【右图】速度-时间图像 (v-t)", "v/(m/s)", spec.vMax, spec.carA.v, spec.carB.v, false);

    // Legend & bottom rule bar
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(14, H - 44, W - 28, 34, 9); ctx.fill();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("📌 读图三步铁律：① 先看纵轴是 s 还是 v ！ ② s-t 水平=静止、斜线=匀速 ｜ v-t 水平=匀速 ！ ③ s-t 交点=相遇！", W / 2, H - 22);
  }

  function renderControls() {
    const spec = SCENARIOS[state.sc];
    const guessOn = window.LAB_V2 && window.LAB_V2.isGuessMode() && !state.revealed;
    ctrlEl.innerHTML = \`
      <div class="ctrl-block">
        <div class="ctrl-head"><span>1. 切换 4 大图像毒瘤陷阱</span></div>
        <div class="btn-row cols-2">
          <button class="chip-btn \${state.sc === "slope" ? "active" : ""}" id="s3-c1">① 斜率比快慢</button>
          <button class="chip-btn \${state.sc === "flat" ? "danger active" : ""}" id="s3-c2">② 横线静止/匀速</button>
          <button class="chip-btn \${state.sc === "cross" ? "warn active" : ""}" id="s3-c3">③ 交点相遇坑</button>
          <button class="chip-btn \${state.sc === "rest" ? "active" : ""}" id="s3-c4">④ 中途休息折线</button>
        </div>
      </div>

      <div class="ctrl-block">
        <div class="ctrl-head"><span>2. 拖动时间轴（跑道与双图同步走！）</span><span class="val-blue">\${state.tCur.toFixed(1)} s</span></div>
        <input type="range" id="s3-t" min="0" max="10" step="0.1" value="\${state.tCur}">
        <div class="btn-row cols-2" style="margin-top:6px;">
          <button class="action-btn" id="s3-play">\${state.playing ? "⏸ 暂停发车" : "▶ 双车同步开跑"}</button>
          <button class="chip-btn" id="s3-rst">↺ 回到 t = 0</button>
        </div>
      </div>

      <div class="answer-card \${guessOn ? "veiled" : ""}">
        \${guessOn ? \`
          <div class="veil-cover">
            <div class="veil-title">🤔 先猜后验：盯着左图 s-t 和右图 v-t，两车分别在干嘛？</div>
            <div class="veil-sub">先盖住结论问金琦：① 哪条水平线是静止，哪条水平线是匀速？② 切到模式④，休息的 3 s 要不要算进总时间？</div>
            <button class="reveal-btn" id="s3-rev">揭晓读图密码</button>
          </div>
        \` : \`
          <div class="explain-txt">
            <strong>图像翻译：</strong>\${spec.keyNote}<br>
            <strong class="bad">头号暗坑：</strong>\${spec.trap}
          </div>
          <div class="slogan-box">💡 一看纵轴(s/v) · 二看线型(平/斜) · 三看交点(相遇/等速)</div>
        \`}
      </div>
    \`;

    const setSc = (sc) => { state.sc = sc; state.tCur = sc === "cross" ? 6.0 : (sc === "rest" ? 5.5 : 5.0); state.playing = false; draw(); renderControls(); };
    document.getElementById("s3-c1").onclick = () => setSc("slope");
    document.getElementById("s3-c2").onclick = () => setSc("flat");
    document.getElementById("s3-c3").onclick = () => setSc("cross");
    document.getElementById("s3-c4").onclick = () => setSc("rest");
    document.getElementById("s3-t").oninput = (e) => { state.tCur = parseFloat(e.target.value); state.playing = false; draw(); renderControls(); };
    document.getElementById("s3-play").onclick = () => { if (state.tCur >= 9.9) state.tCur = 0; state.playing = !state.playing; lastTs = performance.now(); renderControls(); };
    document.getElementById("s3-rst").onclick = () => { state.tCur = 0; state.playing = false; draw(); renderControls(); };
    const rev = document.getElementById("s3-rev");
    if (rev) rev.onclick = () => { state.revealed = true; renderControls(); };
  }

  function tick(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (state.playing) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000) * 1.8;
      state.tCur += dt;
      if (state.tCur >= 10) { state.tCur = 10; state.playing = false; renderControls(); }
      draw();
    }
    lastTs = ts;
  }

  return {
    mount(stageCard, ctrlCard) {
      disposed = false; ctrlEl = ctrlCard;
      stageCard.innerHTML = \`
        <div class="stage-topbar">
          <span class="pill-tag tag-2d">亮色 2D 双图互译 · 跑道+s-t+v-t 三屏联动</span>
          <span class="stage-sub">江苏大考头号拉分专题 · 彻底破除图像三大错觉</span>
        </div>
        <canvas class="canvas-2d" id="s3-cv" style="flex:1;min-height:455px;"></canvas>
      \`;
      canvas = document.getElementById("s3-cv");
      draw(); renderControls();
      lastTs = performance.now();
      tick(lastTs);
    },
    unmount() { disposed = true; cancelAnimationFrame(rafId); },
    setState(patch) { Object.assign(state, patch); draw(); renderControls(); },
    onResize() { draw(); }
  };
})();
`;
