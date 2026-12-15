/* The page also works with plain links, native video controls, and no script. */
(() => {
  'use strict';

  const bar = document.querySelector('.bar');
  const menu = bar.querySelector('.menu');
  const nav = bar.querySelector('nav');
  function changeMenu(open) {
    bar.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.hidden = false;
  bar.classList.add('enhanced');
  menu.addEventListener('click', () => changeMenu(!bar.classList.contains('open')));
  nav.addEventListener('click', () => changeMenu(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && bar.classList.contains('open')) {
      changeMenu(false);
      menu.focus();
    }
  });

  const movie = document.querySelector('[data-clip]');
  const video = movie.querySelector('video');
  const controls = movie.querySelector('.controls');
  const toggle = controls.querySelector('.toggle');
  const full = controls.querySelector('.full');
  const time = controls.querySelector('.time');
  const scrub = controls.querySelector('.scrub');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const saveData = Boolean(connection && connection.saveData);
  let auto = !reduced.matches && !saveData;
  let desired = auto;
  let visible = false;
  let dragging = false;
  let resume = false;

  // Restrict downloads on phones. Video source media queries select the corresponding codec pair.
  video.poster = matchMedia('(max-width: 760px)').matches ? 'media/campus-small.webp' : 'media/campus.webp';
  const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

  function updateTime() {
    const duration = Number.isFinite(video.duration) ? video.duration : 12;
    const position = dragging ? scrub.valueAsNumber : video.currentTime;
    scrub.max = duration;
    if (!dragging) scrub.value = position;
    time.textContent = clock(position) + ' / ' + clock(duration);
    scrub.setAttribute('aria-valuetext', time.textContent);
    scrub.style.setProperty('--progress', (100 * position / duration) + '%');
  }
  function updateState() {
    const running = !video.paused && !video.ended;
    movie.classList.toggle('playing', running);
    toggle.setAttribute('aria-label', running ? 'Pause flyover' : 'Play flyover');
  }
  function play() {
    const request = video.play();
    if (request) request.catch(error => {
      if (error.name !== 'AbortError') desired = false;
      updateState();
    });
  }
  function choosePlayback() {
    auto = false;
    desired = video.paused;
    if (desired) play();
    else video.pause();
  }
  function visibility() {
    if (!visible || document.hidden) video.pause();
    else if (desired && !dragging) play();
  }
  function onPreference() {
    if (reduced.matches && auto) {
      auto = false;
      desired = false;
      video.pause();
    }
  }
  function videoFailed() {
    video.pause();
    desired = false;
    controls.hidden = true;
    movie.querySelector('.movie-fallback').hidden = false;
  }
  video.addEventListener('error', videoFailed);
  video.querySelector('source:last-of-type').addEventListener('error', videoFailed);
  video.addEventListener('click', choosePlayback);
  toggle.addEventListener('click', choosePlayback);
  for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, updateState);
  for (const event of ['timeupdate', 'loadedmetadata', 'seeked']) video.addEventListener(event, updateTime);
  scrub.addEventListener('pointerdown', () => {
    dragging = true;
    resume = !video.paused;
    video.pause();
  });
  function finishSeek() {
    if (!dragging) return;
    dragging = false;
    if (resume && visible && !document.hidden) play();
  }
  window.addEventListener('pointerup', finishSeek);
  window.addEventListener('pointercancel', finishSeek);
  scrub.addEventListener('input', () => {
    const target = scrub.valueAsNumber;
    if (!video.readyState) {
      video.addEventListener('loadedmetadata', () => { video.currentTime = target; }, {once: true});
      video.preload = 'metadata';
    } else video.currentTime = target;
    updateTime();
  });
  function updateFullscreen() {
    full.setAttribute('aria-label', document.fullscreenElement === movie || movie.classList.contains('expanded')
      ? 'Exit full screen' : 'Enter full screen');
  }
  full.addEventListener('click', async () => {
    if (document.fullscreenElement === movie) return document.exitFullscreen();
    if (movie.requestFullscreen && document.fullscreenEnabled) {
      try { await movie.requestFullscreen(); return; } catch { /* use the inline view */ }
    }
    if (video.webkitEnterFullscreen && video.readyState) {
      video.webkitEnterFullscreen();
      return;
    }
    movie.classList.toggle('expanded');
    updateFullscreen();
  });
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('keydown', event => {
    if (!movie.classList.contains('expanded')) return;
    if (event.key === 'Escape') {
      movie.classList.remove('expanded');
      updateFullscreen();
      full.focus();
    }
    if (event.key === 'Tab') {
      if (event.shiftKey && document.activeElement === toggle) { event.preventDefault(); full.focus(); }
      if (!event.shiftKey && document.activeElement === full) { event.preventDefault(); toggle.focus(); }
    }
  });
  if (reduced.addEventListener) reduced.addEventListener('change', onPreference);
  document.addEventListener('visibilitychange', visibility);
  video.controls = false;
  controls.hidden = false;
  updateState();
  updateTime();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      visibility();
    }, { threshold: [0, 0.25] }).observe(movie);
  } else visible = true;

  // Each of the 800 video frames corresponds to one 0.25 ms spectrogram column.
  const rotor = document.querySelector('.craft video');
  const strip = document.querySelector('.trace img');
  const trace = document.querySelector('.trace canvas');
  const stamp = document.querySelector('.stamp');
  const ctx = trace.getContext('2d');
  let dark = false;
  let darkStrip;
  function traceSource() {
    if (!dark) return strip;
    if (darkStrip) return darkStrip;
    // Reuse one tinted copy of the full strip. Inverse luminance maps the
    // pale end to the page surface and strong echoes to bright cyan.
    darkStrip = document.createElement('canvas');
    darkStrip.width = strip.naturalWidth;
    darkStrip.height = strip.naturalHeight;
    const paint = darkStrip.getContext('2d');
    if ('filter' in paint) paint.filter = 'grayscale(1) invert(1)';
    paint.drawImage(strip, 0, 0);
    if ('filter' in paint) {
      paint.filter = 'none';
    } else {
      paint.globalCompositeOperation = 'difference';
      paint.fillStyle = '#ffffff';
      paint.fillRect(0, 0, darkStrip.width, darkStrip.height);
    }
    paint.globalCompositeOperation = 'multiply';
    paint.fillStyle = '#40d1ff';
    paint.fillRect(0, 0, darkStrip.width, darkStrip.height);
    paint.globalCompositeOperation = 'screen';
    paint.fillStyle = '#0b1622';
    paint.fillRect(0, 0, darkStrip.width, darkStrip.height);
    return darkStrip;
  }
  let frame = -1;
  function drawTrace(seconds) {
    if (!ctx || !strip.naturalWidth || !Number.isFinite(seconds)) return;
    const index = Math.max(0, Math.min(799, Math.floor(seconds * 50 + 0.00001)));
    if (index === frame) return;
    frame = index;
    // Center a 60 ms view on the displayed pose, wrapping the periodic signal.
    const x = trace.width / 2;
    const dx = trace.width / 240;
    const origin = x - (index + 0.5) * dx;
    for (const start of [origin - 800 * dx, origin, origin + 800 * dx]) {
      ctx.drawImage(traceSource(), start, 0, 800 * dx, trace.height);
    }
    ctx.fillStyle = dark ? '#0b1622bd' : '#ffffffbd';
    ctx.fillRect(x - 6, 0, 12, trace.height);
    ctx.fillStyle = '#e8722a';
    ctx.fillRect(x - 3.5, 0, 7, trace.height);
    ctx.beginPath();
    ctx.moveTo(x - 19, 0);
    ctx.lineTo(x + 19, 0);
    ctx.lineTo(x, 28);
    ctx.fill();
    trace.hidden = false;
    trace.dataset.frame = index;
    stamp.textContent = (index / 4).toFixed(2) + ' ms';
  }
  const callbacks = typeof rotor.requestVideoFrameCallback === 'function';
  let next;
  function followFrame(now, metadata) {
    drawTrace(metadata ? metadata.mediaTime : rotor.currentTime);
    if (!rotor.paused) scheduleFrame();
  }
  function scheduleFrame() {
    next = callbacks ? rotor.requestVideoFrameCallback(followFrame) : requestAnimationFrame(followFrame);
  }
  function cancelFrame() {
    if (next === undefined) return;
    if (callbacks) rotor.cancelVideoFrameCallback(next);
    else cancelAnimationFrame(next);
  }
  rotor.addEventListener('playing', () => {
    cancelFrame();
    drawTrace(rotor.currentTime);
    scheduleFrame();
  });
  rotor.addEventListener('pause', () => {
    cancelFrame();
    if (rotor.readyState >= 2) drawTrace(rotor.currentTime);
  });
  rotor.addEventListener('seeked', () => drawTrace(rotor.currentTime));
  const themeButton = bar.querySelector('.theme-switch');
  function updateTheme() {
    dark = theme.apply();
    const action = dark ? 'Switch to light mode' : 'Switch to dark mode';
    themeButton.setAttribute('aria-label', action);
    themeButton.title = action;
    // Repaint the displayed frame, including a paused or reduced-motion view.
    const seconds = frame < 0 ? rotor.currentTime : frame / 50;
    frame = -1;
    drawTrace(seconds);
  }
  themeButton.addEventListener('click', () => {
    theme.flip();
    updateTheme();
  });
  theme.system.addEventListener('change', updateTheme);
  strip.addEventListener('load', updateTheme);
  updateTheme();
  themeButton.hidden = false;

  // The Doppler video is the only clock. Each 10 × 10 sheet stores rendered
  // poses at its 100 cursor times, starting 48 ms into the simulated loop.
  function motionPlayer(clip, group, ready) {
    const card = group.querySelector('.motion');
    const canvas = card.querySelector('canvas');
    const pen = canvas.getContext('2d');
    const range = card.querySelector('.distance');
    const byFrame = typeof clip.requestVideoFrameCallback === 'function';
    let pending, sheets, key, active = false, complete = false, generation = 0;
    function draw(time) {
      if (!complete) return;
      const frame = Math.min(99, Math.max(0, Math.floor(time * 25 + .0001)));
      pen.clearRect(0, 0, 680, 340);
      function place(sheet, x, y) {
        const w = sheet.naturalWidth / 10;
        const h = sheet.naturalHeight / 10;
        pen.drawImage(sheet, frame % 10 * w, Math.floor(frame / 10) * h, w, h, x, y, w, h);
      }
      if (key === 'viewing-angle') {
        place(sheets[0], 0, 6);
        place(sheets[1], 340, 6);
      } else if (key === 'approaching' || key === 'receding') {
        const meters = 15 - (key === 'approaching' ? 10 : -10) * (frame * .002 - .1);
        place(sheets[0], 92 + (meters - 14) * 113, 91);
        range.textContent = meters.toFixed(2) + ' m';
      } else {
        place(sheets[0], 0, 0);
      }
      canvas.dataset.frame = frame;
    }
    function schedule() {
      if (pending !== undefined) return;
      pending = byFrame ? clip.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    }
    function tick(now, metadata) {
      pending = undefined;
      draw(metadata ? metadata.mediaTime : clip.currentTime);
      if (!clip.paused) schedule();
    }
    function stop() {
      if (pending === undefined) return;
      if (byFrame) clip.cancelVideoFrameCallback(pending);
      else cancelAnimationFrame(pending);
      pending = undefined;
    }
    clip.addEventListener('playing', schedule);
    clip.addEventListener('pause', stop);
    clip.addEventListener('seeked', () => draw(clip.currentTime));
    function select(next) {
      stop();
      const id = ++generation;
      key = next;
      complete = false;
      sheets = null;
      delete canvas.dataset.frame;
      pen.clearRect(0, 0, 680, 340);
      const moving = key === 'approaching' || key === 'receding';
      const pair = key === 'viewing-angle';
      card.hidden = false;
      card.querySelector('.radar').toggleAttribute('hidden', !moving);
      range.hidden = !moving;
      card.querySelector('.angles').hidden = !pair;
      range.textContent = '';
      canvas.setAttribute('aria-label', pair ? 'The same drone seen from below and from near rotor height'
        : key === 'mavic-4-pro' ? 'Mavic 4 Pro hovering'
        : moving ? 'Matrice 4E flying ' + (key === 'approaching' ? 'toward' : 'away from') + ' the radar'
        : 'Matrice 4E hovering');
      if (!active) return;
      const names = pair ? ['below', 'level'] : [moving ? 'side' : key];
      const images = names.map(name => {
        const image = new Image();
        image.src = 'media/signals/' + name + '-poses.webp';
        return image;
      });
      Promise.all(images.map(image => image.decode())).then(() => {
        if (id !== generation) return;
        sheets = images;
        complete = true;
        draw(0);
        ready();
      }).catch(() => {
        if (id !== generation) return;
        card.hidden = true;
        ready();
      });
    }
    card.hidden = false;
    key = 'hover';
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        active = true;
        select(key);
      });
      observer.observe(group);
    } else {
      active = true;
      select(key);
    }
    return { select, canPlay: () => complete || card.hidden };
  }

  // A single player and map keep every unselected scenario out of the network queue.
  function setupScenarios(clip, onChange, refresh) {
    const group = clip.closest('.scenarios');
    const formats = Array.from(clip.querySelectorAll('source'));
    const title = group.querySelector('h2');
    const summary = group.querySelector('.section-head > p');
    const map = group.querySelector('a.plot');
    const img = map.querySelector('img');
    const toolbar = group.querySelector('.view-controls');
    const count = toolbar.querySelector('.counter');
    const motion = motionPlayer(clip, group, refresh);
    const slides = [
      ['hover', title.textContent, summary.textContent, img.alt],
      ["approaching", "Approaching", "Flying toward the radar at 10 m/s shifts the body echo above zero Doppler.", "The strongest return sits above zero Doppler as the drone draws closer."],
      ["receding", "Receding", "Flying away at 10 m/s shifts the body echo below zero Doppler.", "The strongest return shifts below zero Doppler as the drone moves away."],
      ["viewing-angle", "Viewing angle", "From below, the blade echoes span a narrower band than at rotor height.", "The left map shows the narrower spread seen from below. The right map shows the wider spread from near rotor height."],
      ["mavic-4-pro", "Mavic 4 Pro", "The Mavic’s slower rotors leave more time between blade flashes.", "The Mavic hovers at the same range, with blade echoes closer to the body line."],
    ];
    let current = 0;
    function advance(step) {
      current = (current + step + slides.length) % slides.length;
      const [key, name, text, description] = slides[current];
      title.textContent = name;
      summary.textContent = text;
      count.textContent = twoDigits(current + 1) + ' / ' + twoDigits(slides.length);
      const stem = 'images/signals/' + key;
      map.href = stem + '-range.png';
      map.setAttribute('aria-label', 'Enlarge range–Doppler map for ' + name);
      map.querySelector('source').srcset = stem + '-range.webp';
      img.src = map.href;
      img.alt = description;
      clip.pause();
      clip.poster = stem + '-poster.png';
      clip.setAttribute('aria-label', name + ' micro-Doppler with the body echo removed');
      // Reset to the new poster without forcing a download on reduced motion.
      for (const source of formats) {
        source.remove();
        source.src = 'media/signals/' + key + (source.type === 'video/webm' ? '.webm' : '.mp4');
      }
      clip.load();
      motion.select(key);
      onChange();
    }
    toolbar.querySelectorAll('button').forEach((button, i) => {
      button.addEventListener('click', () => advance(i ? 1 : -1));
    });
    group.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      advance(event.key === 'ArrowRight' ? 1 : -1);
    });
    toolbar.hidden = false;
    return () => {
      if (!motion.canPlay()) return false;
      if (!clip.querySelector('source')) clip.append(...formats);
      return true;
    };
  }

  // Play only visible clips. A manual pause survives scrolling and tab switches.
  document.querySelectorAll('[data-loop]').forEach(box => {
    const clip = box.querySelector('video');
    const button = box.querySelector('button');
    const name = button.getAttribute('aria-label').slice(5);
    let inView = false;
    let wanted = !reduced.matches && !saveData;
    clip.controls = false;
    clip.muted = true;
    button.hidden = false;
    function reflect() {
      box.classList.toggle('playing', !clip.paused);
      button.setAttribute('aria-label', (clip.paused ? 'Play ' : 'Pause ') + name);
    }
    function refresh() {
      if (!inView || document.hidden || !wanted) clip.pause();
      else if (clip.paused) {
        if (attachSources && !attachSources()) return;
        clip.play().catch(reflect);
      }
    }
    function toggleLoop() {
      wanted = clip.paused;
      if (wanted) inView = true;
      refresh();
    }
    let attachSources;
    if (box.classList.contains('signal-loop')) {
      attachSources = setupScenarios(clip, () => {
        wanted = !reduced.matches && !saveData;
        button.hidden = false;
        clip.style.removeProperty('background');
        reflect();
        refresh();
      }, refresh);
    }
    button.addEventListener('click', toggleLoop);
    clip.addEventListener('click', toggleLoop);
    clip.addEventListener('play', reflect);
    clip.addEventListener('pause', reflect);
    clip.addEventListener('error', () => {
      button.hidden = true;
      clip.style.background = 'center / contain no-repeat url("' + clip.poster + '")';
    });
    document.addEventListener('visibilitychange', refresh);
    if (reduced.addEventListener) reduced.addEventListener('change', () => {
      wanted = !reduced.matches && !saveData;
      refresh();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.25;
        refresh();
      }, { threshold: [0, 0.25] }).observe(box);
    } else {
      inView = true;
      refresh();
    }
  });

  const models = Array.from(document.querySelectorAll('.models figure'));
  const chooser = document.querySelector('.choices');
  const note = document.querySelector('.model-note');
  const choices = Array.from(chooser.querySelectorAll('button'));
  function showModel(index) {
    models.forEach((panel, i) => {
      panel.hidden = i !== index;
      choices[i].setAttribute('aria-pressed', String(i === index));
      const caption = panel.querySelector('figcaption');
      caption.hidden = true;
      if (i === index) note.textContent = caption.textContent;
    });
  }
  choices.forEach((button, i) => button.addEventListener('click', () => showModel(i)));
  chooser.hidden = note.hidden = false;
  showModel(0);

  const gallery = document.querySelector('.gallery');
  const thumbs = Array.from(gallery.querySelectorAll('.thumbs a'));
  const stage = gallery.querySelector('.scene');
  const stageLink = stage.querySelector('a');
  const photo = stage.querySelector('img');
  const counter = gallery.querySelector('.counter');
  const arrows = gallery.querySelector('.view-controls');
  let selected = 0;
  const twoDigits = n => String(n).padStart(2, '0');

  function showScene(index) {
    selected = (index + thumbs.length) % thumbs.length;
    const chosen = thumbs[selected];
    for (const thumb of thumbs) {
      if (thumb === chosen) thumb.setAttribute('aria-current', 'true');
      else thumb.removeAttribute('aria-current');
    }
    const fullSize = chosen.getAttribute('href');
    stageLink.href = fullSize;
    photo.alt = chosen.querySelector('img').alt;
    photo.srcset = fullSize.replace('-1600.', '-832.') + ' 832w, ' + fullSize + ' 1600w';
    photo.src = fullSize;
    stage.querySelector('figcaption').textContent = photo.alt;
    counter.textContent = twoDigits(selected + 1) + ' / ' + twoDigits(thumbs.length);
  }

  const plainClick = e => !e.shiftKey && !e.metaKey && !e.altKey && !e.ctrlKey && e.button === 0;
  thumbs.forEach((link, index) => {
    link.addEventListener('click', event => {
      if (!plainClick(event)) return;
      event.preventDefault();
      showScene(index);
    });
  });
  arrows.querySelectorAll('button').forEach((button, i) => {
    button.addEventListener('click', () => showScene(selected + (i ? 1 : -1)));
  });
  gallery.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    showScene(selected + (event.key === 'ArrowLeft' ? -1 : 1));
    if (thumbs.includes(event.target)) thumbs[selected].focus();
  });
  stage.hidden = arrows.hidden = false;
  gallery.classList.add('enhanced');
  showScene(0);

  const viewer = document.querySelector('#lightbox');
  if (!viewer.showModal) return;
  const image = viewer.querySelector('img');
  const caption = viewer.querySelector('figcaption');
  const viewport = viewer.querySelector('.viewport');
  const zoom = viewer.querySelector('.zoom-toggle');
  function changeZoom(enlarge, x = 0.5, y = 0.5) {
    viewer.classList.toggle('zoomed', enlarge);
    zoom.setAttribute('aria-label', enlarge ? 'Fit to screen' : 'Zoom in');
    viewport.scrollLeft = x * image.clientWidth - viewport.clientWidth / 2;
    viewport.scrollTop = y * image.clientHeight - viewport.clientHeight / 2;
  }
  zoom.addEventListener('click', () => changeZoom(!viewer.classList.contains('zoomed')));
  image.addEventListener('click', event => {
    const rect = image.getBoundingClientRect();
    changeZoom(!viewer.classList.contains('zoomed'),
      (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  });
  let opener;
  document.querySelectorAll('a.frame').forEach(link => {
    link.addEventListener('click', event => {
      if (!plainClick(event)) return;
      event.preventDefault();
      opener = link;
      image.src = link.href;
      image.alt = link.querySelector('img').alt;
      caption.textContent = image.alt;
      viewer.showModal();
    });
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('close', () => {
    changeZoom(false);
    image.removeAttribute('src');
    opener?.focus({ preventScroll: true });
  });
})();
