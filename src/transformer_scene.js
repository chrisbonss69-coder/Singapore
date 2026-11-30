/* A causal Transformer metaphor with one pass from the prompt to the answer. */
function createTransformerScene(canvas) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : '';
  const software = /swiftshader|llvmpipe|softpipe|software renderer/i.test(gpuName);
  renderer.setPixelRatio(software ? .65 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  scene.position.y = .42;
  const camera = new T.PerspectiveCamera(36, 1, .1, 60);
  const cameraDistance = 16;
  const aim = new T.Vector3(.04, .16, 0);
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
  const lineMaterial = (colour, opacity) => new T.LineBasicMaterial({
    color: colour, transparent: true, opacity, depthWrite: false,
  });
  const glass = (colour, opacity) => new T.MeshBasicMaterial({
    color: colour, transparent: true, opacity, depthWrite: false,
  });
  const pointGeometry = new T.SphereGeometry(.039, 12, 9);

  function lines(positions, material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    const object = new T.LineSegments(geometry, material);
    scene.add(object);
    return object;
  }

  function route(from, to, lift = 0) {
    const bridge = (portion, shape) => new T.Vector3(
      T.MathUtils.lerp(from.x, to.x, portion), shape.y, shape.z + lift,
    );
    return new T.CubicBezierCurve3(from, bridge(.42, from), bridge(.58, to), to);
  }

  function trace(curves, material) {
    const vertices = [];
    for (const curve of curves) {
      const points = curve.getPoints(14);
      for (let i = 1; i < points.length; i++) {
        vertices.push(
          points[i - 1].x, points[i - 1].y, points[i - 1].z,
          points[i].x, points[i].y, points[i].z,
        );
      }
    }
    return lines(vertices, material);
  }

  function token(x, lane, layer) {
    return new T.Vector3(x, lanes[lane], depth[lane] + Math.sin(lane * 1.4 + layer * .7) * .10);
  }

  const leftPorts = lanes.map((y, lane) => new T.Vector3(-4.64, y * 1.08, depth[lane] * .52));
  const rightPort = new T.Vector3(4.58, .025, .18);
  const inputRoutes = leftPorts.map((port, lane) => route(port, token(centres[0] - halfWidth, lane, 0)));
  const paths = inputRoutes.map(curve => {
    const path = new T.CurvePath();
    path.add(curve);
    return path;
  });
  const between = [];
  const matrix = new T.Matrix4();

  for (const [layer, x] of centres.entries()) {
    const hue = colours[layer];
    const volume = new T.BoxGeometry(halfWidth * 2, halfHeight * 2, halfDepth * 2);
    const box = new T.Mesh(volume, glass(hue, .43));
    box.material.color.copy(glassColour).lerp(glowColour.setHex(hue), .08);
    box.position.x = x;
    scene.add(box);

    const edges = new T.LineSegments(new T.EdgesGeometry(volume), lineMaterial(hue, .59));
    edges.position.x = x;
    scene.add(edges);

    const corners = [];
    const rails = [];
    for (const side of [-1, 1]) {
      const face = x + side * halfWidth;
      const insetHeight = halfHeight - .12;
      const insetDepth = halfDepth - .09;
      for (const ySign of [-1, 1]) {
        for (const zSign of [-1, 1]) {
          const y = ySign * insetHeight;
          const z = zSign * insetDepth;
          corners.push(face, y - ySign * .19, z, face, y, z, face, y, z, face, y, z - zSign * .21);
        }
      }
      for (const y of lanes) rails.push(face, y, -insetDepth, face, y, insetDepth);
    }
    lines(corners, lineMaterial(hue, .86));
    lines(rails, lineMaterial(hue, .18));

    const entries = lanes.map((_, lane) => token(x - halfWidth, lane, layer));
    const exits = lanes.map((_, lane) => token(x + halfWidth, lane, layer + .45));
    const direct = [];
    const context = [];
    for (let lane = 0; lane < lanes.length; lane++) {
      const ownLane = route(entries[lane], exits[lane]);
      direct.push(ownLane);
      paths[lane].add(ownLane);
      if (lane > 0) context.push(route(entries[lane - 1], exits[lane], .13));
      if (layer < centres.length - 1) {
        const next = route(exits[lane], token(centres[layer + 1] - halfWidth, lane, layer + 1));
        between.push(next);
        paths[lane].add(next);
      }
    }
    trace(direct, lineMaterial(hue, .60));
    const mix = trace(context, lineMaterial(hue, .24));
    const sockets = new T.InstancedMesh(pointGeometry, glass(hue, .78), entries.length + exits.length);
    [...entries, ...exits].forEach((position, index) => {
      matrix.makeTranslation(position.x, position.y, position.z);
      sockets.setMatrixAt(index, matrix);
    });
    scene.add(sockets);
    blocks.push({ box, edges, mix });
  }

  const outputRoute = route(token(centres.at(-1) + halfWidth, 2, centres.length - .55), rightPort, .07);
  paths[2].add(outputRoute);
  trace(inputRoutes, lineMaterial(0x79d5ff, .42));
  trace(between, lineMaterial(0x85a9ff, .29));
  trace([outputRoute], lineMaterial(0xb69aff, .62));

  const ports = new T.InstancedMesh(pointGeometry, glass(0x9dd3ff, .83), leftPorts.length + 1);
  [...leftPorts, rightPort].forEach((point, index) => {
    const scale = index === leftPorts.length ? 1.7 : 1.32;
    matrix.makeScale(scale, scale, scale).setPosition(point);
    ports.setMatrixAt(index, matrix);
  });
  scene.add(ports);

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

  function pulse(colour) {
    const group = new T.Group();
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glowTexture, color: colour, opacity: .68, depthWrite: false,
      blending: T.AdditiveBlending,
    }));
    halo.scale.set(.45, .45, 1);
    group.add(halo, new T.Mesh(pointGeometry, glass(0xe3f2ff, .98)));
    scene.add(group);
    return group;
  }

  const particles = [0, 2, 4].map(lane => ({
    lane, mesh: pulse(lane < 3 ? 0x89d8ff : 0xa68dff),
  }));
  paths.forEach(path => path.getCurveLengths());
  const answerPulse = pulse(0xc4aaff);
  answerPulse.position.copy(rightPort);

  let renderedTime = -1;
  let width = 0;
  let height = 0;

  function ease(seconds, start, end) {
    return T.MathUtils.smoothstep(seconds, start, end);
  }

  function update(seconds) {
    for (const [index, block] of blocks.entries()) {
      const arrival = 1.02 + index * .25;
      const energy = ease(seconds, arrival, arrival + .14) * (1 - ease(seconds, arrival + .18, arrival + .49));
      block.box.material.opacity = .44 + energy * .15;
      block.edges.material.opacity = .59 + energy * .37;
      block.mix.material.opacity = .24 + energy * .35;
    }

    for (const { lane, mesh } of particles) {
      const progress = (seconds - .83 - lane * .038) / (lane === 2 ? 2.09 : 1.72);
      mesh.visible = progress >= 0 && progress < 1;
      if (mesh.visible) {
        mesh.position.copy(paths[lane].getPoint(progress));
        mesh.scale.setScalar(.62 + Math.sin(progress * Math.PI) * .48);
      }
    }

    const response = (seconds - 2.98) / .87;
    answerPulse.visible = response >= 0 && response < 1;
    if (answerPulse.visible) answerPulse.scale.setScalar(.78 + Math.sin(response * Math.PI) * .76);
  }

  function fit() {
    const stageWidth = canvas.parentElement.clientWidth;
    const stageHeight = canvas.parentElement.clientHeight;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height || !stageWidth || !stageHeight) return false;
    const aspect = stageWidth / stageHeight;
    const viewHeight = Math.max(8.9, 20.4 / aspect);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(viewHeight / (2 * cameraDistance)));
    camera.setViewOffset(stageWidth, stageHeight, canvas.offsetLeft, canvas.offsetTop, width, height);
    renderer.setSize(width, height, false);
    return true;
  }

  function render(time) {
    const seconds = Math.min(5, time);
    const resized = width !== canvas.clientWidth || height !== canvas.clientHeight;
    if (resized && !fit()) return;
    if (!width || !height || (!resized && renderedTime === seconds)) return;
    renderedTime = seconds;
    const travel = .031 * Math.sin(ease(seconds, .85, 4.55) * Math.PI);
    const angle = .405 + travel;
    const distance = cameraDistance * (1 - travel);
    camera.position.set(
      aim.x + Math.sin(angle) * distance,
      aim.y + 2.89,
      aim.z + Math.cos(angle) * distance,
    );
    camera.lookAt(aim);
    update(seconds);
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => { if (renderedTime >= 0) render(renderedTime); }).observe(canvas);
  return { render };
}
