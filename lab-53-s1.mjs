// Station 1 (Real 3D Three.js + Live 2D s-t Graph): 原书 p.135-136 研究气泡的运动速度
export const S1_CODE = `
const Station1 = (() => {
  let renderer, scene, camera, rig, rafId = 0, disposed = false;
  let tubeGroup, bubbleMesh, blocksGroup, stage3dEl, graphCanvas, ctrlEl;
  let lastTs = 0;

  // Tube length = 120 cm (0..120 cm). Starting mark O is at 20 cm from right/bottom end!
  // Markings O(0), 20, 40, 60, 80 cm span tube positions 20..100 cm.
  // Tilt levels: 1 = gentle (1 block, ~10 deg, v = 4 cm/s -> 20cm per 5s, easy to time!),
  //              2 = medium (2 blocks, ~24 deg, v = 8 cm/s -> 20cm per 2.5s),
  //              3 = steep (vertical-ish ~65 deg, v = 16 cm/s -> too fast, hard to time!)
  const TILT_CFG = {
    1: { blocks: 1, deg: 11, vCm: 4.0, label: "缓坡（1 块垫木 · 易计时）", color: "#059669" },
    2: { blocks: 2, deg: 25, vCm: 8.0, label: "中坡（2 块垫木）", color: "#0284c7" },
    3: { blocks: 4, deg: 58, vCm: 16.0, label: "陡坡（太快 · 难按停表！）", color: "#e11d48" }
  };

  const state = {
    tilt: 1,         // 1 | 2 | 3
    running: false,
    posCm: -18,      // -18 cm (rightmost start) -> 0 cm (mark O, timer starts!) -> 85 cm
    tSinceO: 0,
    samples: [],     // [{s:0,t:0}, {s:20,t:...}, ...]
    revealed: false
  };

  function makeTubeScaleTex() {
    const c = document.createElement("canvas");
    c.width = 1200; c.height = 180;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillRect(0, 0, c.width, c.height);
    // Tube local x from -60cm (left/top high end, 100cm mark) to +60cm (right/low end, -20cm start)
    // Wait: let's match textbook Fig 5-26: right end is LOW (0), left end is HIGH (80 cm)!
    // So bubble travels RIGHT -> LEFT (uphill along tilted glass tube)!
    // Map tube cm u in [-20, 100] (120 cm total) to canvas x from right(1200) to left(0):
    // u = -20 -> x = 1200; u = 0 (O) -> x = 1000; u = 20 -> 800; u = 40 -> 600; u = 60 -> 400; u = 80 -> 200; u = 100 -> 0.
    for (let u = -20; u <= 100; u += 2) {
      const x = 1200 - (u + 20) * 10;
      const is20 = (u >= 0 && u <= 80 && u % 20 === 0);
      const is10 = (u >= 0 && u <= 80 && u % 10 === 0);
      ctx.strokeStyle = is20 ? "#e11d48" : (is10 ? "#0f172a" : "#94a3b8");
      ctx.lineWidth = is20 ? 5 : (is10 ? 3 : 1.5);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, is20 ? 75 : (is10 ? 48 : 28));
      ctx.stroke();
      if (is20) {
        ctx.fillStyle = u === 0 ? "#e11d48" : "#0f172a";
        ctx.font = "bold 46px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(u === 0 ? "O" : String(u), x, 138);
      }
    }
    ctx.fillStyle = "#64748b";
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("cm", 28, 136);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    return tex;
  }

  function build3D() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5fb);

    const w = stage3dEl.clientWidth || 360;
    const h = stage3dEl.clientHeight || 430;
    camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    stage3dEl.innerHTML = "";
    stage3dEl.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0));
    const key = new THREE.DirectionalLight(0xfffaf0, 0.9);
    key.position.set(4, 9, 7);
    key.castShadow = true;
    scene.add(key);

    // Table surface
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.3, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 })
    );
    table.position.set(0, -1.6, 0);
    table.receiveShadow = true;
    scene.add(table);

    blocksGroup = new THREE.Group();
    scene.add(blocksGroup);

    // Pivot group at right low end of glass tube: (x = +3.4, y = -1.32, z = 0)
    // Tube length = 6.8 world units (representing 120 cm -> 1 cm = 6.8/120 = 0.05667 world units)
    tubeGroup = new THREE.Group();
    tubeGroup.position.set(3.4, -1.32, 0);
    scene.add(tubeGroup);

    // Water inside tube (light sky blue translucent cylinder)
    const waterGeo = new THREE.CylinderGeometry(0.18, 0.18, 6.65, 24);
    waterGeo.rotateZ(Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc, transparent: true, opacity: 0.42, roughness: 0.15
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(-3.4, 0, 0);
    tubeGroup.add(waterMesh);

    // Outer glass shell
    const glassGeo = new THREE.CylinderGeometry(0.22, 0.22, 6.8, 28, 1, true);
    glassGeo.rotateZ(Math.PI / 2);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(-3.4, 0, 0);
    tubeGroup.add(glassMesh);

    // Rubber stoppers at both ends
    const stopMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    for (const sx of [-6.82, 0.02]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.28, 20), stopMat);
      st.rotation.z = Math.PI / 2;
      st.position.set(sx, 0, 0);
      tubeGroup.add(st);
    }

    // Scale strip attached right beneath tube
    const scaleTex = makeTubeScaleTex();
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 0.62),
      new THREE.MeshBasicMaterial({ map: scaleTex, side: THREE.DoubleSide })
    );
    strip.position.set(-3.4, -0.52, 0.1);
    tubeGroup.add(strip);

    // Ring markers around glass tube at O(0), 20, 40, 60, 80 cm
    for (const u of [0, 20, 40, 60, 80]) {
      const lx = -((u + 20) / 120) * 6.8;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.23, 0.022, 10, 28),
        new THREE.MeshBasicMaterial({ color: u === 0 ? 0xe11d48 : 0x0f172a })
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(lx, 0, 0);
      tubeGroup.add(ring);
    }

    // Glowing pearl-white air bubble inside tube (sits slightly near upper glass wall!)
    bubbleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbae6fd, emissiveIntensity: 0.35, roughness: 0.1 })
    );
    bubbleMesh.scale.set(1.55, 0.85, 0.85);
    tubeGroup.add(bubbleMesh);

    rig = createOrbitRig(renderer.domElement, camera, {
      theta: 0.05, phi: 1.48, dist: 15.2,
      target: new THREE.Vector3(0.0, -0.55, 0),
      minDist: 7.5, maxDist: 22
    });

    applyTiltAndBubble();
  }

  function applyTiltAndBubble() {
    if (!tubeGroup) return;
    const cfg = TILT_CFG[state.tilt];
    const rad = (cfg.deg * Math.PI) / 180;
    // Rotate counter-clockwise around Z? Wait: tube goes from (0,0) to (-6.8, 0).
    // Rotating by -rad raises the LEFT end (-6.8) upward: y = (-6.8)*sin(-rad) = +6.8*sin(rad)!
    tubeGroup.rotation.z = -rad;

    // Update wood blocks under left support point (at local x = -5.4)
    while (blocksGroup.children.length) blocksGroup.remove(blocksGroup.children[0]);
    const supX = 3.4 - 5.4 * Math.cos(rad);
    const supY = -1.32 + 5.4 * Math.sin(rad) - 0.25;
    const stackH = Math.max(0.2, supY - (-1.45));
    const nBlk = cfg.blocks;
    const bh = stackH / nBlk;
    const blkMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 });
    for (let i = 0; i < nBlk; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, Math.max(0.12, bh - 0.03), 0.9), blkMat);
      m.position.set(supX, -1.45 + (i + 0.5) * bh, 0);
      m.castShadow = true;
      blocksGroup.add(m);
    }

    // Position bubble along tube (u in [-18, 86])
    const lx = -((state.posCm + 20) / 120) * 6.8;
    bubbleMesh.position.set(lx, 0.04, 0);
  }

  function drawGraph() {
    if (!graphCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = graphCanvas.clientWidth || 700, H = graphCanvas.clientHeight || 235;
    graphCanvas.width = Math.round(W * dpr); graphCanvas.height = Math.round(H * dpr);
    const ctx = graphCanvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 13px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("同步描点：气泡运动的 s-t 图像（左）与原书表 1 / 表 2 实时数据（右）", 14, 21);

    // Left side: s-t graph
    const ox = 46, oy = H - 28, gw = Math.min(285, W * 0.42), gh = H - 68;
    const tMax = 22, sMax = 80;
    const toX = (t) => ox + (t / tMax) * gw;
    const toY = (s) => oy - (s / sMax) * gh;

    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
    for (let s = 20; s <= 80; s += 20) { ctx.beginPath(); ctx.moveTo(ox, toY(s)); ctx.lineTo(ox + gw, toY(s)); ctx.stroke(); }
    for (let t = 5; t <= 20; t += 5) { ctx.beginPath(); ctx.moveTo(toX(t), oy); ctx.lineTo(toX(t), oy - gh); ctx.stroke(); }

    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox, oy - gh - 8); ctx.lineTo(ox, oy); ctx.lineTo(ox + gw + 10, oy); ctx.stroke();

    ctx.fillStyle = "#0f172a"; ctx.font = "bold 10.5px Arial, sans-serif"; ctx.textAlign = "right";
    for (let s = 0; s <= 80; s += 20) ctx.fillText(String(s), ox - 6, toY(s) + 3.5);
    ctx.fillText("s/cm", ox + 16, oy - gh - 10);

    ctx.textAlign = "center";
    for (let t = 5; t <= 20; t += 5) ctx.fillText(String(t), toX(t), oy + 14);
    ctx.fillText("t/s", ox + gw + 16, oy + 4);

    const cfg = TILT_CFG[state.tilt];
    if (state.posCm >= 0) {
      const sNow = Math.min(80, state.posCm);
      const tNow = Math.min(80 / cfg.vCm, state.tSinceO);
      ctx.strokeStyle = cfg.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(tNow), toY(sNow)); ctx.stroke();
      ctx.beginPath(); ctx.arc(toX(tNow), toY(sNow), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#e11d48"; ctx.fill();
    }
    for (const pt of state.samples) {
      ctx.beginPath(); ctx.arc(toX(pt.t), toY(pt.s), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = cfg.color; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // Right side: Live data table
    const tx = ox + gw + 36, tw = W - tx - 14, ty = 34, th = H - 48;
    ctx.fillStyle = "#f8fafc"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 10); ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#0f172a"; ctx.font = "bold 11.5px sans-serif"; ctx.textAlign = "left";
    const statusTxt = state.posCm < 0
      ? "⏳ 起跑区稳速中…（过红环 O 才计时！）"
      : \`⏱ 过 O 用时 t = \${state.tSinceO.toFixed(1)} s ｜ s = \${Math.min(80, Math.max(0, state.posCm)).toFixed(0)} cm\`;
    ctx.fillText(statusTxt, tx + 12, ty + 24);

    const cols = ["s/cm", "0", "20", "40", "60", "80"];
    const colW = (tw - 16) / 6;
    ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
    for (let i = 0; i < 6; i++) {
      const cx = tx + 8 + (i + 0.5) * colW;
      ctx.fillStyle = "#475569"; ctx.fillText(cols[i], cx, ty + 54);
      if (i === 0) {
        ctx.fillText("累计 t/s", cx, ty + 84);
        ctx.fillText("区间 v", cx, ty + 114);
      } else {
        const sTarget = (i - 1) * 20;
        const found = state.samples.find(p => p.s === sTarget);
        ctx.fillStyle = found ? "#0284c7" : "#94a3b8";
        ctx.fillText(found ? found.t.toFixed(1) : "—", cx, ty + 84);
        ctx.fillStyle = (i > 1 && found) ? cfg.color : "#94a3b8";
        ctx.fillText((i > 1 && found) ? cfg.vCm.toFixed(0) + "cm/s" : "—", cx, ty + 114);
      }
    }
    ctx.fillStyle = "#0369a1"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("每 20 cm 用时相等 → 过原点斜线 → 匀速直线运动！", tx + tw / 2, ty + th - 16);
  }

  function renderControls() {
    const cfg = TILT_CFG[state.tilt];
    const guessOn = window.LAB_V2 && window.LAB_V2.isGuessMode() && !state.revealed;
    ctrlEl.innerHTML = \`
      <div class="ctrl-block">
        <div class="ctrl-head"><span>1. 调节玻璃管倾角（原书必考误差！）</span></div>
        <div class="btn-row cols-3">
          <button class="chip-btn \${state.tilt === 1 ? "active" : ""}" id="s1-t1">缓坡 1 块木</button>
          <button class="chip-btn \${state.tilt === 2 ? "warn active" : ""}" id="s1-t2">中坡 2 块木</button>
          <button class="chip-btn \${state.tilt === 3 ? "danger active" : ""}" id="s1-t3">陡坡（太快）</button>
        </div>
        <div class="mini-tip">当前：\${cfg.label}，气泡匀速速度 v = \${cfg.vCm.toFixed(1)} cm/s。</div>
      </div>

      <div class="ctrl-block">
        <div class="ctrl-head"><span>2. 翻转释放气泡 &amp; 自动同步描点</span></div>
        <div class="btn-row cols-2">
          <button class="action-btn" id="s1-run">\${state.running ? "⏸ 暂停观察" : "▶ 放平释放气泡"}</button>
          <button class="chip-btn" id="s1-rst">↺ 气泡回右端</button>
        </div>
      </div>

      <div class="answer-card \${guessOn ? "veiled" : ""}">
        \${guessOn ? \`
          <div class="veil-cover">
            <div class="veil-title">🤔 先猜后验：气泡实验两大必考追问！</div>
            <div class="veil-sub">① 为什么玻璃管要垫木块微微倾斜，而不直接竖直立着测？<br>② 为什么起点 O 不画在玻璃管最右端？</div>
            <button class="reveal-btn" id="s1-rev">揭晓实验铁律</button>
          </div>
        \` : \`
          <div class="formula-line">
            s-t 图像 = 过原点的倾斜直线 <span class="tag-ok">路程与时间成正比</span><br>
            各区间速度相等：v = \${cfg.vCm.toFixed(1)} cm/s = \${(cfg.vCm/100).toFixed(2)} m/s
          </div>
          <div class="explain-txt">
            <strong>① 为什么要缓坡倾斜？</strong>减慢气泡运动速度、拉长经过各标记点的时间，<strong>便于计时、减小误差</strong>！<br>
            <strong>② 为什么起点 O 离右端留一段距离？</strong>气泡刚启动时速度不稳定（先加速），走一段达到<strong>匀速后再从 O 计时</strong>！
          </div>
          <div class="slogan-box">💡 缓坡放慢减误差 · 过 O 稳速再计时 · 过原点斜线 = 匀速</div>
        \`}
      </div>
    \`;

    const setTilt = (t) => { state.tilt = t; state.running = false; state.posCm = -18; state.tSinceO = 0; state.samples = []; applyTiltAndBubble(); drawGraph(); renderControls(); };
    document.getElementById("s1-t1").onclick = () => setTilt(1);
    document.getElementById("s1-t2").onclick = () => setTilt(2);
    document.getElementById("s1-t3").onclick = () => setTilt(3);
    document.getElementById("s1-run").onclick = () => {
      if (!state.running && state.posCm >= 84) { state.posCm = -18; state.tSinceO = 0; state.samples = []; }
      state.running = !state.running;
      lastTs = performance.now();
      renderControls();
    };
    document.getElementById("s1-rst").onclick = () => setTilt(state.tilt);
    const rev = document.getElementById("s1-rev");
    if (rev) rev.onclick = () => { state.revealed = true; renderControls(); };
  }

  function tick(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (state.running) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000) * 1.6; // slightly brisk for crisp class demo
      const cfg = TILT_CFG[state.tilt];
      // Before O (-18..0), bubble gently accelerates from 0.4v to 1.0v
      const speed = state.posCm < 0 ? cfg.vCm * (0.45 + 0.55 * ((state.posCm + 18) / 18)) : cfg.vCm;
      const prevPos = state.posCm;
      state.posCm += speed * dt;
      if (state.posCm >= 0) {
        if (prevPos < 0) {
          state.tSinceO = (state.posCm / cfg.vCm);
          state.samples = [{ s: 0, t: 0 }];
        } else {
          state.tSinceO += dt;
        }
        for (const m of [20, 40, 60, 80]) {
          if (state.posCm >= m && !state.samples.some(p => p.s === m)) {
            state.samples.push({ s: m, t: m / cfg.vCm });
          }
        }
      }
      if (state.posCm >= 85) {
        state.posCm = 85;
        state.running = false;
        renderControls();
      }
      applyTiltAndBubble();
      drawGraph();
    }
    lastTs = ts;
    rig.update();
    renderer.render(scene, camera);
  }

  return {
    mount(stageCard, ctrlCard) {
      disposed = false; ctrlEl = ctrlCard;
      stageCard.innerHTML = \`
        <div class="stage-topbar">
          <span class="pill-tag tag-mix">真 3D 玻璃管 + 2D 实时 s-t 描点</span>
          <span class="stage-sub">原书 p.135–136 学生实验 · 研究气泡的运动速度</span>
        </div>
        <div style="display:grid;grid-template-rows:0.95fr 1.05fr;gap:10px;flex:1;min-height:460px;">
          <div class="canvas-wrap-3d" id="s1-3d" style="min-height:205px;"></div>
          <canvas class="canvas-2d" id="s1-graph"></canvas>
        </div>
      \`;
      stage3dEl = document.getElementById("s1-3d");
      graphCanvas = document.getElementById("s1-graph");
      build3D(); drawGraph(); renderControls();
      lastTs = performance.now();
      tick(lastTs);
    },
    unmount() { disposed = true; cancelAnimationFrame(rafId); if (renderer) renderer.dispose(); },
    setState(patch) { Object.assign(state, patch); applyTiltAndBubble(); drawGraph(); renderControls(); },
    onResize() {
      if (renderer && stage3dEl) {
        const w = stage3dEl.clientWidth || 360, h = stage3dEl.clientHeight || 430;
        camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
      }
      drawGraph();
    }
  };
})();
`;
