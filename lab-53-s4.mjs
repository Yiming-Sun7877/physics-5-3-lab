// Station 4 (Bright 2D Dual-Scene): 斜面小车分段平均速度 & 原书 p.137-138 南京长江大桥“何时忽略车长”建模台
export const S4_CODE = `
const Station4 = (() => {
  let canvas, ctrlEl;
  let rafId = 0, lastTs = 0, disposed = false;

  const state = {
    mode: "ramp",      // "ramp" (斜面小车测平均速度) | "bridge" (南京长江大桥 6.77km vs 扬州 95km)
    slope: "gentle",   // "gentle" (缓坡 3.0s) | "steep" (陡坡 1.5s)
    errMode: "none",   // "none" | "lateStart" (过A点才计时 -> t偏小 -> v偏大)
    prog: 0,           // 0..1 time progress on ramp
    playing: false,
    bridgeZoom: "bridge", // "bridge" (6.77km 必须+0.4km) | "yangzhou" (95km 车长可忽略!)
    revealed: false
  };

  function getRampSpec() {
    // Full ramp AC = 0.80 m (AB = 0.40 m, BC = 0.40 m). Uniform acceleration s = 0.5 a t^2
    // Gentle: t_AC = 4.0 s => a = 2*0.80/16 = 0.10 m/s^2 => t_AB = sqrt(8) = 2.83 s, t_BC = 1.17 s
    // Wait: let's make numbers super clean! AC = 0.90 m, AB = 0.45 m, BC = 0.45 m:
    // Better: AC = 0.80 m, let t_AC = 2.5 s? No, let's pick textbook-classic clean numbers:
    // AC = 0.80 m (80 cm), AB = 40 cm, BC = 40 cm:
    // Gentle: t_AB = 2.8 s, t_AC = 4.0 s => t_BC = 1.2 s => v_AB = 0.14 m/s, v_AC = 0.20 m/s, v_BC = 0.33 m/s!
    // Steep: t_AB = 1.4 s, t_AC = 2.0 s => t_BC = 0.6 s => too fast to time!
    const tAC = state.slope === "gentle" ? 4.0 : 2.0;
    const tAB = tAC / Math.SQRT2;
    const tBC = tAC - tAB;
    const tMeasAC = state.errMode === "lateStart" ? (tAC - 0.5) : tAC;
    const vAB = 0.40 / tAB;
    const vAC = 0.80 / tMeasAC;
    const vBC = 0.40 / tBC;
    return { tAC, tAB, tBC, tMeasAC, vAB, vAC, vBC };
  }

  function drawRamp(ctx, W, H) {
    const sp = getRampSpec();
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 14px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("情景① 江苏高频必考实验：测量斜面小车分段平均速度（AC = 80 cm，B 为中点）", 16, 25);

    // Draw inclined ramp from A (top-right or top-left -> let's do top-left to bottom-right!)
    const xA = 96, yA = state.slope === "gentle" ? 116 : 68;
    const xC = W - 96, yC = 238;
    const xB = (xA + xC) / 2, yB = (yA + yC) / 2;
    const ang = Math.atan2(yC - yA, xC - xA);
    const Lpx = Math.hypot(xC - xA, yC - yA);

    // Table baseline
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(34, yC + 8, W - 68, 14);
    // Support wood block under A
    ctx.fillStyle = "#d97706";
    ctx.fillRect(xA - 18, yA + 8, 38, yC - yA);

    // Ramp plank
    ctx.save();
    ctx.translate(xA, yA);
    ctx.rotate(ang);
    ctx.fillStyle = "#fef3c7"; ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2;
    ctx.fillRect(-16, 0, Lpx + 42, 12);
    ctx.strokeRect(-16, 0, Lpx + 42, 12);

    // Metal bumper plate at C (for crisp sound stop!)
    ctx.fillStyle = "#475569";
    ctx.fillRect(Lpx + 12, -32, 7, 32);

    // Markers A (0 cm), B (40 cm), C (80 cm)
    for (const [d, lbl] of [[0, "A (0 cm)"], [Lpx / 2, "B (40 cm)"], [Lpx, "C (80 cm)"]]) {
      ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(d, -10); ctx.lineTo(d, 16); ctx.stroke();
      ctx.fillStyle = "#be123c"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(lbl, d, 30);
    }

    // Cart position follows s = L * prog^2 (uniformly accelerated!)
    const sFrac = state.prog * state.prog;
    const cx = sFrac * Lpx;
    // Draw cart (front bumper right at cx!)
    ctx.fillStyle = "#0284c7"; ctx.strokeStyle = "#0369a1"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(cx - 46, -24, 46, 18, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.arc(cx - 36, -5, 5, 0, Math.PI * 2); ctx.arc(cx - 10, -5, 5, 0, Math.PI * 2); ctx.fill();
    // Red nose dot (head-to-head distance reference!)
    ctx.beginPath(); ctx.arc(cx, -15, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#e11d48"; ctx.fill();
    ctx.restore();

    // Metal plate callout
    ctx.fillStyle = "#334155"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("🔔 金属片（听撞击声准停表）", xC + 10, yC - 42);

    // 3 Segment Average Speed Comparison Cards (v_BC > v_AC > v_AB!)
    const cy = 278, bw = (W - 60) / 3;
    const drawSegCard = (x, title, tVal, vVal, bg, bd, col, sub) => {
      ctx.fillStyle = bg; ctx.strokeStyle = bd; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(x, cy, bw, 108, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#334155"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(title, x + bw / 2, cy + 22);
      ctx.fillStyle = col; ctx.font = "bold 19px ui-monospace, Consolas, monospace";
      ctx.fillText(vVal.toFixed(2) + " m/s", x + bw / 2, cy + 54);
      ctx.fillStyle = "#475569"; ctx.font = "bold 11px sans-serif";
      ctx.fillText(tVal, x + bw / 2, cy + 78);
      ctx.fillStyle = col; ctx.font = "bold 10.5px sans-serif";
      ctx.fillText(sub, x + bw / 2, cy + 97);
    };

    drawSegCard(18, "前半段 AB (0.40 m)", \`用时 tAB = \${sp.tAB.toFixed(2)} s\`, sp.vAB, "#f8fafc", "#94a3b8", "#475569", "最慢（刚起步）");
    drawSegCard(30 + bw, "全程 AC (0.80 m)", \`记录 tAC = \${sp.tMeasAC.toFixed(2)} s\`, sp.vAC, state.errMode === "lateStart" ? "#ffe4e6" : "#e0f2fe", state.errMode === "lateStart" ? "#e11d48" : "#0284c7", state.errMode === "lateStart" ? "#be123c" : "#0369a1", state.errMode === "lateStart" ? "⚠ 晚按表→t偏小→v偏大!" : "居中（非(vAB+vBC)/2）");
    drawSegCard(42 + 2 * bw, "后半段 BC (0.40 m)", \`用时 tBC = \${sp.tBC.toFixed(2)} s\`, sp.vBC, "#dcfce7", "#059669", "#047857", "最快（越来越快）");

    // Bottom bar
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(16, H - 48, W - 32, 36, 9); ctx.fill();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 12.5px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(\`⏱ t = \${(state.prog * sp.tAC).toFixed(2)} s ｜ 结论铁律：vBC > vAC > vAB（绝不能把小车放在 B 点静止释放来测 vBC！）\`, W / 2, H - 25);
  }

  function drawBridge(ctx, W, H) {
    const isBridge = state.bridgeZoom === "bridge";
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 14px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("情景② 原书 p.137–138 例题对比：什么时候必须加车长？什么时候可以忽略车长？", 16, 25);

    const xL = 56, xR = W - 56, yMid = 175;
    const span = xR - xL;

    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(22, 46, W - 44, 218, 12); ctx.fill(); ctx.stroke();

    if (isBridge) {
      // Scale: 6.77 km bridge + 0.40 km train = 7.17 km -> train is ~5.6% of total span (clearly visible!)
      const bW = span * 0.86;
      const tW = bW * (0.40 / 6.77); // ~32 px, impossible to ignore!
      const bx0 = xL + tW + 10;
      const bx1 = bx0 + bW;

      // Water under Nanjing Yangtze Bridge
      ctx.fillStyle = "#bae6fd";
      ctx.fillRect(bx0, yMid + 12, bW, 40);
      // Bridge piers
      ctx.fillStyle = "#64748b";
      for (let i = 0; i <= 5; i++) ctx.fillRect(bx0 + (i / 5) * (bW - 10), yMid + 8, 10, 44);
      ctx.fillStyle = "#334155";
      ctx.fillRect(bx0 - 4, yMid, bW + 8, 12);

      // Train entering (left) & exiting (right)
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(bx0 - tW, yMid - 14, tW, 13);
      ctx.fillStyle = "rgba(2,132,199,0.35)"; ctx.strokeStyle = "#0284c7";
      ctx.fillRect(bx1, yMid - 14, tW, 13); ctx.strokeRect(bx1, yMid - 14, tW, 13);

      // Brackets
      ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx0, yMid - 38); ctx.lineTo(bx1 + tW, yMid - 38); ctx.stroke();
      ctx.fillStyle = "#be123c"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("过南京长江大桥：桥长 6.77 km，车长 0.40 km（占桥长 6%，必须加上！）→ s₁ = 7.17 km", W / 2, yMid - 50);

      ctx.fillStyle = "#0369a1"; ctx.font = "bold 12px sans-serif";
      ctx.fillText("L桥 = 6.77 km", (bx0 + bx1) / 2, yMid + 72);
      ctx.fillStyle = "#be123c";
      ctx.fillText("+0.4 km", bx1 + tW / 2, yMid - 20);
    } else {
      // Scale: 95 km to Yangzhou! Train 0.40 km is only 0.42% of 95 km -> literally ~2.5 pixels!
      ctx.strokeStyle = "#334155"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(xL, yMid); ctx.lineTo(xR, yMid); ctx.stroke();

      // Tiny 3px train dot
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(xL, yMid - 10, 4, 10);
      ctx.fillStyle = "#0284c7"; ctx.font = "bold 11.5px sans-serif"; ctx.textAlign = "left";
      ctx.fillText("▲ 高铁 0.4 km 在 95 km 面前缩成一个小点！", xL, yMid - 22);

      ctx.fillStyle = "#0f172a"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("南京长江大桥 ──────────────────── 95 km ────────────────────▶ 扬州", W / 2, yMid + 36);
      ctx.fillStyle = "#059669"; ctx.font = "bold 13.5px sans-serif";
      ctx.fillText("车长 0.4 km 仅占 95 km 的 0.4% → 计算时间时可忽略车长，直接用 s₂ = 95 km！", W / 2, yMid - 54);
    }

    // Calculation summary box
    const cy = 282;
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#0284c7"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(22, cy, W - 44, 106, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a"; ctx.font = "bold 13px ui-monospace, Consolas, monospace"; ctx.textAlign = "left";
    ctx.fillText("① 过桥速度：s₁ = 6.77 km + 0.4 km = 7.17 km，t₁ = 2 min = 1/30 h", 38, cy + 30);
    ctx.fillText("   v = s₁ / t₁ = 7.17 km / (1/30 h) = 215.1 km/h", 38, cy + 56);
    ctx.fillStyle = "#047857";
    ctx.fillText("② 到扬州时间（忽略车长）：t₂ = 95 km / 215.1 km/h ≈ 0.44 h", 38, cy + 84);

    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(16, H - 48, W - 32, 36, 9); ctx.fill();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 12.5px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("📌 原书 p.138 建模反思：车长与桥长同量级必加车长；总路程远大于车长可把车看成“一个点”！", W / 2, H - 25);
  }

  function draw() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth || 720, H = canvas.clientHeight || 455;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    if (state.mode === "ramp") drawRamp(ctx, W, H);
    else drawBridge(ctx, W, H);
  }

  function renderControls() {
    const isRamp = state.mode === "ramp";
    const guessOn = window.LAB_V2 && window.LAB_V2.isGuessMode() && !state.revealed;
    ctrlEl.innerHTML = \`
      <div class="ctrl-block">
        <div class="ctrl-head"><span>1. 切换平均速度进阶实验台</span></div>
        <div class="btn-row cols-2">
          <button class="chip-btn \${isRamp ? "active" : ""}" id="s4-m1">① 斜面小车测均速</button>
          <button class="chip-btn \${!isRamp ? "active" : ""}" id="s4-m2">② 南京大桥建模</button>
        </div>
      </div>

      \${isRamp ? \`
        <div class="ctrl-block">
          <div class="ctrl-head"><span>2. 坡度与计时误差模拟</span></div>
          <div class="btn-row cols-2">
            <button class="chip-btn \${state.slope === "gentle" ? "active" : ""}" id="s4-g">✅ 缓坡（好计时）</button>
            <button class="chip-btn \${state.slope === "steep" ? "danger active" : ""}" id="s4-s">❌ 陡坡（太快）</button>
          </div>
          <div class="btn-row cols-2" style="margin-top:6px;">
            <button class="chip-btn \${state.errMode === "none" ? "active" : ""}" id="s4-e0">正常 A 点按表</button>
            <button class="chip-btn \${state.errMode === "lateStart" ? "danger active" : ""}" id="s4-e1">过 A 才按表(坑)</button>
          </div>
          <div class="btn-row cols-2" style="margin-top:7px;">
            <button class="action-btn" id="s4-play">\${state.playing ? "⏸ 暂停滑下" : "▶ 松手滑下"}</button>
            <button class="chip-btn" id="s4-rst">↺ 放回 A 点</button>
          </div>
        </div>
      \` : \`
        <div class="ctrl-block">
          <div class="ctrl-head"><span>2. 缩放视角对比“车长要不要加”</span></div>
          <div class="btn-row cols-2">
            <button class="chip-btn \${state.bridgeZoom === "bridge" ? "danger active" : ""}" id="s4-b1">过 6.77 km 大桥</button>
            <button class="chip-btn \${state.bridgeZoom === "yangzhou" ? "active" : ""}" id="s4-b2">开 95 km 到扬州</button>
          </div>
          <div class="mini-tip">直接点击切换，看 400 m 高铁在两种尺度下的视觉比例差异！</div>
        </div>
      \`}

      <div class="answer-card \${guessOn ? "veiled" : ""}">
        \${guessOn ? \`
          <div class="veil-cover">
            <div class="veil-title">🤔 先猜后验：\${isRamp ? "过 A 点才计时，测出平均速度偏大还是偏小？" : "为什么过桥要加 400 m，到扬州却不用加？"}</div>
            <div class="veil-sub">\${isRamp ? "再追问：能不能把小车直接放在 B 点静止松手，来测后半段 BC 的平均速度？" : "对比车长 0.4 km 分别占 6.77 km 和 95 km 的比例！"}</div>
            <button class="reveal-btn" id="s4-rev">揭晓实验与建模结论</button>
          </div>
        \` : (isRamp ? \`
          <div class="explain-txt">
            <strong>① 坡度要缓：</strong>延长下滑时间，减小测时误差；金属片用来<strong>听声准停表</strong>。<br>
            <strong>② 误差分析：</strong>过了 A 点才计时 → 测得 t 偏小 → v = s/t <strong>偏大</strong>！<br>
            <strong class="bad">③ 测 vBC 绝招：</strong>绝不能从 B 静止放（因为真实过 B 时已有速度！），必须算 <strong>tBC = tAC − tAB</strong>！
          </div>
          <div class="slogan-box">💡 斜面要缓减误差 · 晚按偏大 · 测 BC 只能用减法</div>
        \` : \`
          <div class="explain-txt">
            <strong>物理建模思维（原书 p.138）：</strong><br>
            • 过桥/隧道：车长与桥长不能忽略 → 必须画双帧图加车长；<br>
            • 跨城 95 km：车长仅占 0.4% → 简化成一个点，直接 s = 95 km！
          </div>
          <div class="slogan-box">💡 过桥必加车长 · 跨城远距看成点 · 单位运算可验算</div>
        \`)}
      </div>
    \`;

    document.getElementById("s4-m1").onclick = () => { state.mode = "ramp"; state.playing = false; draw(); renderControls(); };
    document.getElementById("s4-m2").onclick = () => { state.mode = "bridge"; state.playing = false; draw(); renderControls(); };
    if (isRamp) {
      document.getElementById("s4-g").onclick = () => { state.slope = "gentle"; state.prog = 0; state.playing = false; draw(); renderControls(); };
      document.getElementById("s4-s").onclick = () => { state.slope = "steep"; state.prog = 0; state.playing = false; draw(); renderControls(); };
      document.getElementById("s4-e0").onclick = () => { state.errMode = "none"; draw(); renderControls(); };
      document.getElementById("s4-e1").onclick = () => { state.errMode = "lateStart"; draw(); renderControls(); };
      document.getElementById("s4-play").onclick = () => { if (state.prog >= 0.99) state.prog = 0; state.playing = !state.playing; lastTs = performance.now(); renderControls(); };
      document.getElementById("s4-rst").onclick = () => { state.prog = 0; state.playing = false; draw(); renderControls(); };
    } else {
      document.getElementById("s4-b1").onclick = () => { state.bridgeZoom = "bridge"; draw(); renderControls(); };
      document.getElementById("s4-b2").onclick = () => { state.bridgeZoom = "yangzhou"; draw(); renderControls(); };
    }
    const rev = document.getElementById("s4-rev");
    if (rev) rev.onclick = () => { state.revealed = true; renderControls(); };
  }

  function tick(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (state.playing && state.mode === "ramp") {
      const sp = getRampSpec();
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      state.prog += dt / sp.tAC;
      if (state.prog >= 1) { state.prog = 1; state.playing = false; renderControls(); }
      draw();
    }
    lastTs = ts;
  }

  return {
    mount(stageCard, ctrlCard) {
      disposed = false; ctrlEl = ctrlCard;
      stageCard.innerHTML = \`
        <div class="stage-topbar">
          <span class="pill-tag tag-2d">亮色 2D 变速实验 &amp; 建模对比台</span>
          <span class="stage-sub">斜面小车分段均速（vBC&gt;vAC&gt;vAB）&amp; 原书 p.137 南京大桥例题</span>
        </div>
        <canvas class="canvas-2d" id="s4-cv" style="flex:1;min-height:455px;"></canvas>
      \`;
      canvas = document.getElementById("s4-cv");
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
