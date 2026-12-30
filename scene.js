// A cutaway stage for each department. The app owns the roster and task state.
(function buildOffice(T) {
  if (!T) return;
  const floor = $("floor"),
    canvas = document.createElement("canvas");
  let renderer;
  try {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl) return;
    renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true });
  } catch {
    return;
  }
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1, 0.1, 90);
  const V = T.Vector3,
    cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(0.5, 12, 8);
  const drum = new T.CylinderGeometry(0.5, 0.5, 1, 16),
    mats = new Map();
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function shape(parent, x, y, z, w, h, d, color, geo = cube) {
    if (!mats.has(color)) mats.set(color, new T.MeshLambertMaterial({ color }));
    const m = new T.Mesh(geo, mats.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    parent.add(m);
    return m;
  }
  // Batch all stationary parts into one draw call per geometry per room.
  function batch(g) {
    g.updateMatrixWorld();
    for (const geo of [cube, ball, drum]) {
      const parts = [];
      g.traverse((o) => {
        if (o.geometry === geo && !o.isInstancedMesh) parts.push(o);
      });
      if (!parts.length) continue;
      const mesh = new T.InstancedMesh(
        geo,
        new T.MeshLambertMaterial(),
        parts.length,
      );
      parts.forEach((o, i) => {
        mesh.setMatrixAt(i, o.matrixWorld);
        mesh.setColorAt(i, o.material.color);
        o.removeFromParent();
      });
      g.add(mesh);
    }
  }
  function art(parent, x, y, z, w, h, paint) {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = Math.round((768 * h) / w);
    paint(c.getContext("2d"), c.width, c.height);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map }),
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const ink = 0x242539,
    wood = 0xd48d5e,
    cream = 0xffedcb;
  const corners = [
    [-3.1, -2.12],
    [3.1, -2.12],
    [-3.1, 1.92],
    [3.1, 1.92],
  ];
  function plant(g, x, z, h) {
    shape(g, x, 0.34, z, 0.83, 0.68, 0.83, cream, drum);
    shape(g, x, 0.69, z, 0.68, 0.06, 0.68, 0x534238, drum);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        l = h * (0.58 + 0.19 * (i % 3));
      const stem = group(g, x, 0.67, z);
      stem.rotation.y = a;
      const leaf = shape(
        stem,
        0.27,
        l * 0.4,
        0,
        0.33,
        l,
        0.23,
        [0x46ac86, 0x1c8169, 0x72d598][i % 3],
        ball,
      );
      leaf.rotation.z = -0.48;
    }
  }
  function person(g, k, standing = false) {
    const skin = [
      0xc67a51, 0xffc292, 0x9f5f48, 0xf3bb91, 0x975848, 0xffba80, 0xc38668,
      0xffcc9c, 0xd99165,
    ][k];
    const hair = [
      0x462c39, 0x292543, 0xb24d30, 0x653b83, 0x231932, 0x883e2e, 0x37325d,
      0x533042, 0x352039,
    ][k];
    const shirt = standing
      ? 0xffb929
      : [0x36a4df, 0x37b994, 0xe66688, 0xa47fea][k % 4];
    const body = group(g),
      head = group(body, 0, 1.65, 0),
      hands = [],
      feet = [];
    shape(body, 0, 1, 0, 0.72, 0.77, 0.48, shirt);
    shape(body, 0, 1.29, 0.251, 0.17, 0.18, 0.026, cream);
    shape(head, 0, 0, 0, 0.74, 0.66, 0.66, skin);
    shape(head, 0, 0.34, -0.035, 0.82, 0.23, 0.77, hair);
    shape(head, -0.23, 0.19, 0.33, 0.33, 0.22, 0.09, hair);
    shape(head, 0, 0.08, -0.3, 0.8, 0.55, 0.18, hair);
    if (k % 3 === 0) shape(head, 0, 0.45, -0.2, 0.43, 0.43, 0.43, hair, ball);
    if (k % 3 === 1)
      shape(head, 0, 0.46, 0.03, 0.74, 0.18, 0.64, hair).rotation.z = 0.12;
    if (k % 3 === 2) shape(head, 0, 0.28, 0, 0.91, 0.52, 0.77, hair, ball);
    for (const s of [-1, 1]) {
      shape(head, s * 0.16, 0.005, 0.338, 0.064, 0.1, 0.04, ink);
      shape(head, s * 0.39, 0.055, 0, 0.095, 0.34, 0.39, hair);
      if (!standing)
        shape(head, s * 0.44, 0.035, 0.02, 0.112, 0.32, 0.29, shirt, drum);
      if (k % 2 === 0 && !standing)
        shape(head, s * 0.175, -0.08, 0.354, 0.25, 0.024, 0.03, ink);
      const arm = group(body, s * 0.432, 1.24, 0.02);
      hands.push(arm);
      shape(arm, 0, -0.208, 0, 0.198, 0.44, 0.26, shirt);
      shape(arm, 0, -0.49, 0, 0.18, 0.19, 0.223, skin);
      const leg = group(body, s * 0.19, 0.65, 0);
      feet.push(leg);
      shape(leg, 0, -0.24, 0, 0.265, 0.5, 0.34, ink);
      shape(leg, 0, -0.54, 0.07, 0.3, 0.19, 0.5, standing ? ink : cream);
      if (!standing) leg.rotation.x = -0.6;
    }
    shape(head, 0, -0.158, 0.345, 0.125, 0.025, 0.02, 0x863e42);
    return { body, head, hands, feet };
  }
  function department(game) {
    const stage = group(world),
      g = group(stage),
      employees = [];
    const accent = game ? 0xff8599 : 0x61e3da;
    const wall = game ? 0x5f426b : 0x324962;
    shape(g, 0, -0.32, 0, 14.4, 0.51, 10.35, 0x22253c);
    for (let i = 0; i < 20; i++)
      shape(
        g,
        0,
        -0.065,
        -4.75 + i * 0.5,
        13.98,
        0.12,
        0.488,
        i % 3 ? 0x9c796b : 0xa48273,
      );
    shape(g, 0, 1.86, -5, 14.4, 3.9, 0.26, wall);
    shape(g, 0, 3.85, -5, 14.45, 0.14, 0.41, ink);
    shape(g, 0, 0.15, -4.82, 14, 0.23, 0.13, ink);
    for (const side of [-1, 1]) {
      shape(g, side * 7, 1.86, -3.47, 0.21, 3.87, 3.17, wall);
      shape(g, side * 7, 0.38, 1.49, 0.21, 0.8, 6.86, wall);
      shape(g, side * 7, 0.82, 1.49, 0.26, 0.09, 6.86, accent);
      const wx = side * 4.17;
      shape(g, wx, 2.32, -4.8, 4.83, 2.57, 0.19, ink);
      art(stage, wx, 2.32, -4.68, 4.58, 2.34, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, game ? "#3b327c" : "#5798db");
        sky.addColorStop(1, game ? "#fd8e93" : "#ffe2ac");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#fff4cd";
        ctx.beginPath();
        ctx.arc(w * 0.75, h * 0.32, 48, 0, 7);
        ctx.fill();
        for (let i = 0; i < 19; i++) {
          const y = h * (0.38 + 0.42 * Math.abs(Math.cos(1.3 * i + side)));
          ctx.fillStyle = i % 2 ? "#394369" : "#625c87";
          ctx.fillRect(i * 43, y, 53, h);
          ctx.fillStyle = "#ffdda7";
          for (let j = 0; j < 5; j++)
            ctx.fillRect(i * 43 + 10, y + 12 + 28 * j, 13, 10);
        }
      });
      for (const n of [-1, 1])
        shape(g, wx + n * 0.8, 2.32, -4.63, 0.082, 2.48, 0.1, ink);
      shape(g, wx, 1.08, -4.59, 5, 0.14, 0.58, wood);
      plant(g, side * 6.1, -3.94, 2.1);
      plant(g, side * 6.13, 3.95, 1.35);
      shape(g, side * 6.66, 0.65, -0.14, 0.69, 1.3, 2.68, ink);
      for (let n = 0; n < 9; n++)
        shape(
          g,
          side * 6.29,
          0.87,
          -1.2 + n * 0.25,
          0.13,
          0.61,
          0.19,
          [cream, wood, accent, wall][n % 4],
        );
      shape(g, side * 6.6, 1.33, -0.14, 0.88, 0.12, 2.78, wood);
    }
    art(stage, 0, 2.62, -4.845, 3.23, 1.24, (ctx, w, h) => {
      ctx.fillStyle = "#171d36";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.fillStyle = game ? "#ff97c2" : "#65ebdc";
      ctx.font = "bold 57px monospace";
      ctx.fillText(game ? "02 / PLAY" : "01 / BUILD", w / 2, 100);
      ctx.fillStyle = "white";
      ctx.font = "bold 86px sans-serif";
      ctx.fillText(game ? "GAME STUDIO" : "ENGINEERING", w / 2, 217);
    });
    shape(g, 0, 0.006, 0, 2.65, 0.02, 9.85, game ? 0x493657 : 0x294853);
    for (const s of [-1, 1])
      shape(g, s * 1.23, 0.02, 0, 0.029, 0.012, 9.77, accent);
    for (let k = 0; k < 4; k++) {
      const [a, b] = corners[k],
        d = group(g, a, 0, b);
      shape(d, 0, 0.017, 0, 4, 0.029, 3.27, game ? 0x69405f : 0x434364);
      shape(d, 0, 0.045, 0, 3.78, 0.029, 3.04, game ? 0x51354f : 0x343551);
      shape(d, 0, 1, 0.22, 3.38, 0.17, 1.34, 0xe7ac76);
      shape(d, 0, 0.86, 0.22, 3.24, 0.15, 1.2, ink);
      for (const side of [-1, 1]) {
        shape(d, side * 1.45, 0.48, 0.24, 0.14, 0.9, 1.07, ink);
        shape(d, side * 1.45, 0.15, 0.24, 0.26, 0.09, 1.26, accent);
      }
      shape(d, -0.66, 1.32, 0.39, 0.15, 0.54, 0.14, ink);
      shape(d, -0.66, 1.12, 0.39, 0.65, 0.09, 0.38, ink);
      shape(d, -0.66, 1.76, 0.42, 1.61, 0.98, 0.13, ink);
      art(stage, a - 0.66, 1.76, b + 0.494, 1.45, 0.81, (ctx, w, h) => {
        ctx.fillStyle = "#111832";
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = ["#60efda", "#c598ff", "#ffb276"][i % 3];
          if (game) {
            ctx.fillRect(i * 76, 290 - 120 * Math.sin(i * 0.6), 73, 35);
            if (i === 3) ctx.fillRect(237, 85, 55, 61);
          } else
            ctx.fillRect(
              45 + (i % 3) * 57,
              32 + i * 39,
              129 + (i % 4) * 94,
              14,
            );
        }
      });
      shape(d, 0.61, 1.107, 0.28, 0.89, 0.055, 0.36, ink);
      for (let i = 0; i < 6; i++)
        shape(d, 0.27 + i * 0.13, 1.14, 0.28, 0.09, 0.026, 0.25, cream);
      shape(d, 1.36, 1.25, 0.45, 0.255, 0.34, 0.255, cream, drum);
      shape(d, 1.36, 1.43, 0.45, 0.205, 0.01, 0.205, 0x50312a, drum);
      shape(d, 0.6, 0.84, -1.15, 0.96, 1.46, 0.27, ink);
      shape(d, 0.6, 0.61, -0.73, 1, 0.17, 0.91, ink);
      const worker = person(
        group(stage, a + 0.6, 0.19, b - 0.62),
        k + 4 * game,
      );
      const lamp = shape(
        stage,
        a + 0.05,
        1.32,
        b + 0.48,
        0.076,
        0.055,
        0.05,
        accent,
      );
      employees.push({ ...worker, lamp });
    }
    const security = group(stage, 0, 0, -4.03);
    shape(security, 0, 0.54, 0.1, 2.23, 1.08, 0.85, ink);
    shape(security, 0, 1.08, 0.1, 2.32, 0.12, 0.97, wood);
    shape(security, 0, 0.73, 0.54, 2.12, 0.052, 0.04, accent);
    shape(security, -0.46, 1.45, 0.23, 1.04, 0.63, 0.11, ink);
    for (let j = 0; j < 4; j++)
      shape(
        security,
        -0.5,
        1.64 - j * 0.12,
        0.292,
        0.74 - j * 0.08,
        0.03,
        0.02,
        accent,
      );
    const guard = person(group(security, 0.52, 0.05, -0.29), 4);
    guard.body.scale.setScalar(0.84);
    guard.hands.forEach((a) => (a.rotation.x = -1.2));
    if (game) {
      for (const side of [-1, 1]) {
        const toy = group(g, 6.52 * side, 1.44, 0);
        shape(toy, 0, 0.18, 0, 0.58, 0.43, 0.9, ink);
        shape(toy, 0, 0.51, 0, 0.14, 0.44, 0.14, cream, drum);
        shape(toy, 0, 0.82, 0, 0.4, 0.4, 0.4, 0xff487d, ball);
      }
    }
    batch(g);
    return { stage, employees, security, guard };
  }
  const rooms = [department(0), department(1)],
    boss = person(world, 8, true);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.54, 24),
    new T.MeshBasicMaterial({
      color: 0x060812,
      transparent: true,
      opacity: 0.35,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  world.add(shadow);
  const ring = new T.Mesh(
    new T.RingGeometry(0.54, 0.62, 32),
    new T.MeshBasicMaterial({ color: 0xffd263 }),
  );
  ring.rotation.x = -Math.PI / 2;
  world.add(ring);
  const selected = new T.Mesh(
    new T.RingGeometry(0.94, 1, 4, 1, Math.PI / 4),
    new T.MeshBasicMaterial({ color: 0x87ffcb }),
  );
  selected.rotation.x = -Math.PI / 2;
  selected.scale.set(2.82, 2.32, 1);
  world.add(selected);
  world.background = new T.Color(0x151927);
  world.add(new T.HemisphereLight(0xfff3e7, 0xaeb1ed, 1.94));
  const key = new T.DirectionalLight(0xffead5, 2.12);
  key.position.set(5, 9, 6);
  world.add(key);
  const rim = new T.DirectionalLight(0xb4daff, 1.33);
  rim.position.set(-5, 5, -6);
  world.add(rim);
  let yaw = 0.17,
    pitch = 0.56,
    zoom = 1,
    path = [],
    drag = null,
    dirty = true,
    prior = -1;
  const pos = boss.body.position,
    ray = new T.Raycaster(),
    ground = new T.Plane(new V(0, 1, 0), 0);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tag = add("floor", "span", "CEO");
  tag.className = "bossTag";
  function updateCamera() {
    yaw = Math.max(-1.15, Math.min(1.15, yaw));
    pitch = Math.max(0.28, Math.min(1.16, pitch));
    zoom = Math.max(0.82, Math.min(1.65, zoom));
    const dist =
      (Math.max(17.3, 24 / camera.aspect) + Math.abs(yaw) * 1.4) / zoom;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      1.05 + dist * Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(0, 1.05, 0);
    camera.updateMatrixWorld();
    dirty = true;
  }
  function resize() {
    const w = floor.clientWidth,
      h = floor.clientHeight;
    if (!h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(w, h, false);
    updateCamera();
  }
  function open(x, z) {
    return (
      Math.abs(x) <= 5.8 &&
      Math.abs(z) <= 4.35 &&
      (local || z >= -3.25 || Math.abs(x) > 1.6) &&
      !corners.some(
        ([a, b]) => Math.abs(x - a) < 2.06 && Math.abs(z - b) < 1.59,
      )
    );
  }
  // Route clicks over a half-unit grid, selecting the closest reachable point.
  function route(x, z) {
    const list = [
        { x: Math.round(pos.x * 2) / 2, z: Math.round(pos.z * 2) / 2 },
      ],
      seen = new Set();
    let best = list[0],
      dist = Infinity;
    for (const n of list) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < dist) {
        best = n;
        dist = d;
      }
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ]) {
        const a = n.x + dx,
          b = n.z + dz,
          id = a + "," + b;
        if (!seen.has(id) && open(a, b)) {
          seen.add(id);
          list.push({ x: a, z: b, prev: n });
        }
      }
    }
    path = [];
    if (reduced) {
      pos.x = best.x;
      pos.z = best.z;
      dirty = true;
      return;
    }
    for (let n = best; n; n = n.prev) path.unshift(n);
  }
  // Use the same physical desk for the interaction cue and Enter key.
  function proximity() {
    const candidates = corners.map(([x, z], i) => ({
      id: room * 4 + i,
      distance: Math.hypot(pos.x - x, pos.z - z),
      range: 3.2,
    }));
    if (!local) candidates.push({
      id: 8,
      distance: Math.hypot(pos.x, pos.z + 4.03),
      range: 1.65,
    });
    candidates.sort((a, b) => a.distance - b.distance);
    const [first, second] = candidates;
    const clear = second.distance - first.distance > 0.06;
    return {
      closest: first.id,
      nearby: clear && first.distance <= first.range ? first.id : null,
    };
  }

  const prompt = add("floor", "button", "", () => {
    const id = proximity().nearby;
    if (id === null) return;
    select(id, false);
    if (matchMedia("(max-width:900px)").matches)
      $("profile").scrollIntoView({ block: "start" });
  });
  prompt.id = "nearbyDesk";
  prompt.hidden = true;
  prompt.style.cssText = [
    "position:absolute", "top:10px", "left:50%", "transform:translateX(-50%)",
    "z-index:3", "max-width:95%", "overflow:hidden", "text-overflow:ellipsis",
    "white-space:nowrap", "padding:8px 12px", "border-radius:20px",
    "background:#152a31f5", "border:1px solid #8de9cb", "color:#c1ffe7",
    "box-shadow:0 4px 16px #0003", "font-size:clamp(11px,1.6cqw,14px)",
  ].join(";");
  function updatePrompt() {
    const id = proximity().nearby;
    prompt.hidden = id === null;
    if (id === null) return;
    const status = !local && state.team[id].vacant ? "Vacant" :
      local ? phase(current(id)) : current(id)?.status || "Idle";
    const text = "↵ Inspect " + names[id] + " · " + roles[id] + " · " + status;
    if (text !== prompt.textContent) prompt.textContent = text;
  }

  const held = new Set();
  function press(e) {
    if (
      $("modal").open ||
      e.target.matches("input,select,textarea") ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    const k = e.key.toLowerCase();
    if ("wasd".split("").includes(k)) {
      held.add(k);
      path = [];
      document.activeElement.blur();
      e.preventDefault();
    }
    if (k === "q" || k === "e") {
      yaw += k === "q" ? -0.13 : 0.13;
      updateCamera();
    }
    if (k === "enter" && !e.target.matches("button")) select(proximity().closest, false);
  }
  function release(e) {
    held.delete(e.key.toLowerCase());
  }
  function clear() {
    held.clear();
  }
  function click(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (e.clientX - r.left)) / r.width - 1,
        y: 1 - (2 * (e.clientY - r.top)) / r.height,
      },
      camera,
    );
    if (
      !local &&
      ray.ray.intersectsBox(
        new T.Box3(new V(-1.17, 0, -4.56), new V(1.17, 1.95, -3.52)),
      )
    ) {
      select(8);
      return;
    }
    const hits = corners
      .map(([x, z], i) => {
        const hit = ray.ray.intersectBox(
          new T.Box3(
            new V(x - 1.7, 0, z - 1.25),
            new V(x + 1.7, 2.37, z + 0.95),
          ),
          new V(),
        );
        return { i, d: hit ? hit.distanceTo(camera.position) : Infinity };
      })
      .sort((a, b) => a.d - b.d);
    if (isFinite(hits[0].d)) select(room * 4 + hits[0].i);
    else {
      const hit = ray.ray.intersectPlane(ground, new V());
      if (hit) route(hit.x, hit.z);
    }
    document.activeElement.blur();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) {
      yaw = drag.yaw - dx * 0.007;
      pitch = drag.pitch + dy * 0.006;
      updateCamera();
    }
  };
  canvas.onpointerup = (e) => {
    if (drag && !drag.moved) click(e);
    drag = null;
  };
  canvas.onpointercancel = () => (drag = null);
  $("left").onclick = () => {
    yaw -= 0.24;
    updateCamera();
  };
  $("right").onclick = () => {
    yaw += 0.24;
    updateCamera();
  };
  $("near").onclick = () => {
    zoom += 0.13;
    updateCamera();
  };
  $("far").onclick = () => {
    zoom -= 0.13;
    updateCamera();
  };
  $("homeView").onclick = () => {
    yaw = 0.17;
    pitch = 0.56;
    zoom = 1;
    updateCamera();
  };
  function label(el, x, y, z) {
    const v = new V(x, y, z).project(camera);
    el.style.left = (v.x + 1) * 50 + "%";
    el.style.top = (1 - v.y) * 50 + "%";
    el.style.visibility =
      Math.abs(v.x) > 1 || Math.abs(v.y) > 1 ? "hidden" : "visible";
  }
  function move(dt, t) {
    let dx = 0,
      dz = 0;
    const step = dt * 4.5;
    if (held.size) {
      const side = held.has("d") - held.has("a"),
        front = held.has("s") - held.has("w");
      dx = side * Math.cos(yaw) + front * Math.sin(yaw);
      dz = front * Math.cos(yaw) - side * Math.sin(yaw);
    } else if (path.length) {
      dx = path[0].x - pos.x;
      dz = path[0].z - pos.z;
      if (Math.hypot(dx, dz) <= step) path.shift();
    }
    const scale = Math.min(1, step / (Math.hypot(dx, dz) || 1));
    if (open(pos.x + dx * scale, pos.z)) pos.x += dx * scale;
    if (open(pos.x, pos.z + dz * scale)) pos.z += dz * scale;
    if (dx || dz) boss.body.rotation.y = Math.atan2(dx, dz);
    const swing = (dx || dz) && !reduced ? Math.sin(t * 0.014) * 0.52 : 0;
    boss.feet.forEach((leg, i) => {
      leg.rotation.x = i ? swing : -swing;
      boss.hands[i].rotation.x = -leg.rotation.x;
    });
    pos.y = 0.045 + Math.abs(swing) * 0.1;
    ring.position.set(pos.x, 0.077, pos.z);
    shadow.position.copy(ring.position);
  }
  let last = 0;
  function frame(t) {
    if (!window.office3D) return;
    requestAnimationFrame(frame);
    if (t - last < (held.size || path.length || drag ? 16 : 70) && !dirty)
      return;
    const dt = Math.min(0.06, (t - last) / 1000);
    last = t;
    if (prior !== room) {
      rooms.forEach(({ stage }, i) => (stage.visible = i === room));
      prior = room;
      dirty = true;
    }
    const moving = held.size || path.length;
    move(dt, t);
    if (moving || dirty) updatePrompt();
    if (dirty)
      corners.forEach(([a, b], i) =>
        label(
          $("desks").children[i],
          a,
          i < 2 ? 2.7 : 0.22,
          b + (i < 2 ? -0.65 : 1.32),
        ),
      );
    label(tag, pos.x, 2.62, pos.z);
    selected.visible = slot !== 8;
    if (selected.visible) {
      const [a, b] = corners[slot % 4];
      selected.position.set(a, 0.087, b);
    }
    const shared = rooms[room];
    shared.security.visible = !local;
    shared.guard.body.visible = !state.team[8].vacant;
    let active = !local && current(8)?.status === "Running" && !reduced;
    shared.guard.head.rotation.y = active ? 0.18 * Math.sin(t * 0.003) : 0;
    rooms[room].employees.forEach((worker, k) => {
      const i = room * 4 + k,
        job = current(i),
        busy = job?.status === "Running" && !(local && api.disconnected);
      worker.body.visible = local || !state.team[i].vacant;
      const motion = busy && !reduced;
      active ||= motion;
      worker.head.rotation.y =
        -0.32 + (motion ? 0.13 * Math.sin(t * 0.002 + k) : 0);
      worker.head.rotation.x = motion
        ? 0.16 + 0.07 * Math.sin(t * 0.005 + k)
        : 0;
      worker.hands.forEach(
        (arm, n) =>
          (arm.rotation.x =
            -1.2 + (motion ? 0.17 * Math.sin(t * 0.015 + k + n * 3) : 0)),
      );
      worker.lamp.visible = !motion || Math.sin(t * 0.008 + k) > 0;
    });
    if (dirty || moving || active) renderer.render(world, camera);
    dirty = false;
  }
  window.office3D = {
    visit(i, walk) {
      dirty = true;
      if (i === 8 && walk) route(0, -3);
      else if (i < 8 && walk) route(i % 2 ? 0.87 : -0.87, corners[i % 4][1]);
    },
    get nearby() {
      return proximity().nearby;
    },
    get position() {
      return [pos.x, pos.z];
    },
    get angle() {
      return yaw;
    },
  };
  const repaint = new MutationObserver(() => (dirty = true));
  repaint.observe($("desks"), { childList: true, subtree: true });
  const observer = new ResizeObserver(resize);
  canvas.addEventListener("webglcontextlost", () => {
    window.office3D = null;
    canvas.remove();
    tag.remove();
    prompt.remove();
    observer.disconnect();
    repaint.disconnect();
    floor.classList.remove("spatial");
    $("camera").hidden = true;
    removeEventListener("keydown", press);
    removeEventListener("keyup", release);
    removeEventListener("blur", clear);
    select(slot, false);
  });
  addEventListener("keydown", press);
  addEventListener("keyup", release);
  addEventListener("blur", clear);
  floor.prepend(canvas);
  floor.classList.add("spatial");
  $("camera").hidden = false;
  observer.observe(floor);
  resize();
  requestAnimationFrame(frame);
})(window.THREE);
