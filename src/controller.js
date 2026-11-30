(async () => {
  'use strict';

  if (typeof connectOriginalVideos === 'function') await connectOriginalVideos();

  const cues = [
    { scene: 1, view: 'earth', title: 'AI and our future' },
    { scene: 2, view: 'exhibit' },
    { scene: 3, view: 'transformer', title: 'Can I trust the explanation?' },
    { scene: 4, view: 'video', media: 'nus', title: 'National University of Singapore', detail: 'Kent Ridge campus' },
    { scene: 5, view: 'wing', title: 'My research destination', detail: 'Scientific document processing' },
    { scene: 6, view: 'video', media: 'city', title: 'Chinatown', detail: 'Temples beside modern towers' },
    { scene: 7, view: 'video', media: 'garden', title: 'Garden Rhapsody', detail: 'Gardens by the Bay' },
  ];

  const exhibits = [
    { until: 5.4, mode: 'health', title: 'Healthcare', detail: 'Spot signs of disease' },
    { until: 12.4, mode: 'book', title: 'Education', detail: 'Help students practise' },
    { until: Infinity, mode: 'park', title: 'Environment', detail: 'Forecast wind power' },
  ];

  const cityPlaces = [
    { until: 4.875, title: 'Chinatown', detail: 'Temples beside modern towers' },
    { until: 8.925, title: 'Marina Bay', detail: 'The waterfront at night' },
    { until: 15.075, title: 'Spectra', detail: 'Light and water show' },
    { until: Infinity, title: 'Gardens by the Bay', detail: 'The illuminated Supertrees' },
  ];

  const byId = id => document.getElementById(id);
  const visual = byId('visual');
  const earth = byId('earth');
  let video = byId('video');
  const videoPoster = byId('video-poster');
  const transformerLayer = byId('transformer');
  const attentionLayer = byId('attention-demo');
  const attentionDemo = createAttentionDemo(attentionLayer);
  const generatedAnswer = byId('generated-answer');
  const answerTokens = 'As chlorophyll breaks down, yellow pigments become visible.'.split(' ');
  const nextTokenChoices = ['As', 'When', 'Autumn', 'The'];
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
  let book;
  let environment;
  let wingRobot;
  let transformer;
  let exhibitMode = '';
  let index = 0;
  let paused = false;
  let ready = false;
  let elapsed = 0;
  let lastFrame = null;
  let currentMedia = '';
  let loadGeneration = 0;
  let displayedTime = 0;
  let cityLabel = '';
  let generatedWords = -1;
  let transformerTime = -1;

  const posters = new Map();
  for (const key of ['nus', 'city', 'garden']) {
    if (ASSETS['poster-' + key]) {
      const image = new Image();
      image.src = ASSETS['poster-' + key];
      posters.set(key, image);
    }
  }

  // A small illustrative projection and softmax, with no model measurements.
  const hiddenVector = [.8, .2, .6];
  const outputWeights = [[1.4,.5,1], [.9,-.1,.85], [.6,.2,.45], [.3,-.3,.22]];
  const logits = outputWeights.map(weights => weights.reduce((sum, weight, i) => sum + hiddenVector[i] * weight, 0));
  const maxLogit = Math.max(...logits);
  const exponentials = logits.map(logit => Math.exp(logit - maxLogit));
  const exponentialSum = exponentials.reduce((sum, value) => sum + value, 0);
  for (const [i, word] of nextTokenChoices.entries()) {
    const probability = exponentials[i] / exponentialSum;
    const bar = document.createElement('div');
    bar.className = 'probability';
    if (logits[i] === maxLogit) bar.classList.add('selected');
    bar.style.setProperty('--chance', String(probability));
    const column = document.createElement('span');
    column.className = 'probability-column';
    column.textContent = Math.round(100 * probability) + '%';
    const label = document.createElement('span');
    label.textContent = word;
    bar.append(column, label);
    byId('probability-bars').append(bar);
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

  function loadVideo(key) {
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
      videoPoster.hidden = false;
      videoPoster.classList.toggle('garden', key === 'garden');
    }
    const target = video;
    target.hidden = false;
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
    const time = reducedMotion ? 15 : Math.min(15, elapsed);
    if (time === transformerTime) return;
    transformerTime = time;
    const phase = time >= 12.1 ? 'research' : time >= 8.2 ? 'generation' : time >= 2.4 ? 'attention' : 'input';
    transformerLayer.dataset.phase = phase;
    transformerLayer.dataset.input = time >= 1.45 ? 'vectors' : time >= .65 ? 'tokens' : 'question';
    transformerLayer.dataset.block = time >= 7.98 ? '' : time >= 7.24 ? 'feed-forward' : time >= 6.70 ? 'residual' : time >= 3.25 ? 'heads' : '';
    transformerLayer.dataset.directions = time >= 14.25 ? '3' : time >= 13.65 ? '2' : time >= 13.05 ? '1' : '0';
    attentionLayer.hidden = phase !== 'attention' || time >= 7.24;
    if (!attentionLayer.hidden) attentionDemo.update(time);

    const words = Math.max(0, Math.min(answerTokens.length, Math.floor((time - 9.45) / .25)));
    if (words !== generatedWords) {
      generatedWords = words;
      generatedAnswer.textContent = answerTokens.slice(0, words).join(' ');
    }
    transformerLayer.classList.toggle('has-answer', words > 0);
    transformer?.render(time);
  }

  function go(position) {
    if (!Number.isInteger(position) || position < 0 || position >= cues.length) return;
    ++loadGeneration;
    index = position;
    elapsed = 0;
    lastFrame = null;
    cityLabel = '';
    currentMedia = '';
    video.pause();
    video.className = 'layer';
    videoPoster.hidden = true;
    byId('notice').hidden = true;

    const cue = cues[index];
    const view = cue.view;
    const globe = view === 'earth';
    for (const layer of views) layer.hidden = layer.id !== view;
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
    sendGlobe('satellite', { visible: cue.view === 'earth' });
    sendGlobe('pause', { paused: paused || reducedMotion });
    sendGlobe('globe-active', { active: globe });

    if (cue.media) loadVideo(cue.media);
    if (position === 1) videoPreloader.prepare('city');
    if (position === 2) {
      videoPreloader.prepare('nus');
      videoPreloader.prepare('garden');
    }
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
    }
    requestAnimationFrame(frame);
  }

  function updateCity(time) {
    if (currentMedia !== 'city') return;
    const overlap = CITY_LOOP_OVERLAP;
    const returning = overlap && time >= video.duration - overlap / 2;
    const place = returning ? cityPlaces[0] : cityPlaces.find(entry => time + overlap < entry.until);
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

  earth.addEventListener('load', () => {
    ready = true;
    byId('boot').hidden = true;
    const current = cues[index];
    sendGlobe('satellite', { visible: current.view === 'earth' });
    sendGlobe('pause', { paused: paused || reducedMotion });
    sendGlobe('globe-active', { active: current.view === 'earth' });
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
        duration: video.duration, videoReady: video.readyState, loop: video.loop,
        matrixBook3D: !!book, environment3D: !!environment, wingRobot3D: !!wingRobot,
        transformer3D: !!transformer, errors: [...errors],
      };
    },
  };

  if (EARTH_DOCUMENT) earth.srcdoc = EARTH_DOCUMENT;
  else earth.src = 'src/earth.html';
  go(0);
  requestAnimationFrame(frame);
})().catch(error => {
  console.error(error);
  document.getElementById('boot-message').textContent =
    'Le diaporama ne démarre pas dans cet aperçu. Ouvre le lanceur Full HD dans Firefox ou Chrome.';
});
