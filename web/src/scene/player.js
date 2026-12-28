// What every drawing needs: a renderer that follows its canvas and the theme, motion that can be
// paused, nothing drawn while it cannot be seen, and place names held over the drawing.
import * as THREE from 'three';

/**
 * @param kit the tools the drawing was made with, for its colours
 * @param settling () => true while the camera is still on its way somewhere
 * @param draw (renderer, time, seconds since the last drawing, moving) => draws one picture
 */
export function createPlayer(canvas, { kit, moving, settling = () => false, draw }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const system = matchMedia('(prefers-color-scheme: dark)');
  let time = 0;
  let last = 0;
  let request = 0;
  let dirty = true; // something changed since the last drawing
  let onScreen = true; // false once the page is scrolled past the drawing

  function repaint() {
    kit.paint();
    changed();
  }
  function size() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    changed();
  }

  const schedule = () => { request = requestAnimationFrame(frame); };

  /** Something changed, so draw again; restarts the loop if it had stopped. */
  function changed() {
    dirty = true;
    if (request || document.hidden || !onScreen) return;
    last = performance.now();
    schedule();
  }

  function frame(now) {
    request = 0;
    if (!onScreen) return;
    const dt = Math.max(0, Math.min((now - last) / 1000, .05));
    last = now;
    const gliding = settling();
    // Paused and arrived: the picture cannot change, so the loop stops to save the battery.
    if (!moving && !gliding && !dirty) return;
    dirty = false;
    if (moving) time += dt;
    draw(renderer, time, dt, moving);
    schedule();
  }

  // Nothing is drawn while the tab is hidden.
  function run() {
    cancelAnimationFrame(request);
    request = 0;
    changed();
  }

  const resized = new ResizeObserver(size);
  const themed = new MutationObserver(repaint);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries.at(-1).isIntersecting;
    if (onScreen) changed();
  });

  return {
    changed,
    /** Call once the drawing is ready to be shown. */
    start() {
      resized.observe(canvas);
      seen.observe(canvas);
      themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      system.addEventListener('change', repaint);
      document.addEventListener('visibilitychange', run);
      document.fonts.ready.then(repaint);
      kit.paint();
      size();
      run();
    },
    setMoving(value) {
      moving = value;
      changed();
    },
    remove() {
      cancelAnimationFrame(request);
      resized.disconnect();
      themed.disconnect();
      seen.disconnect();
      system.removeEventListener('change', repaint);
      document.removeEventListener('visibilitychange', run);
      renderer.dispose();
    },
  };
}

/** Puts a name in the layer over a drawing for each [text, point, short text]. */
export function createNames(layer, list) {
  const names = list.map(([text, at, short = text]) => {
    const element = layer.appendChild(document.createElement('span'));
    element.textContent = text;
    element.hidden = true;
    return { element, at, text, short };
  });
  const projected = new THREE.Vector3();
  return {
    /** Moves each name over its point. `place` may adjust the spot, or return null to hide the name. */
    update(camera, canvas, place) {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      for (const { element, at, text, short } of names) {
        const words = width < 440 ? short : text;
        if (element.textContent !== words) element.textContent = words;
        projected.copy(at).project(camera);
        element.hidden = false; // so that its size can be read
        const spot = projected.z <= 1
          && place({ x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height, element, width, height });
        element.hidden = !spot;
        if (!spot) continue;
        element.style.left = `${spot.x}px`;
        element.style.top = `${spot.y - 12}px`;
      }
    },
    remove() { layer.replaceChildren(); },
  };
}
