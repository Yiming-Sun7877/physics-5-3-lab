// Station 2 (Bright 2D Interactive Stroboscope): 频闪照相机实验室 (原书 p.137 图 5-28 + 江苏高频数间隔/均速)
export const S2_CODE = `
const Station2 = (() => {
  let canvas, ctrlEl;
  let rafId = 0, lastTs = 0, disposed = false;

  const MODES = {
    uniform: {
      name: "① 匀速直线运动",
      dt: 0.5, // s per flash
      positionsCm: [0, 15, 30, 45, 60, 75], // equal spacing = 15 cm per 0.5 s => 30 cm/s = 0.30 m/s
      verdict: "相邻间距完全相等（每 0.5 s 走 15 cm）→ 匀速直线运动！",
      trap: "提醒：若题干只说“第 1 s 走 1 m、第 2 s 走 1 m”，只能说【可能】做匀速直线运动（每 1 s 内部仍可能变速）。"
    },
    accel: {
      name: "② 加速下落（原书苹果频闪照）",
      dt: 0.1, // s per flash
      positionsCm: [0, 5, 15, 30, 50, 75], // gaps: 5, 10, 15, 20, 25 cm -> getting larger!
      verdict: "等时间间隔内，相邻间距越来越大（5→10→15→20→25 cm）→ 加速直线运动！",
      trap: "全段 AF（5 个时间间隔 = 0.5 s，注意不是 6 个！）走 75 cm → 全程平均速度 = 0.75 m / 0.5 s = 1.50 m/s。"
    },
    cone: {
      name: "③ 先加速后匀速（真实纸锥/雨滴）",
      dt: 0.2,
      positionsCm: [0, 6, 18, 36, 54, 72], // gaps: 6, 12, 18, 18, 18 cm!
      verdict: "前段间距变大（6→12→18 cm）为加速；后段间距相等（18→18→18 cm）为匀速！",
      trap: "后段匀速速度 v = 18 cm / 0.2 s = 90 cm/s = 0.90 m/s；全程平均速度 < 后段匀速速度！"
    },
    decel: {
      name: "④ 刹车减速运动",
      dt: 0.5,
      positionsCm: [0, 25, 45, 60, 70, 75], // gaps: 25, 20, 15, 10, 5 cm!
      verdict: "等时间间隔内，相邻间距越来越小（25→20→15→10→5 cm）→ 减速直线运动！",
      trap: "不要看点越密就以为时间变短！频闪灯闪烁间隔 Δt 永远不变，点越密说明走得越慢！"
    }
  };

  const state = {
    mode: "accel",
    shownFrames: 6,   // 1..6 (animatable!)
    playing: false,
    playTimer: 0,
    selA: 0,          // selected start frame index for average speed calc
    selB: 5,          // selected end frame index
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

    const spec = MODES[state.mode];
    const pts = spec.positionsCm;
    const labels = ["A", "B", "C", "D", "E", "F"];

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 14.5px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(\`频闪照相机（每 \${spec.dt} s 自动闪光拍 1 次，成在同一底片上）— \${spec.name}\`, 16, 26);

    // Dark photo strip backdrop (just like real stroboscopic photograph in textbook Fig 5-28!)
    const px0 = 42, px1 = W - 42, stripY = 54, stripH = 148;
    const stripW = px1 - px0;
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(px0 - 16, stripY, stripW + 32, stripH, 12); ctx.fill();

    // Map cm in [0, 80] to [px0 + 18, px1 - 18]
    const toX = (cm) => (px0 + 18) + (cm / 80) * (stripW - 50);

    // Strobe ruler along bottom of photo strip
    const ry = stripY + stripH - 36;
    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(px0, ry, stripW, 24);
    for (let cm = 0; cm <= 80; cm += 5) {
      const x = toX(cm);
      const is10 = cm % 10 === 0;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = is10 ? 1.8 : 1;
      ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x, ry + (is10 ? 11 : 6)); ctx.stroke();
      if (is10) {
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 10px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(cm), x, ry + 21);
      }
    }
    ctx.fillStyle = "#64748b"; ctx.font = "bold 9.5px sans-serif"; ctx.textAlign = "right";
    ctx.fillText("cm", px1 - 2, ry + 21);

    // Draw each captured frame ball/apple!
    const ballY = stripY + 62;
    for (let i = 0; i < state.shownFrames; i++) {
      const x = toX(pts[i]);
      const isSel = (i === state.selA || i === state.selB);
      // Drop line to ruler
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isSel ? "#fde047" : "rgba(255,255,255,0.35)";
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, ballY + 14); ctx.lineTo(x, ry); ctx.stroke();
      ctx.restore();

      // Object circle (apple-red for accel, sky-blue otherwise)
      ctx.beginPath(); ctx.arc(x, ballY, 15, 0, Math.PI * 2);
      ctx.fillStyle = state.mode === "accel" ? "#ef4444" : "#38bdf8";
      ctx.fill();
      ctx.lineWidth = isSel ? 3 : 1.5;
      ctx.strokeStyle = isSel ? "#fde047" : "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(labels[i], x, ballY + 4.5);

      // Frame time stamp above
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 10px ui-monospace, monospace";
      ctx.fillText((i * spec.dt).toFixed(1) + "s", x, ballY - 22);
    }

    // === GAP BREAKDOWN BAR BELOW PHOTO STRIP (Breaks "间隔数 = 点数 - 1"!) ===
    const gy = 248;
    ctx.fillStyle = "#0f172a"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "left";
    ctx.fillText("相邻频闪间距拆解（每一段的时间都相同：Δt = " + spec.dt + " s）：", 18, gy - 14);

    for (let i = 0; i < state.shownFrames - 1; i++) {
      const x1 = toX(pts[i]), x2 = toX(pts[i + 1]);
      const gapCm = pts[i + 1] - pts[i];
      const inRange = (i >= Math.min(state.selA, state.selB) && i < Math.max(state.selA, state.selB));
      ctx.strokeStyle = inRange ? "#e11d48" : "#0284c7";
      ctx.lineWidth = inRange ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(x1 + 3, gy + 10); ctx.lineTo(x2 - 3, gy + 10);
      ctx.moveTo(x1 + 3, gy + 3); ctx.lineTo(x1 + 3, gy + 17);
      ctx.moveTo(x2 - 3, gy + 3); ctx.lineTo(x2 - 3, gy + 17);
      ctx.stroke();

      ctx.fillStyle = inRange ? "#be123c" : "#0369a1";
      ctx.font = "bold 11.5px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(gapCm + "cm", (x1 + x2) / 2, gy + 33);
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText("第" + (i + 1) + "段", (x1 + x2) / 2, gy + 49);
    }

    // Selected interval average speed highlight card
    const i1 = Math.min(state.selA, state.selB);
    const i2 = Math.max(state.selA, state.selB);
    const nGaps = Math.max(1, i2 - i1);
    const sCm = pts[i2] - pts[i1];
    const tSec = nGaps * spec.dt;
    const vMs = (sCm / 100) / tSec;

    const cy = 322;
    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#0284c7"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(18, cy, W - 36, 72, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0369a1"; ctx.font = "bold 13.5px sans-serif"; ctx.textAlign = "left";
    ctx.fillText(\`🎯 选中区段：\${labels[i1]} → \${labels[i2]}（共 \${i2 - i1 + 1} 个像，只有 \${nGaps} 个时间间隔！）\`, 32, cy + 25);
    ctx.fillStyle = "#0f172a"; ctx.font = "bold 14px ui-monospace, Consolas, monospace";
    ctx.fillText(\`s = \${pts[i2]} − \${pts[i1]} = \${sCm} cm = \${(sCm/100).toFixed(2)} m ｜ t = \${nGaps}×\${spec.dt} = \${tSec.toFixed(1)} s ｜ v平均 = \${vMs.toFixed(2)} m/s\`, 32, cy + 54);

    // Bottom dark telemetry bar
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(16, H - 48, W - 32, 36, 9); ctx.fill();
    ctx.fillStyle = "#fde047"; ctx.font = "bold 12.5px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("📌 频闪看图铁律：等时间看间距（变大=加速 · 相等=匀速 · 变小=减速）；数时间永远【像的个数 − 1】！", W / 2, H - 25);
  }

  function renderControls() {
    const spec = MODES[state.mode];
    const guessOn = window.LAB_V2 && window.LAB_V2.isGuessMode() && !state.revealed;
    const labels = ["A", "B", "C", "D", "E", "F"];
    ctrlEl.innerHTML = \`
      <div class="ctrl-block">
        <div class="ctrl-head"><span>1. 切换 4 种高频频闪运动模式</span></div>
        <div class="btn-row cols-2">
          <button class="chip-btn \${state.mode === "uniform" ? "active" : ""}" id="s2-m1">① 匀速直线</button>
          <button class="chip-btn \${state.mode === "accel" ? "danger active" : ""}" id="s2-m2">② 加速下落(苹果)</button>
          <button class="chip-btn \${state.mode === "cone" ? "warn active" : ""}" id="s2-m3">③ 先加速后匀速</button>
          <button class="chip-btn \${state.mode === "decel" ? "active" : ""}" id="s2-m4">④ 刹车减速</button>
        </div>
      </div>

      <div class="ctrl-block">
        <div class="ctrl-head"><span>2. 逐帧闪光曝光回放</span><span class="val-blue">\${state.shownFrames} / 6 帧</span></div>
        <div class="btn-row cols-2">
          <button class="action-btn" id="s2-play">\${state.playing ? "⏸ 暂停曝光" : "▶ 逐帧闪光拍摄"}</button>
          <button class="chip-btn" id="s2-all">📷 显示全部 6 帧</button>
        </div>
      </div>

      <div class="ctrl-block">
        <div class="ctrl-head"><span>3. 任选两点测某段平均速度</span><span class="val-amber">\${labels[Math.min(state.selA,state.selB)]}→\${labels[Math.max(state.selA,state.selB)]}</span></div>
        <div class="btn-row cols-3">
          <button class="chip-btn \${state.selA===0 && state.selB===5 ? "active" : ""}" id="s2-r1">全程 A→F</button>
          <button class="chip-btn \${state.selA===0 && state.selB===2 ? "active" : ""}" id="s2-r2">前段 A→C</button>
          <button class="chip-btn \${state.selA===3 && state.selB===5 ? "active" : ""}" id="s2-r3">后段 D→F</button>
        </div>
      </div>

      <div class="answer-card \${guessOn ? "veiled" : ""}">
        \${guessOn ? \`
          <div class="veil-cover">
            <div class="veil-title">🤔 先猜后验：这张频闪照是什么运动？A 到 F 有几个时间间隔？</div>
            <div class="veil-sub">先让金琦口头判断“加速/减速/匀速”，再数清 A 到 F 有 6 个点到底是几个 Δt！</div>
            <button class="reveal-btn" id="s2-rev">揭晓判断与暗坑</button>
          </div>
        \` : \`
          <div class="explain-txt">
            <strong>运动判断：</strong>\${spec.verdict}<br>
            <strong>常考暗牌：</strong>\${spec.trap}
          </div>
          <div class="slogan-box">💡 相同时间比路程 · 间距大就是快 · 时间间隔 = 点数 − 1</div>
        \`}
      </div>
    \`;

    const setM = (m) => { state.mode = m; state.shownFrames = 6; state.playing = false; draw(); renderControls(); };
    document.getElementById("s2-m1").onclick = () => setM("uniform");
    document.getElementById("s2-m2").onclick = () => setM("accel");
    document.getElementById("s2-m3").onclick = () => setM("cone");
    document.getElementById("s2-m4").onclick = () => setM("decel");
    document.getElementById("s2-play").onclick = () => {
      if (!state.playing) { state.shownFrames = 1; state.playTimer = 0; }
      state.playing = !state.playing;
      lastTs = performance.now();
      draw(); renderControls();
    };
    document.getElementById("s2-all").onclick = () => { state.playing = false; state.shownFrames = 6; draw(); renderControls(); };
    document.getElementById("s2-r1").onclick = () => { state.selA = 0; state.selB = 5; draw(); renderControls(); };
    document.getElementById("s2-r2").onclick = () => { state.selA = 0; state.selB = 2; draw(); renderControls(); };
    document.getElementById("s2-r3").onclick = () => { state.selA = 3; state.selB = 5; draw(); renderControls(); };
    const rev = document.getElementById("s2-rev");
    if (rev) rev.onclick = () => { state.revealed = true; renderControls(); };
  }

  function tick(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (state.playing) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      state.playTimer += dt;
      if (state.playTimer >= 0.55) {
        state.playTimer = 0;
        if (state.shownFrames < 6) { state.shownFrames++; draw(); renderControls(); }
        else { state.playing = false; renderControls(); }
      }
    }
    lastTs = ts;
  }

  return {
    mount(stageCard, ctrlCard) {
      disposed = false; ctrlEl = ctrlCard;
      stageCard.innerHTML = \`
        <div class="stage-topbar">
          <span class="pill-tag tag-2d">亮色 2D 频闪实验室 · 逐帧闪光曝光</span>
          <span class="stage-sub">原书 p.137 图 5-28 · 频闪照判匀速/变速与区间均速</span>
        </div>
        <canvas class="canvas-2d" id="s2-cv" style="flex:1;min-height:455px;"></canvas>
      \`;
      canvas = document.getElementById("s2-cv");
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
