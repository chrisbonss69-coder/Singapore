function createVideoPreloader(assetForKey) {
  const preparations = new Map();

  function prepare(key) {
    if (preparations.has(key)) return;
    const entry = {};
    preparations.set(key, entry);

    const warm = () => {
      if (preparations.get(key) !== entry) return;

      let source;
      try {
        source = assetForKey(key);
      } catch {
        preparations.delete(key);
        return;
      }
      if (!source) {
        preparations.delete(key);
        return;
      }

      const video = document.createElement('video');
      video.defaultMuted = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.dataset.key = key;
      entry.video = video;
      // Let the browser buffer and decode the source with its native media requests.
      video.src = source;
    };

    if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 900 });
    else window.setTimeout(warm, 0);
  }

  function acquire(key) {
    const prepared = preparations.get(key)?.video;
    preparations.delete(key);
    // Transfer an in-flight load as-is so navigation doesn't restart its request.
    return prepared && !prepared.error ? prepared : null;
  }

  return { prepare, acquire };
}
