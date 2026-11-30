/* An illustrative transformer pipeline. Connections represent causal context mixing. */
function createTransformerScene(canvas) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
  // Keep the text and layout native while limiting rasterization on software WebGL.
  const software = /swiftshader|llvmpipe|softpipe|software renderer/i.test(gpuName);
  renderer.setPixelRatio(software ? .65 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  scene.position.y = .42;
  const overview = new T.Group();
  const detail = new T.Group();
  scene.add(overview, detail);
  const camera = new T.PerspectiveCamera(36, 1, .1, 60);
  const cameraDistance = 16;
  const aim = new T.Vector3(.04, .16, 0);
  const focus = new T.Vector3(.66, .38, .32);
  const target = new T.Vector3();
  const blocks = [];
  const lanes = [-1.12, -.56, 0, .56, 1.12];
  const depth = [.12, -.24, .23, -.19, .15];
  const colours = [0x64c7ff, 0x6cb9ff, 0x799fff, 0x888dff, 0xa289ff, 0xb68aff];
  const glassColour = new T.Color(0x101426);
  const glowColour = new T.Color();
  const centres = [-3.24, -1.94, -.64, .66, 1.96, 3.26];
  const halfWidth = .27;
  const halfHeight = 1.6;
  const halfDepth = .92;
  const unitBox = new T.BoxGeometry(1, 1, 1);
  detail.position.set(centres[3], -.08, .28);
  detail.rotation.y = .40;
  const lineMaterial = (colour, opacity) => new T.LineBasicMaterial({
    color: colour, transparent: true, opacity, depthWrite: false,
  });
  const glass = (colour, opacity) => new T.MeshBasicMaterial({
    color: colour, transparent: true, opacity, depthWrite: false,
  });

  function lines(positions, material, parent = overview) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    const object = new T.LineSegments(geometry, material);
    parent.add(object);
    return object;
  }

  function route(from, to, lift = 0) {
    const bridge = (x, shape) => new T.Vector3(
      x,
      T.MathUtils.lerp(from.y, to.y, shape),
      T.MathUtils.lerp(from.z, to.z, shape) + lift,
    );
    return new T.CubicBezierCurve3(
      from, bridge(T.MathUtils.lerp(from.x, to.x, .42), 0),
      bridge(T.MathUtils.lerp(from.x, to.x, .58), 1),
      to,
    );
  }

  function trace(curves, material, parent = overview) {
    const vertices = [];
    for (const curve of curves) {
      const points = curve.getPoints(14);
      for (let i = 1; i < points.length; i++) vertices.push(
        points[i - 1].x, points[i - 1].y, points[i - 1].z,
        points[i].x, points[i].y, points[i].z,
      );
    }
    return lines(vertices, material, parent);
  }

  function token(x, lane, layer) {
    return new T.Vector3(x, lanes[lane], depth[lane] + Math.sin(lane * 1.4 + layer * .7) * .10);
  }

  const pointGeometry = new T.SphereGeometry(.039, 12, 9);
  const socketMaterial = glass(0x9dd3ff, .83);
  const inputRoutes = [];
  const through = Array.from({ length: lanes.length }, () => []);

  // Glass wafers show the five position channels, with context flowing from
  // each position to itself and selected positions to its right.
  for (let layer = 0; layer < centres.length; layer++) {
    const x = centres[layer];
    const hue = colours[layer];
    const volume = new T.BoxGeometry(halfWidth * 2, halfHeight * 2, halfDepth * 2);
    const box = new T.Mesh(volume, glass(hue, .43));
    box.material.color.copy(glassColour).lerp(glowColour.setHex(hue), .08);
    box.position.x = x;
    overview.add(box);

    const edges = new T.LineSegments(new T.EdgesGeometry(volume), lineMaterial(hue, .54));
    edges.position.x = x;
    overview.add(edges);

    const cornerStrokes = [];
    const ruleStrokes = [];
    for (const side of [-1, 1]) {
      const face = x + side * halfWidth;
      const insetHeight = halfHeight - .12;
      const insetDepth = halfDepth - .09;
      for (const ySign of [-1, 1]) {
        for (const zSign of [-1, 1]) {
          const y = ySign * insetHeight;
          const z = zSign * insetDepth;
          cornerStrokes.push(face, y - ySign * .19, z, face, y, z, face, y, z, face, y, z - zSign * .21);
        }
      }
      // Faint rails on the wafer put the internal links on a regular grid.
      for (const y of lanes) ruleStrokes.push(face, y, -insetDepth, face, y, insetDepth);
    }
    lines(cornerStrokes, lineMaterial(hue, .86));
    lines(ruleStrokes, lineMaterial(hue, .18));

    const direct = [];
    const context = [];
    const entries = lanes.map((_, lane) => token(x - halfWidth, lane, layer));
    const exits = lanes.map((_, lane) => token(x + halfWidth, lane, layer + .45));
    for (let to = 0; to < lanes.length; to++) {
      const ownLane = route(entries[to], exits[to]);
      direct.push(ownLane);
      through[to].push(ownLane);
      for (let from = 0; from < to; from++) {
        const selected = to - from === 1 || (from === 2 && to === 4);
        if (selected) context.push(route(entries[from], exits[to], (to - from) * .13));
      }
      if (layer < centres.length - 1) {
        through[to].push(route(exits[to], token(centres[layer + 1] - halfWidth, to, layer + 1)));
      }
    }

    trace(direct, lineMaterial(hue, .60));
    const mix = trace(context, lineMaterial(hue, .24));
    const sockets = new T.InstancedMesh(pointGeometry, glass(hue, .78), entries.length + exits.length);
    const matrix = new T.Matrix4();
    [...entries, ...exits].forEach((position, index) => {
      matrix.makeTranslation(position.x, position.y, position.z);
      sockets.setMatrixAt(index, matrix);
    });
    overview.add(sockets);
    blocks.push({ box, edges, mix });
  }

  const leftPorts = lanes.map((y, lane) => new T.Vector3(-4.64, y * 1.08, depth[lane] * .52));
  const rightPort = new T.Vector3(4.58, .025, .18);
  const finalLane = lanes.length - 1;
  const outputRoute = route(token(centres.at(-1) + halfWidth, finalLane, centres.length - .55), rightPort, .07);
  for (let lane = 0; lane < lanes.length; lane++) {
    inputRoutes.push(route(leftPorts[lane], token(centres[0] - halfWidth, lane, 0)));
  }
  trace(inputRoutes, lineMaterial(0x79d5ff, .42));
  trace(through.flatMap(curves => curves.filter((_, index) => index % 2 === 1)), lineMaterial(0x85a9ff, .29));
  trace([outputRoute], lineMaterial(0xb69aff, .62));

  const ports = new T.InstancedMesh(pointGeometry, socketMaterial, leftPorts.length + 1);
  const portMatrix = new T.Matrix4();
  [...leftPorts, rightPort].forEach((point, index) => {
    const scale = index === leftPorts.length ? 1.7 : 1.32;
    portMatrix.makeScale(scale, scale, scale).setPosition(point);
    ports.setMatrixAt(index, portMatrix);
  });
  overview.add(ports);

  const embeddings = new T.Group();
  overview.add(embeddings);
  const tokenVectors = leftPorts.map((port, row) => {
    const vector = new T.Group();
    vector.position.copy(port);
    const channels = [.3, .64, .42, .82, .52];
    const atoms = new T.InstancedMesh(unitBox, glass(0x81bbff, .84), channels.length);
    const transform = new T.Matrix4();
    for (let col = 0; col < channels.length; col++) {
      const value = channels[(row * 2 + col) % channels.length];
      transform.makeScale(.072, .088 + .19 * value, .105).setPosition(.16 + col * .125, 0, 0);
      atoms.setMatrixAt(col, transform);
      atoms.setColorAt(col, new T.Color(colours[col]).multiplyScalar(.63 + .37 * value));
    }
    vector.add(atoms);
    const positionMark = new T.Mesh(unitBox, glass(0xc5aaff, .82));
    positionMark.scale.set(.098, .16, .098);
    positionMark.position.set(.87, 0, -.04);
    vector.add(positionMark);
    embeddings.add(vector);
    return { vector, positionMark };
  });

  // The close-up opens one block into distinct, row-normalized causal heads.
  const envelope = new T.Group();
  envelope.position.set(0, -.09, -.16);
  const shell = new T.BoxGeometry(4.04, 2.38, .57);
  const shellFace = new T.Mesh(shell, glass(0x18243f, .27));
  shellFace.renderOrder = -1;
  envelope.add(shellFace, new T.LineSegments(new T.EdgesGeometry(shell), lineMaterial(0x8cafff, .45)));
  detail.add(envelope);
  const heads = new T.Group();
  detail.add(heads);
  const gridSize = 5;
  const headColours = [0x60c9ff, 0x898cff, 0xc097ff];
  const basis = new T.Matrix4();
  const ink = new T.Color();
  const headsData = headColours.map((colour, head) => {
    const group = new T.Group();
    group.position.set((head - 1) * 1.28, .28, 0);
    heads.add(group);
    const panel = new T.BoxGeometry(1.14, 1.24, .105);
    const support = new T.Mesh(panel, glass(0x111932, .94));
    group.add(support);
    group.add(new T.LineSegments(new T.EdgesGeometry(panel), lineMaterial(colour, .75)));
    const valid = new T.InstancedMesh(unitBox, glass(0xffffff, .89), 15);
    const maskStrokes = [];
    const weights = [];
    let activeCell = 0;
    for (let query = 0; query < gridSize; query++) {
      const logits = Array.from({ length: query + 1 }, (_, key) => {
        if (head === 0) return -(query - key) * 1.12;
        if (head === 1) return key === 2 ? 1.65 : -.23 * (query - key);
        return key === 0 ? 1.14 : (key + query) % 2 === 0 ? .72 : -.35;
      }).map(Math.exp);
      const total = logits.reduce((sum, weight) => sum + weight, 0);
      const y = .407 - query * .203;
      for (let key = 0; key < gridSize; key++) {
        const x = -.407 + key * .203;
        if (key > query) {
          maskStrokes.push(x - .041, y - .041, .065, x + .041, y + .041, .065,
            x - .041, y + .041, .065, x + .041, y - .041, .065);
          continue;
        }
        const weight = logits[key] / total;
        const thickness = .022 + weight * .29;
        basis.makeScale(.158, .158, thickness).setPosition(x, y, .053 + thickness / 2);
        valid.setMatrixAt(activeCell++, basis);
        weights.push({ query, weight });
      }
    }
    group.add(valid);
    lines(maskStrokes, lineMaterial(colour, .26), group);
    return { valid, weights, colour };
  });

  const mlp = new T.Group();
  detail.add(mlp);
  const mlpColours = [0x62c5ff, 0x9b92ff, 0xc0a0ff];
  const mlpPositions = [4, 9, 4].map((count, layer) => {
    const nodes = new T.InstancedMesh(unitBox, glass(mlpColours[layer], .85), count);
    const x = (layer - 1) * 1.42;
    const points = Array.from({ length: count }, (_, i) => {
      const point = new T.Vector3(x, .31 + (i / (count - 1) - .5) * 1.34, Math.cos(i * 1.38 + layer) * .12);
      const volume = .11 + ((i * 7 + layer * 5) % 9) * .013;
      basis.makeScale(.15, volume, .15).setPosition(point);
      nodes.setMatrixAt(i, basis);
      return point;
    });
    mlp.add(nodes);
    return points;
  });
  const ffCurves = [];
  for (let i = 0; i < mlpPositions[1].length; i++) {
    const core = mlpPositions[1][i];
    const before = mlpPositions[0][Math.floor(i * 4 / 9)];
    const after = mlpPositions[2][(i * 3) % 4];
    ffCurves.push(route(before, core), route(core, after));
  }
  trace(ffCurves, lineMaterial(0x9aa8ff, .38), mlp);
  const residual = new T.Group();
  detail.add(residual);
  const bypassPoints = [
    new T.Vector3(-1.86, -.60, .06), new T.Vector3(-1.86, -.85, .20),
    new T.Vector3(-1.64, -1.02, .27), new T.Vector3(1.36, -1.02, .27),
    new T.Vector3(1.61, -.85, .2), new T.Vector3(1.61, -.60, .06),
  ];
  const bypass = new T.CatmullRomCurve3(bypassPoints);
  trace([bypass], lineMaterial(0x82dcff, .70), residual);
  lines([1.50, -.65, .074, 1.72, -.65, .074, 1.61, -.77, .074, 1.61, -.53, .074],
    lineMaterial(0xc6ebff, .9), residual);
  const normalization = new T.BoxGeometry(.23, .40, .21);
  const norm = new T.LineSegments(new T.EdgesGeometry(normalization), lineMaterial(0xc6ebff, .84));
  norm.position.set(1.88, -.65, .074);
  residual.add(norm);
  lines([1.80, -.71, .19, 1.96, -.71, .19, 1.80, -.59, .19, 1.96, -.59, .19],
    lineMaterial(0xc6ebff, .74), residual);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 64;
  const glow = glowCanvas.getContext('2d');
  const gradient = glow.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,.92)');
  gradient.addColorStop(.24, 'rgba(255,255,255,.35)');
  gradient.addColorStop(.63, 'rgba(255,255,255,.07)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  glow.fillStyle = gradient;
  glow.fillRect(0, 0, 64, 64);
  const glowTexture = new T.CanvasTexture(glowCanvas);

  function pulse(colour, parent = overview) {
    const group = new T.Group();
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glowTexture, color: colour, opacity: .68, depthWrite: false,
      blending: T.AdditiveBlending,
    }));
    halo.scale.set(.35, .35, 1);
    group.add(halo);
    const centre = new T.Mesh(pointGeometry, glass(0xe3f2ff, .98));
    group.add(centre);
    parent.add(group);
    return group;
  }

  const particles = lanes.map((_, lane) => pulse(lane < 3 ? 0x89d8ff : 0xa68dff));
  const answerPulse = pulse(0xc4aaff);
  const skipPulse = pulse(0xb4e8ff, residual);
  const feedForwardPulse = pulse(0xd5c2ff, mlp);
  const at = new T.Vector3();
  const arrivalTime = 9.48;
  const stableTime = 12.1;
  const entryLayer = 3;
  const generationStart = 8.20;
  const transit = .29;

  function fade(group) {
    const materials = new Map();
    group.traverse(node => {
      if (node.material) materials.set(node.material, node.material.opacity);
    });
    return opacity => {
      group.visible = opacity > .005;
      if (!group.visible) return;
      for (const [material, base] of materials) material.opacity = base * opacity;
    };
  }

  const fadeOverview = fade(overview);
  const fadeEnvelope = fade(envelope);
  const fadeHeads = fade(heads);
  const fadeResidual = fade(residual);
  const fadeMlp = fade(mlp);
  let renderedTime = -1;
  let width = 0;
  let height = 0;
  let stageWidth = 0;
  let stageHeight = 0;
  let viewLeft = 0;
  let viewTop = 0;

  function placePulse(particle, curve, time, intensity = 1) {
    curve.getPoint(T.MathUtils.clamp(time, 0, 1), at);
    particle.position.copy(at);
    particle.scale.setScalar(intensity);
    particle.visible = true;
  }

  function placeFlow(particle, lane, seconds) {
    const inputProgress = (seconds - 1.17 - lane * .095) / .73;
    const runtime = seconds - generationStart - lane * .034;
    const layerOffset = Math.floor(runtime / transit);
    const layer = entryLayer + layerOffset;
    const exitTime = generationStart + (centres.length - entryLayer - .49) * transit + lane * .034;
    if (inputProgress >= 0 && inputProgress < 1) {
      placePulse(particle, inputRoutes[lane], inputProgress);
    } else if (lane === finalLane && seconds >= exitTime && seconds < arrivalTime) {
      placePulse(particle, outputRoute, (seconds - exitTime) / (arrivalTime - exitTime), .83);
    } else if (layerOffset >= 0 && layer < centres.length) {
      const inLayer = (runtime - layerOffset * transit) / transit;
      if (inLayer < .51) {
        placePulse(particle, through[lane][layer * 2], inLayer / .51);
      } else if (layer < centres.length - 1) {
        placePulse(particle, through[lane][layer * 2 + 1], (inLayer - .51) / .49, .84);
      }
    }
  }

  function ease(seconds, start, end) {
    return T.MathUtils.smoothstep(seconds, start, end);
  }

  function update(seconds, closeUp) {
    const overviewOpacity = 1 - .97 * closeUp;
    fadeOverview(overviewOpacity);
    for (let i = 0; i < blocks.length; i++) {
      const position = (seconds - generationStart - (i - entryLayer) * transit - .12) / .24;
      const energy = i >= entryLayer ? Math.max(0, 1 - Math.abs(position)) : 0;
      blocks[i].box.material.opacity = (.44 + energy * .15) * overviewOpacity;
      blocks[i].edges.material.opacity = (.59 + energy * .37) * overviewOpacity;
      blocks[i].mix.material.opacity = (.26 + energy * .52) * overviewOpacity;
    }

    particles.forEach((particle, lane) => {
      const { vector, positionMark } = tokenVectors[lane];
      const reveal = ease(seconds, .36 + lane * .13, .59 + lane * .13);
      vector.visible = reveal > .005;
      vector.scale.set(1, reveal, 1);
      positionMark.visible = seconds >= .92 + lane * .09;
      particle.visible = false;
      placeFlow(particle, lane, seconds);
    });

    const answerPhase = seconds >= 10.62 ? (seconds - 10.62) / .8 : (seconds - arrivalTime) / .8;
    answerPulse.visible = answerPhase >= 0 && answerPhase < 1;
    if (answerPulse.visible) {
      answerPulse.position.copy(rightPort);
      answerPulse.scale.setScalar(.78 + Math.sin(answerPhase * Math.PI) * .76);
    }

    const resolveHeads = 1 - ease(seconds, 7.12, 7.38);
    fadeEnvelope(closeUp);
    fadeHeads(closeUp * resolveHeads);
    fadeResidual(closeUp * ease(seconds, 6.65, 6.90));
    fadeMlp(closeUp * ease(seconds, 7.12, 7.38));
    if (heads.visible) {
      for (const { valid, weights, colour } of headsData) {
        weights.forEach(({ query, weight }, index) => {
          const rowTime = 3.27 + query * .30;
          const light = ease(seconds, rowTime, rowTime + .18);
          const scan = Math.max(0, 1 - Math.abs((seconds - rowTime - .13) / .18));
          ink.setHex(colour).multiplyScalar(.15 + light * (.32 + Math.sqrt(weight) * .53) + scan * .22);
          valid.setColorAt(index, ink);
        });
        valid.instanceColor.needsUpdate = true;
      }
    }

    const skip = (seconds - 6.71) / .73;
    skipPulse.visible = skip >= 0 && skip < 1;
    if (skipPulse.visible) placePulse(skipPulse, bypass, skip, 1.08);
    const m = (seconds - 7.35) / .66;
    feedForwardPulse.visible = m >= 0 && m < 1;
    if (feedForwardPulse.visible) placePulse(feedForwardPulse, ffCurves[m < .52 ? 8 : 9], m < .52 ? m / .52 : (m - .52) / .48);
  }

  function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return false;
    stageWidth = canvas.parentElement.clientWidth;
    stageHeight = canvas.parentElement.clientHeight;
    viewLeft = canvas.offsetLeft;
    viewTop = canvas.offsetTop;
    camera.aspect = stageWidth / stageHeight;
    const viewHeight = Math.max(8.9, 20.4 / camera.aspect);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(viewHeight / (2 * cameraDistance)));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    return true;
  }

  function render(time) {
    const seconds = Math.min(stableTime, time);
    const resized = width !== canvas.clientWidth || height !== canvas.clientHeight;
    if (resized && !fit()) return;
    if (!width || !height || (!resized && renderedTime === seconds)) return;
    renderedTime = seconds;
    const closeUp = ease(seconds, 2.4, 3.25) * (1 - ease(seconds, 7.68, 8.20));
    const angle = .405 + Math.sin(seconds * .31) * .021 * (1 - closeUp);
    const distance = cameraDistance * (1 - .48 * closeUp);
    camera.setViewOffset(stageWidth, stageHeight, viewLeft + stageWidth * .205 * closeUp, viewTop, width, height);
    target.copy(aim).lerp(focus, closeUp);
    camera.position.set(
      target.x + Math.sin(angle) * distance,
      target.y + 2.89 - closeUp * 1.67,
      target.z + Math.cos(angle) * distance,
    );
    camera.lookAt(target);
    update(seconds, closeUp);
    renderer.render(scene, camera);
  }

  // Keep the last composition in frame when resizing or entering fullscreen.
  new ResizeObserver(() => { if (renderedTime >= 0) render(renderedTime); }).observe(canvas);
  return { render };
}
