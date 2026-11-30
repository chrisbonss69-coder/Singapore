(async () => {
  'use strict';

  if (typeof connectOriginalVideos === 'function') await connectOriginalVideos();

  const cues = [
    { scene: 1, view: 'cover', title: 'AI and our future' },
    { scene: 2, view: 'exhibit' },
    { scene: 3, view: 'transformer', title: 'Can I trust the explanation?' },
    { scene: 4, view: 'flight', media: 'aerial', title: 'Toulouse → Singapore' },
    { scene: 5, view: 'video', media: 'nus', title: 'National University of Singapore', detail: 'Kent Ridge campus' },
    { scene: 6, view: 'wing', title: 'My research destination', detail: 'Scientific document processing' },
    { scene: 7, view: 'video', media: 'city', title: 'Chinatown', detail: 'Temples beside modern towers' },
    { scene: 8, view: 'video', media: 'garden', title: 'Garden Rhapsody', detail: 'Gardens by the Bay' },
  ];

  const exhibits = [
    { until: 5.4, mode: 'health', title: 'Healthcare', detail: 'Spot signs of disease' },
    { until: 12.4, mode: 'book', title: 'Education', detail: 'Help students practise' },
    { until: Infinity, mode: 'park', title: 'Environment', detail: 'Forecast wind power' },
  ];

  const cityPlaces = [
    { until: CITY_TIMING.cuts[0], title: 'Chinatown', detail: 'Temples beside modern towers' },
    { until: CITY_TIMING.cuts[1], title: 'Marina Bay', detail: 'The waterfront at night' },
    { until: CITY_TIMING.cuts[2], title: 'Spectra', detail: 'Light and water show' },
    { until: Infinity, title: 'Gardens by the Bay', detail: 'The illuminated Supertrees' },
  ];

  const byId = id => document.getElementById(id);
  const visual = byId('visual');
  const earth = byId('earth');
  const arrivalWash = byId('arrival-wash');
  let video = byId('video');
  const videoPoster = byId('video-poster');
  const transformerLayer = byId('transformer');
  const exhibit = byId('exhibit');
  const digitalCanvas = byId('digital');
  const bookCanvas = byId('book');
  const bookFallback = byId('book-fallback');
  const environmentCanvas = byId('environment');
  const robotCanvas = byId('wing-robot');
  const guide = byId('guide');
  const views = [...visual.querySelectorAll('.layer')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const localURLs = new Map();
  const errors = [];
  const videoPreloader = createVideoPreloader(localURL);
  const digital = createDigitalScene(digitalCanvas);
  let cover;
  let book;
  let environment;
  let wingRobot;
  let transformer;
  let exhibitMode = '';
  let index = 0;
  let paused = false;
  let ready = false;
  let earthReady = false;
  let flightStart = null;
  let flightDuration = 0;
  let flightTransition = null;
  let flightLanded = false;
  let elapsed = 0;
  let lastFrame = null;
  let currentMedia = '';
  let loadGeneration = 0;
  let displayedTime = 0;
  let cityLabel = '';
  let transformerTime = -1;

  const posters = new Map();
  for (const key of ['aerial', 'nus', 'city', 'garden']) {
    if (ASSETS['poster-' + key]) {
      const image = new Image();
      image.src = ASSETS['poster-' + key];
      posters.set(key, image);
    }
  }

  for (const img of visual.querySelectorAll('[data-art]')) img.src = ASSETS[img.dataset.art];

  const wingPhotographs = byId('wing-photos');
  const wingCredits = byId('wing-photo-credits');
  for (const photo of WING_PHOTOS) {
    const figure = document.createElement('figure');
    const img = document.createElement('img');
    const caption = document.createElement('figcaption');
    img.src = ASSETS[photo.key];
    img.alt = photo.description;
    caption.textContent = photo.caption;
    figure.append(img, caption);
    wingPhotographs.append(figure);

    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = photo.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = photo.description + ' · WING at NUS Computing';
    item.append(link);
    wingCredits.append(item);
  }
  wingCredits.hidden = !WING_PHOTOS.length;

  function drawHealthTrace() {
    const ctx = byId('ecg').getContext('2d');
    if (!ctx) return;
    const pulse = [
      [0, 0], [32, 0], [45, -11], [57, 0], [73, 0], [82, 14], [94, -78],
      [106, 47], [120, 0], [145, 0], [159, -17], [174, -22], [191, -6], [204, 0],
    ];
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7dffcf';
    ctx.shadowBlur = 13;
    ctx.shadowColor = '#3ffab4';
    ctx.beginPath();
    ctx.moveTo(18, 130);
    for (const origin of [43, 300]) {
      for (const [x, y] of pulse) ctx.lineTo(origin + x, 130 + y);
    }
    ctx.lineTo(620, 130);
    ctx.stroke();
  }
  drawHealthTrace();

  function localURL(key) {
    const asset = ASSETS[key];
    if (!asset.startsWith('data:')) return asset;
    if (!localURLs.has(key)) {
      const [header, data] = asset.split(',', 2);
      const binary = atob(data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      localURLs.set(key, URL.createObjectURL(new Blob([bytes], { type: header.slice(5, header.indexOf(';')) })));
    }
    return localURLs.get(key);
  }

  function sendGlobe(type, data) {
    earth.contentWindow?.postMessage({ type, ...data }, '*');
  }

  function report(message) {
    errors.push(message);
    const notice = byId('notice');
    notice.textContent = message;
    notice.hidden = false;
    console.error(message);
  }

  function caption(title, detail = '') {
    byId('title').textContent = title;
    byId('detail').textContent = detail;
  }

  function createExhibitModel(create, canvas) {
    try {
      return create(canvas);
    } catch (error) {
      console.warn('A 3D exhibit could not be initialized.', error);
      return null;
    }
  }

  function updateExhibit() {
    const { mode, title, detail } = exhibits.find(entry => elapsed < entry.until);
    if (mode === exhibitMode) return;
    exhibitMode = mode;
    exhibit.dataset.mode = mode;
    byId('health-exhibit').hidden = mode !== 'health';
    if (mode === 'book' && book === undefined) {
      book = createExhibitModel(createMatrixBook, bookCanvas);
    }
    if (mode === 'park' && environment === undefined) {
      environment = createExhibitModel(createEnvironmentExhibit, environmentCanvas);
    }
    bookCanvas.hidden = mode !== 'book' || !book;
    bookFallback.hidden = mode !== 'book' || !!book;
    environmentCanvas.hidden = mode !== 'park' || !environment;
    book?.setActive(mode === 'book');
    book?.setPaused(paused);
    environment?.setActive(mode === 'park');
    environment?.setPaused(paused);
    caption(title, detail);
  }

  function playVideo() {
    if (paused || video.hidden || video.ended) return;
    const generation = loadGeneration;
    video.play().catch(error => {
      if (generation === loadGeneration && error.name !== 'AbortError' && !paused) {
        report('The local video could not start.');
      }
    });
  }

  function observeVideo(target) {
    function sample(time) {
      if (target !== video || !currentMedia) return;
      displayedTime = time;
      updateCity(time);
    }

    if (target.requestVideoFrameCallback) {
      const onFrame = (_now, metadata) => {
        if (target !== video) return;
        sample(metadata.mediaTime);
        target.requestVideoFrameCallback(onFrame);
      };
      target.requestVideoFrameCallback(onFrame);
    } else {
      target.addEventListener('timeupdate', () => sample(target.currentTime));
    }
    target.addEventListener('error', () => {
      if (target === video && currentMedia && target.error) report('The video could not be decoded.');
    });
  }

  function loadVideo(key, deferReveal = false) {
    const generation = ++loadGeneration;
    currentMedia = key;
    displayedTime = 0;
    const warmed = videoPreloader.acquire(key);
    if (warmed) {
      const previous = video;
      views[views.indexOf(previous)] = warmed;
      warmed.id = 'video';
      warmed.setAttribute('aria-label', previous.getAttribute('aria-label'));
      previous.replaceWith(warmed);
      video = warmed;
      previous.removeAttribute('src');
      previous.load();
      observeVideo(video);
    }
    const poster = posters.get(key);
    if (poster) {
      videoPoster.src = poster.src;
      videoPoster.hidden = deferReveal;
      videoPoster.classList.toggle('garden', key === 'garden');
    }
    const target = video;
    target.hidden = deferReveal;
    target.loop = true;
    target.className = 'layer';
    target.classList.toggle('garden', key === 'garden');
    const show = () => {
      if (generation !== loadGeneration || target !== video) return;
      target.classList.add('ready');
      playVideo();
    };
    const sourceChanged = target.dataset.key !== key;
    if (sourceChanged) {
      target.dataset.key = key;
      target.src = localURL(key);
      target.load();
    } else if (target.currentTime > 0) {
      target.currentTime = 0;
    }
    if (target.seeking) target.addEventListener('seeked', show, { once: true });
    else if (target.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) show();
    else target.addEventListener('loadeddata', show, { once: true });
  }

  function updateTransformer() {
    const time = reducedMotion ? 5 : Math.min(5, elapsed);
    if (time === transformerTime) return;
    transformerTime = time;
    transformerLayer.dataset.phase = time >= 4.55 ? 'research' : time >= 3 ? 'answer' : time >= .85 ? 'model' : 'input';
    transformer?.render(time);
  }

  function updateFlight() {
    if (flightTransition === Infinity) return;
    if (flightStart === null) {
      if (!earthReady && elapsed < 2 && !reducedMotion) return;
      flightStart = elapsed;
      flightDuration = reducedMotion || !earthReady ? .15 : 5.65;
    }
    if (flightTransition === null) {
      const progress = Math.min(1, (elapsed - flightStart) / flightDuration);
      sendGlobe('journey', { progress: progress * progress * (3 - 2 * progress) });
      if (progress < 1) return;
      flightTransition = elapsed;
    }
    const fade = elapsed - flightTransition;
    if (fade < .23 && !reducedMotion) {
      arrivalWash.style.opacity = String(fade / .23);
      return;
    }
    if (!flightLanded) {
      flightLanded = true;
      earth.hidden = true;
      sendGlobe('globe-active', { active: false });
      videoPoster.hidden = !posters.has('aerial');
      video.hidden = false;
      caption('Singapore', 'Marina Bay and Gardens by the Bay');
      if (video.classList.contains('ready')) playVideo();
    }
    arrivalWash.style.opacity = String(reducedMotion ? 0 : 1 - Math.max(0, Math.min(1, (fade - .30) / .55)));
    if (reducedMotion || fade >= .85) flightTransition = Infinity;
  }

  function go(position) {
    if (!Number.isInteger(position) || position < 0 || position >= cues.length) return;
    ++loadGeneration;
    index = position;
    elapsed = 0;
    lastFrame = null;
    flightStart = flightTransition = null;
    flightLanded = false;
    arrivalWash.style.opacity = '0';
    cityLabel = '';
    currentMedia = '';
    video.pause();
    video.className = 'layer';
    videoPoster.hidden = true;
    byId('notice').hidden = true;

    const cue = cues[index];
    const view = cue.view;
    const flight = view === 'flight';
    byId('film').classList.toggle('cover-cue', view === 'cover');
    for (const layer of views) layer.hidden = layer.id !== (flight ? 'earth' : view);
    if (view === 'cover' && cover === undefined) {
      cover = createExhibitModel(createNeuralCover, byId('cover-model'));
      visual.classList.toggle('cover-fallback', !cover);
    }
    cover?.setActive(view === 'cover');
    cover?.setPaused(paused);
    const theme = { transformer: 'bridge', exhibit: 'exhibit', wing: 'wing' }[view];
    digitalCanvas.hidden = !theme;
    if (theme) digital.setTheme(theme);
    digital.setActive(Boolean(theme));
    book?.setActive(false);
    environment?.setActive(false);
    if (view === 'wing' && wingRobot === undefined) {
      wingRobot = createExhibitModel(createWingRobot, robotCanvas);
    }
    wingRobot?.setActive(view === 'wing');
    wingRobot?.setPaused(paused);
    if (view === 'transformer') {
      if (transformer === undefined) transformer = createExhibitModel(createTransformerScene, byId('transformer-model'));
      transformerTime = -1;
      updateTransformer();
    }
    byId('film').classList.toggle('research-cue', view === 'transformer');
    exhibitMode = '';

    if (view === 'exhibit') updateExhibit();
    else caption(cue.title, cue.detail);
    const total = cues.at(-1).scene;
    byId('count').textContent = cue.scene + ' / ' + total;
    byId('prev').disabled = index === 0;
    byId('next').disabled = index === cues.length - 1;
    byId('progress').style.width = cue.scene / total * 100 + '%';
    document.title = 'Singapore · ' + cue.scene + ' / ' + total;

    sendGlobe('journey', { progress: 0 });
    sendGlobe('pause', { paused: paused || reducedMotion });
    sendGlobe('globe-active', { active: flight });

    if (cue.media) loadVideo(cue.media, flight);
    if (view === 'exhibit' || view === 'transformer') videoPreloader.prepare('aerial');
    if (flight) videoPreloader.prepare('nus');
    if (view === 'wing') videoPreloader.prepare('city');
    if (cue.media === 'city') videoPreloader.prepare('garden');
  }

  function pause(value = !paused) {
    paused = value;
    lastFrame = null;
    document.body.classList.toggle('is-paused', paused);
    const button = byId('pause');
    button.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    button.title = paused ? 'Resume (Space)' : 'Pause (Space)';
    button.setAttribute('aria-pressed', String(paused));
    book?.setPaused(paused);
    environment?.setPaused(paused);
    wingRobot?.setPaused(paused);
    cover?.setPaused(paused);
    digital.setPaused(paused);
    sendGlobe('pause', { paused: paused || reducedMotion });
    if (paused) video.pause();
    else if (currentMedia) playVideo();
  }

  function frame(now) {
    const view = cues[index].view;
    if (!paused && lastFrame !== null) {
      const seconds = (now - lastFrame) / 1000;
      // Allow for shader compilation at entry without consuming the opening beat.
      elapsed += view === 'transformer' && elapsed < .65 ? Math.min(.14, seconds) : seconds;
    }
    lastFrame = now;
    if (!paused) {
      if (view === 'transformer') updateTransformer();
      if (view === 'exhibit') updateExhibit();
      if (view === 'flight') updateFlight();
    }
    requestAnimationFrame(frame);
  }

  function updateCity(time) {
    if (currentMedia !== 'city') return;
    const returning = CITY_TIMING.returnFade && time >= video.duration - CITY_TIMING.returnFade / 2;
    const place = returning ? cityPlaces[0] : cityPlaces.find(entry => time < entry.until);
    if (place && place.title !== cityLabel) {
      cityLabel = place.title;
      caption(place.title, place.detail);
      video.classList.toggle('garden', place.title === 'Gardens by the Bay');
    }
  }

  observeVideo(video);

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      report('Fullscreen is unavailable in this browser window.');
    }
  }

  byId('prev').onclick = () => go(index - 1);
  byId('next').onclick = () => go(index + 1);
  byId('pause').onclick = () => pause();
  byId('full').onclick = fullscreen;
  byId('info').onclick = () => guide.showModal();
  byId('close').onclick = () => guide.close();
  visual.onclick = () => go(index + 1);
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (guide.open) {
      if (key === 'h') guide.close();
      return;
    }
    if (['arrowright', 'pagedown'].includes(key) || (key === 'enter' && event.target.tagName !== 'BUTTON')) go(index + 1);
    else if (['arrowleft', 'pageup'].includes(key)) go(index - 1);
    else if (event.code === 'Space') pause();
    else if (key === 'f') fullscreen();
    else if (key === 'r') go(0);
    else if (key === 'h') guide.showModal();
    else return;
    event.preventDefault();
  });

  window.addEventListener('message', event => {
    if (event.source === earth.contentWindow && event.data?.type === 'earth-ready') earthReady = true;
  });
  earth.addEventListener('load', () => {
    sendGlobe('pause', { paused: paused || reducedMotion });
    sendGlobe('globe-active', { active: cues[index].view === 'flight' && !flightLanded });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(true);
  });
  window.addEventListener('error', event => report(event.message));
  window.addEventListener('unhandledrejection', event => report(String(event.reason)));

  window.presentation = {
    go,
    next: () => go(index + 1),
    previous: () => go(index - 1),
    pause,
    cues,
    seek(time) { video.currentTime = time; },
    get state() {
      const cue = cues[index];
      return {
        index, scene: cue.scene, paused, elapsed, ready, kind: cue.view, mode: exhibitMode,
        title: byId('title').textContent, video: currentMedia, time: video.currentTime, displayedTime,
        duration: video.duration, videoReady: video.readyState, loop: video.loop, flightLanded,
        matrixBook3D: !!book, environment3D: !!environment, wingRobot3D: !!wingRobot,
        cover3D: !!cover, transformer3D: !!transformer, earthReady, errors: [...errors],
      };
    },
  };

  if (EARTH_DOCUMENT) earth.srcdoc = EARTH_DOCUMENT;
  else earth.src = 'src/earth.html';
  go(0);
  ready = true;
  byId('boot').hidden = true;
  requestAnimationFrame(frame);
})().catch(error => {
  console.error(error);
  document.getElementById('boot-message').textContent =
    'Le diaporama ne démarre pas dans cet aperçu. Ouvre le lanceur Full HD dans Firefox ou Chrome.';
});
