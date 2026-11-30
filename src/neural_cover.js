/* Original neural-network cover. Land is sampled from the Blue Marble texture in earth.html. */
function createNeuralCover(canvas) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = T.SRGBColorSpace;

  const view = new T.Scene();
  const camera = new T.OrthographicCamera(-6.5, 6.5, 3.3, -3.3, .1, 40);
  camera.position.set(0, .45, 12);
  camera.lookAt(0, .15, 0);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cyan = new T.Color(0x71deff);
  const violet = new T.Color(0xbd91ff);
  const tau = Math.PI * 2;
  const radius = 2.10;

  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { aspect: { value: 2 } },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy * .5 + .5;
        gl_Position = vec4(position.xy, .99, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 screen;
      uniform float aspect;
      void main() {
        vec2 UV = screen * vec2(aspect, 1.);
        vec2 globe = UV - vec2(aspect * .65, .50);
        vec2 net = UV - vec2(aspect * .22, .50);
        float blue = exp(-7.6 * dot(net, net));
        float purple = exp(-8.4 * dot(globe, globe));
        vec3 col = vec3(.015, .018, .045)
          + vec3(.014, .051, .104) * blue
          + vec3(.074, .034, .149) * purple;
        gl_FragColor = vec4(col, 1.);
      }
    `,
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  view.add(backdrop);

  function points(positions, colours, widths, opacity, spread = .52) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('tint', new T.Float32BufferAttribute(colours, 3));
    geometry.setAttribute('diameter', new T.Float32BufferAttribute(widths, 1));
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        opacity: { value: opacity }, dpi: { value: pixelRatio }, spread: { value: spread },
      },
      vertexShader: `
        attribute vec3 tint;
        attribute float diameter;
        varying vec3 colour;
        uniform float dpi;
        void main() {
          colour = tint;
          gl_PointSize = diameter * dpi;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        varying vec3 colour;
        uniform float opacity;
        uniform float spread;
        void main() {
          float d = length(gl_PointCoord - vec2(.5));
          float brightness = 1. - smoothstep(.12, spread, d);
          gl_FragColor = vec4(colour, opacity * brightness);
          #include <colorspace_fragment>
        }
      `,
    });
    return new T.Points(geometry, material);
  }

  function wires(routes, colour, opacity) {
    const vertices = [];
    for (const route of routes) {
      for (let i = 1; i < route.length; i++) {
        const first = route[i - 1];
        const second = route[i];
        vertices.push(first.x, first.y, first.z, second.x, second.y, second.z);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    const material = new T.LineBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
    return new T.LineSegments(geometry, material);
  }

  function spherePoint(lat, lon, size) {
    const elevation = T.MathUtils.degToRad(lat);
    const longitude = T.MathUtils.degToRad(lon);
    const base = Math.cos(elevation) * size;
    return new T.Vector3(
      Math.sin(longitude) * base,
      Math.sin(elevation) * size,
      Math.cos(longitude) * base,
    );
  }

  let seed = 28941;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const stars = [];
  const starColours = [];
  const starWidths = [];
  for (let i = 0; i < 210; i++) {
    stars.push((random() - .5) * 17, (random() - .5) * 9, -4 - random() * 4);
    starColours.push(...cyan.clone().lerp(violet, random()).toArray());
    starWidths.push(.6 + random() * 1.4);
  }
  view.add(points(stars, starColours, starWidths, .38));

  const orbit = new T.Group();
  orbit.position.set(1.20, -.10, 0);
  view.add(orbit);

  const earth = new T.Group();
  orbit.add(earth);
  const planet = new T.Mesh(new T.SphereGeometry(radius, 84, 52), new T.ShaderMaterial({
    vertexShader: `
      varying vec3 normalView;
      void main() {
        normalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 normalView;
      void main() {
        vec3 n = normalize(normalView);
        float rim = pow(1. - max(n.z, 0.), 2.1);
        float grade = smoothstep(-.75, .82, n.x + .22 * n.y);
        vec3 cool = vec3(.019, .067, .111);
        vec3 warm = vec3(.095, .043, .160);
        vec3 body = mix(cool, warm, grade) * (.52 + rim * .58);
        vec3 edge = mix(vec3(.029, .32, .57), vec3(.38, .15, .56), grade);
        vec3 col = body + edge * pow(rim, 1.34);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  earth.add(planet);

  const aura = new T.Mesh(new T.SphereGeometry(radius * 1.041, 72, 46), new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    vertexShader: `
      varying vec3 normalView;
      void main() {
        normalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 normalView;
      void main() {
        vec3 n = normalize(normalView);
        float rim = pow(1. - abs(n.z), 2.7);
        float grade = smoothstep(-.6, .7, n.x);
        vec3 light = mix(vec3(.067, .44, .68), vec3(.39, .15, .64), grade);
        gl_FragColor = vec4(light, rim * .46);
        #include <colorspace_fragment>
      }
    `,
  }));
  earth.add(aura);

  const masks = atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAA/AEAAAAAAAAAAAAAAAAAAAAAAABA//////8AAAAAAAAAAAAAAAAAAAAAAADg/////38AwD8AAABAHgAAAAAAAAAAABK3//z//z8EwBsAAAAA4AAAAAAAAAAAAP/8P/j//z8BAAAAgB+A/x8AfwAAAAAAwIfsPwD8/z8AAAAA4Of5//8e/gMAAQAA4P98/wD8/x8AAAAAMPD//////w8AAP6ff/5z/g/4/x8AAPwD8Pv/////////g///////3R/4/wMAAP+/////////////////////j3/4P/gAwP//////////////3P//////zz/wB/gB4P//////////////gP//////3D7gAwAA+Pv/////////////wP////8/wAfAAQAA/Pv///////////8fwP/g//8/wH8AAABg+PP//////////+cAAHyA////gf8AAABw8Pn/////////B3gAAA8A/v//3/8BAAD48P7/////////A3gAAAAA/v////8DAAD8/f//////////HzgAAAAA+P////8HAADs////////////HxgAAAAA8P////8GAADg////////////HwAAAAAA4P///T8PAADA////////////HwAAAAAAwP////8AAACA////////////CwAAAAAA4P///38AAACAf//w+///////OQAAAAAA4P///wcAAAD4w3/E+/////8/GAAAAAAAwP///wEAAAD4Ef//9/////8fDAAAAAAAwP///wAAAAD4gNn/9/////8fDAAAAAAAgP///wAAAABwv5D///////8bBwAAAAAAgP///wAAAADwPwD4///////ZBwAAAAAAAP7/PwAAAAD4/xj8//////9jAAAAAAAAAPz/HwAAAAD8//////////8DAAAAAAAAAPz/GQAAAAD8//////////8DAAAAAAAAAPgfMAAAAAD////7//////8BAAAAAAAAANAPUAAAAAD////37/////8BAAAAAAAAAKAPMAAAAID////3//D//38BAAAAAAAAAIAP+wAAAID////v/+D//x8AAAAAAAAAAACfwwYAAID////vf8A//gUAAAAAAAAAAAD+AQYAAID////fP4Af/AEBAAAAAAAAAAD4BwAAAID/////D4AP/AMBAAAAAAAAAACADwAAAID/////A4AH8AcDAAAAAAAAAAAADgYAAID/////AAAH8AcHAAAAAAAAAAAAjP8AAAD/////DwAHkAMGAAAAAAAAAAAA+P8BAAD+////BwAOMAAOAAAAAAAAAAAAwP8HAAD8////BwAMYEAEAAAAAAAAAAAAgP8fAADY+P//AwAAeOAAAAAAAAAAAAAAwP8/AAAA4P//AQAA8HgAAAAAAAAAAAAA4P9/AAAA4P//AAAA8HwQAAAAAAAAAAAA4P//AAAA4P9/AAAA4HzDAAAAAAAAAAAA4P//BwAA4P8/AAAAwL3BDwAAAAAAAAAA8P//HwAAwP8fAAAAgIEDPwEAAAAAAAAA4P//PwAAwP8fAAAAAB+AfgAAAAAAAAAA4P//PwAAgP8fAAAAAFwEfgAAAAAAAAAAwP//HwAAgP8/AAAAAAAEgAAAAAAAAAAAgP//DwAAgP8/AAAAAADgGQAAAAAAAAAAgP//BwAAwP8/BgAAAAD4GQAAAAAAAAAAAP//BwAAwP8/BwAAAAD8OwAAAAAAAAAAAPz/BwAAwP+PBwAAAAD+PwAAAAAAAAAAAPz/BwAAwP+HAwAAAID/fwAAAAAAAAAAAPz/AwAAgP+HAwAAAOD//wAAAAAAAAAAAPz/AQAAgP+HAwAAAPD//wEAAAAAAAAAAPx/AAAAgP+DAQAAAPD//wMAAAAAAAAAAPw/AAAAAP8DAAAAAPD//wMAAAAAAAAAAPw/AAAAAP8BAAAAAOD//wMAAAAAAAAAAPwfAAAAAP4AAAAAAOD//wMAAAAAAAAAAPwPAAAAAH4AAAAAAOCP/wEAAAAAAAAAAP4PAAAAAAwAAAAAAMAA/wEAAAAAAAAAAP4DAAAAAAAAAAAAAAAA/AAgAAAAAAAAAP4DAAAAAAAAAAAAAAAAeABgAAAAAAAAAH8AAAAAAAAAAAAAAAAAAABwAAAAAAAAAD8AAAAAAAAAAAAAAAAAYAAYAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAMAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAGAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAI8BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAAAAAAAeABw/3//DwAAAAAAAAAAAPAAAAAAAADA/3/8/////wcAAAAAAAAAAP8AAAD4//////////////8BAAAAAAA+AP8AAID///////////////8HAAAA/v////8AAPj///////////////8BAID///////8HAP7///////////////8AA/z/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////');
  const maskColumns = 192;
  const maskRows = 96;
  const land = [];
  const landColours = [];
  const landWidths = [];
  const samples = 16200;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pointColour = new T.Color();
  for (let i = 0; i < samples; i++) {
    const lat = T.MathUtils.radToDeg(Math.asin(1 - 2 * (i + .5) / samples));
    const lon = T.MathUtils.radToDeg((i * golden) % tau) - 180;
    const col = Math.floor((lon + 180) / 360 * maskColumns);
    const row = Math.floor((90 - lat) / 180 * maskRows);
    const index = row * maskColumns + col;
    if (!(masks.charCodeAt(index >> 3) & (1 << (index & 7)))) continue;
    const signal = random();
    pointColour.copy(cyan).lerp(violet, .35 + .36 * Math.sin(T.MathUtils.degToRad(lon + 42)));
    pointColour.multiplyScalar(.64 + signal * .36);
    land.push(...spherePoint(lat, lon, radius * 1.004).toArray());
    landColours.push(...pointColour.toArray());
    landWidths.push(1.42 + signal * 1.37);
  }
  const landDots = points(land, landColours, landWidths, .86);
  earth.add(landDots);

  const graticule = [];
  for (let lat = -72; lat <= 72; lat += 18) {
    graticule.push(Array.from({ length: 97 }, (_, i) => spherePoint(lat, i * 3.75 - 180, radius * 1.006)));
  }
  for (let lon = -180; lon < 180; lon += 20) {
    graticule.push(Array.from({ length: 61 }, (_, i) => spherePoint(i * 3 - 90, lon, radius * 1.006)));
  }
  earth.add(wires(graticule, 0x6aafff, .17));

  const centres = [[51.5, 0], [48.9, 2.35], [25.2, 55.3], [1.35, 103.8], [35.7, 139.7],
    [-1.3, 36.8], [-33.9, 151.2], [40.7, -74], [-23.5, -46.6], [19.4, -99.1]];
  const earthLinks = [[0, 2], [1, 5], [2, 3], [3, 4], [5, 3], [3, 6], [1, 7], [7, 8], [7, 9]];
  const routes = earthLinks.map(([from, to], index) => {
    const p = spherePoint(...centres[from], 1);
    const q = spherePoint(...centres[to], 1);
    return Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      return p.clone().lerp(q, t).normalize().multiplyScalar(radius * (1.011 + (.10 + .008 * index) * Math.sin(Math.PI * t)));
    });
  });
  earth.add(wires(routes.slice(0, 5), 0x6cdbff, .53), wires(routes.slice(5), 0xbb96ff, .44));

  const networkPositions = [];
  const networkColours = [];
  const nodeSizes = [];
  const stages = [4, 6, 7, 4].map((count, layer) => Array.from({ length: count }, (_, row) => {
    const position = new T.Vector3(
      [-4.86, -3.88, -2.90, -1.79][layer],
      (row - (count - 1) / 2) * .57 + .09 * Math.sin(row * 2.2 + layer),
      .23 * Math.cos(row * 1.85 + layer * .73),
    );
    networkPositions.push(...position.toArray());
    networkColours.push(...cyan.clone().lerp(violet, layer / 3).toArray());
    nodeSizes.push(7 + random() * 4);
    return position;
  }));

  function graphRoute(a, b, depth) {
    const midpoint = a.clone().lerp(b, .5);
    midpoint.z += depth;
    return new T.QuadraticBezierCurve3(a, midpoint, b).getPoints(24);
  }

  const betweenStages = [];
  for (let i = 0; i < stages.length - 1; i++) {
    const links = [];
    for (let from = 0; from < stages[i].length; from++) {
      for (let to = 0; to < stages[i + 1].length; to++) {
        const source = stages[i][from];
        const target = stages[i + 1][to];
        const range = (i % 2 ? .93 : 1.01) + .13 * Math.sin(from + to);
        if (Math.abs(source.y - target.y) <= range) {
          links.push(graphRoute(source, target, .12 * Math.cos(from * 2 + to)));
        }
      }
    }
    betweenStages.push(links);
    view.add(wires(links, cyan.clone().lerp(violet, (i + .5) / 3), .32));
  }

  const cityPoints = centres.map(([lat, lon]) => spherePoint(lat, lon, radius * 1.013));
  const cityColours = centres.flatMap((_, i) => cyan.clone().lerp(violet, i / centres.length).toArray());
  earth.add(points(cityPoints.flatMap(point => point.toArray()), cityColours, centres.map(() => 6), .93));
  earth.add(points(cityPoints.flatMap(point => point.toArray()), cityColours, centres.map(() => 20), .32));
  view.add(points(networkPositions, networkColours, nodeSizes, .98));
  view.add(points(networkPositions, networkColours, nodeSizes.map(size => size * 3.9), .30));

  const bridgeRoutes = stages[3].map((node, index) => graphRoute(
    node,
    new T.Vector3(-.61 + .16 * index, .86 - .50 * index, radius * .55 + .09 * index),
    .36 + .11 * index,
  ));
  view.add(wires(bridgeRoutes, 0x8ba9ff, .49));
  betweenStages.push(bridgeRoutes);

  function orbitArc(rx, ry, angle, start, end) {
    return Array.from({ length: 113 }, (_, index) => {
      const a = T.MathUtils.lerp(start, end, index / 112);
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      return new T.Vector3(x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), .21 + Math.sin(a) * 1.66);
    });
  }
  const rings = [
    orbitArc(2.73, 1.04, -.36, .08, tau - .28),
    orbitArc(2.51, 1.38, .78, -.24, tau - .57),
  ];
  orbit.add(wires([rings[0]], 0x94d9ff, .47), wires([rings[1]], 0xae88ff, .38));

  function travellingDots(count, colour, parent, width) {
    const particles = points(
      Array(count * 3).fill(0),
      Array.from({ length: count }, (_, i) => colour.clone().lerp(violet, .46 * i / count).toArray()).flat(),
      Array(count).fill(width),
      .89,
    );
    particles.frustumCulled = false;
    parent.add(particles);
    return particles.geometry.getAttribute('position');
  }

  const signals = travellingDots(13, cyan, view, 5.8);
  const links = travellingDots(routes.length, cyan, earth, 4.9);
  const orbital = travellingDots(rings.length, violet, orbit, 6.4);
  function place(attribute, index, route, progress) {
    const at = progress * (route.length - 1);
    const first = Math.floor(at);
    const next = Math.min(first + 1, route.length - 1);
    const p = route[first];
    const q = route[next];
    attribute.setXYZ(index,
      T.MathUtils.lerp(p.x, q.x, at - first),
      T.MathUtils.lerp(p.y, q.y, at - first),
      T.MathUtils.lerp(p.z, q.z, at - first));
  }

  let active = false;
  let paused = false;
  let frame = 0;
  let elapsed = 0;
  let lastTime = null;
  let width = 0;
  let height = 0;

  function fit() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return width > 0 && height > 0;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return false;
    const aspect = width / height;
    const fullHeight = Math.max(6.57, 12.65 / aspect);
    camera.top = fullHeight / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    backdrop.material.uniforms.aspect.value = aspect;
    return true;
  }

  function render(now) {
    frame = 0;
    if (!active) return;
    const moving = !paused && !motion.matches;
    if (moving && lastTime !== null) elapsed += Math.min(.10, (now - lastTime) / 1000);
    lastTime = moving ? now : null;
    if (fit()) {
      earth.rotation.y = -.48 - elapsed * .11;
      earth.rotation.z = -.13;
      orbit.rotation.x = .04 + .04 * Math.sin(elapsed * .5);
      for (let i = 0; i < signals.count; i++) {
        const travel = (elapsed * .47 + i * .359) % betweenStages.length;
        const stage = Math.floor(travel);
        const alternatives = betweenStages[stage];
        const route = alternatives[(i * 7 + stage * 2) % alternatives.length];
        place(signals, i, route, travel - stage);
      }
      routes.forEach((route, i) => place(links, i, route, (elapsed * .27 + i * .21) % 1));
      rings.forEach((route, i) => place(orbital, i, route, (elapsed * .12 + .41 * i + .16) % 1));
      signals.needsUpdate = links.needsUpdate = orbital.needsUpdate = true;
      renderer.render(view, camera);
    }
    if (moving) enqueue();
  }

  function enqueue() {
    if (active && !frame) frame = requestAnimationFrame(render);
  }

  new ResizeObserver(enqueue).observe(canvas);
  motion.addEventListener('change', () => {
    lastTime = null;
    enqueue();
  });
  return {
    setActive(value) {
      if (active === value) return;
      active = value;
      elapsed = 0;
      lastTime = null;
      if (!active && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      enqueue();
    },
    setPaused(value) {
      if (paused === value) return;
      paused = value;
      lastTime = null;
      enqueue();
    },
  };
}
