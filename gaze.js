const film = document.querySelector("#optics-video");
const frame = document.querySelector("#optics-frame");
const slider = document.querySelector("#gaze-position");
const message = document.querySelector("#video-message");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const framesPerSecond = 30;
const lastFrame = Number(slider.max);
let goal = lastFrame / 2;
let position = goal;
let seekFrame = -1;
let animation = 0;
let lastUpdate = 0;

function schedule() {
  if (!animation) {
    animation = requestAnimationFrame(update);
  }
}

function update(now) {
  animation = 0;
  const delta = lastUpdate ? Math.min(now - lastUpdate, 60) : 16;
  lastUpdate = now;
  position += (goal - position) * (1 - Math.exp(-delta / 38));
  if (Math.abs(goal - position) < 0.2) {
    position = goal;
  }

  const nextFrame = Math.round(position);
  if (film.readyState >= HTMLMediaElement.HAVE_METADATA && !film.seeking && nextFrame !== seekFrame) {
    // Seek slightly inside the requested frame, including the first and last frames.
    film.currentTime = Math.min((nextFrame + 0.12) / framesPerSecond, film.duration - 0.005);
    seekFrame = nextFrame;
  }
  if (position !== goal) {
    schedule();
  } else {
    lastUpdate = 0;
  }
}

function setGoal(value, immediate = false) {
  goal = Math.round(Math.min(lastFrame, Math.max(0, value)));
  if (immediate) position = goal;
  slider.value = goal;
  slider.setAttribute("aria-valuetext", goal === lastFrame / 2
    ? "Center"
    : `${Math.round(Math.abs(goal - lastFrame / 2) / (lastFrame / 2) * 100)}% ${goal < lastFrame / 2 ? "left" : "right"}`);
  schedule();
}

function onPointerMove(event) {
  if (event.pointerType !== "mouse" || reducedMotion.matches || event.target.closest("a, input, label")) return;
  setGoal(event.clientX / document.documentElement.clientWidth * lastFrame);
}

function onTouch(event) {
  if (event.pointerType !== "touch" || (event.type === "pointermove" && !event.buttons)) return;
  const box = frame.getBoundingClientRect();
  setGoal((event.clientX - box.left) / box.width * lastFrame, reducedMotion.matches);
}

function unavailable() {
  slider.disabled = true;
  message.hidden = false;
}

film.addEventListener("loadedmetadata", schedule);
film.addEventListener("seeked", schedule);
film.addEventListener("error", unavailable);
slider.addEventListener("input", () => setGoal(Number(slider.value), true));
document.addEventListener("pointermove", onPointerMove, { passive: true });
frame.addEventListener("pointerdown", onTouch, { passive: true });
frame.addEventListener("pointermove", onTouch, { passive: true });
if (film.readyState >= HTMLMediaElement.HAVE_METADATA) schedule();

// Keep the short scan in memory so back-and-forth scrubbing works without HTTP byte ranges.
fetch(film.dataset.source)
  .then(response => {
    if (!response.ok) throw new Error("Video download failed");
    return response.blob();
  })
  .then(clip => {
    const url = URL.createObjectURL(clip);
    film.src = url;
    window.addEventListener("pagehide", event => {
      if (!event.persisted) URL.revokeObjectURL(url);
    });
  })
  .catch(() => {
    film.src = film.dataset.source;
  });
