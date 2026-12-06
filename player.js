const audio = document.getElementById('audio');
const player = document.getElementById('player');
const cover = document.getElementById('cover');
const seek = document.getElementById('seek');
const elapsed = document.getElementById('elapsed');
const remaining = document.getElementById('remaining');
const play = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
const repeat = document.getElementById('repeat');
const follow = document.getElementById('follow');
const panel = document.getElementById('lyrics-panel');
const scroll = document.getElementById('lyric-scroll');
const list = document.getElementById('lyric-lines');
const modeCover = document.getElementById('mode-cover');
const modeLyrics = document.getElementById('mode-lyrics');
const error = document.getElementById('error');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

document.querySelector('.ambient').style.backgroundImage = 'url("' + cover.src + '")';

let activeLine = -1;
let following = true;
let animationFrame = 0;
let timelineSecond = -1;
let resumeOnMetadata;

const rows = lyrics.map(({ words }, index) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'line';
  button.setAttribute('aria-label', words.map(word => word[2]).join(' '));
  const spans = words.map((word, position) => {
    const span = document.createElement('span');
    span.className = 'word';
    span.textContent = word[2];
    if (position) button.append(' ');
    button.append(span);
    return span;
  });
  button.addEventListener('click', () => {
    setFollowing(true);
    jumpTo(lyrics[index].start);
    centerLine('instant');
    if (audio.paused) startPlayback();
  });
  item.append(button);
  list.append(item);
  return { button, spans };
});

function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function setFollowing(value) {
  following = value;
  follow.setAttribute('aria-pressed', String(value));
}

function centerLine(behavior = 'smooth') {
  if (!following || panel.hidden) return;
  const button = rows[Math.max(0, activeLine)]?.button;
  if (!button) return;
  const offset = button.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
  scroll.scrollTo({
    top: Math.max(0, scroll.scrollTop + offset - 14),
    behavior: reduceMotion.matches ? 'instant' : behavior,
  });
}

function showMode(showLyrics) {
  panel.hidden = !showLyrics;
  player.classList.toggle('lyrics-mode', showLyrics);
  modeCover.setAttribute('aria-pressed', String(!showLyrics));
  modeLyrics.setAttribute('aria-pressed', String(showLyrics));
  if (showLyrics) {
    setFollowing(true);
    render();
    centerLine('instant');
  }
}

function findLine(time) {
  let low = 0;
  let high = lyrics.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (lyrics[middle].start <= time) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function updateLyrics(time) {
  const index = findLine(time);
  if (index !== activeLine) {
    rows[activeLine]?.button.classList.remove('current');
    rows[activeLine]?.button.removeAttribute('aria-current');
    activeLine = index;
    rows[index]?.button.classList.add('current');
    rows[index]?.button.setAttribute('aria-current', 'true');
    centerLine();
  }
  if (index < 0 || panel.hidden) return;
  lyrics[index].words.forEach(([start], position) => {
    rows[index].spans[position].classList.toggle('sung', time >= start);
  });
}

function duration() {
  return Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Number(seek.max);
}

function render() {
  const time = resumeOnMetadata ?? audio.currentTime;
  const total = duration();
  seek.value = time;
  seek.style.setProperty('--progress', Math.min(100, time / total * 100) + '%');
  if (timelineSecond !== Math.floor(time)) {
    timelineSecond = Math.floor(time);
    elapsed.textContent = formatTime(time);
    seek.setAttribute('aria-valuetext', formatTime(time) + ' de ' + formatTime(total));
  }
  remaining.textContent = '−' + formatTime(total - time);
  updateLyrics(time);
}

function tick() {
  render();
  if (!audio.paused && !audio.ended) animationFrame = requestAnimationFrame(tick);
}

function syncPlayButton() {
  const playing = !audio.paused && !audio.ended;
  play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
  playIcon.setAttribute('href', playing ? '#icon-pause' : '#icon-play');
  cancelAnimationFrame(animationFrame);
  tick();
}

function jumpTo(time) {
  const target = Math.max(0, Math.min(duration(), time));
  if (audio.readyState === 0) resumeOnMetadata = target;
  else audio.currentTime = target;
  render();
  centerLine('instant');
}

async function startPlayback() {
  error.hidden = true;
  try {
    await audio.play();
  } catch (reason) {
    if (reason.name === 'AbortError') return;
    error.textContent = 'No se pudo reproducir la canción. Vuelve a pulsar Reproducir.';
    error.hidden = false;
  }
}

play.addEventListener('click', () => audio.paused ? startPlayback() : audio.pause());
document.getElementById('back').addEventListener('click', () => jumpTo((resumeOnMetadata ?? audio.currentTime) - 10));
document.getElementById('ahead').addEventListener('click', () => jumpTo((resumeOnMetadata ?? audio.currentTime) + 10));
seek.addEventListener('input', () => jumpTo(seek.valueAsNumber));
repeat.addEventListener('click', () => {
  audio.loop = !audio.loop;
  repeat.setAttribute('aria-pressed', String(audio.loop));
});
modeCover.addEventListener('click', () => showMode(false));
modeLyrics.addEventListener('click', () => showMode(true));
follow.addEventListener('click', () => {
  setFollowing(!following);
  centerLine();
});
scroll.addEventListener('wheel', () => setFollowing(false), { passive: true });
scroll.addEventListener('touchmove', () => setFollowing(false), { passive: true });
scroll.addEventListener('focusin', () => setFollowing(false));
new ResizeObserver(() => {
  list.style.setProperty('--lyric-tail', Math.max(35, scroll.clientHeight - 52) + 'px');
  centerLine('instant');
}).observe(scroll);

audio.addEventListener('loadedmetadata', () => {
  seek.max = duration();
  if (resumeOnMetadata !== undefined) {
    audio.currentTime = resumeOnMetadata;
    resumeOnMetadata = undefined;
  }
  timelineSecond = -1;
  render();
});
for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, syncPlayButton);
for (const event of ['seeked', 'timeupdate']) audio.addEventListener(event, render);
audio.addEventListener('error', () => {
  error.textContent = 'No se pudo cargar el archivo de audio.';
  error.hidden = false;
});

if ('mediaSession' in navigator && 'MediaMetadata' in window) {
  navigator.mediaSession.metadata = new MediaMetadata({
    title: 'Todo de ti',
    artist: 'Master, Polo & Chempy',
    artwork: [{ src: cover.src, sizes: '1200x1200', type: 'image/webp' }],
  });
}

render();
