/**
 * The demand planner on a slide: the real Grid Planner Dashboard (/grid/), live, inside the page.
 * It talks to the slide by messages: the slide says "play" or "stop", the planner passes on the keys that turn the slides.
 */
import { fitPaper } from './util.js';

const WIDE = 1340; // the planner is laid out for at least this width and then enlarged, so it can be read from a chair

export function plannerFrame(el) {
  el.innerHTML = '<div class="live-frame"><iframe src="/grid/?slide" title="Grid Planner Dashboard: a simulation on the real grid log of Bangladesh" allow="fullscreen"></iframe></div>';
  const box = el.firstElementChild, frame = box.firstElementChild;
  let last = '';
  const say = what => { last = what; frame.contentWindow?.postMessage({ aeolusSlide: what }, location.origin); };
  frame.onload = () => { if (last) say(last); }; // said before the planner was there
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight, k = w > 900 ? Math.max(1, w / WIDE) : 1;
    if (!w || !h) return;
    Object.assign(frame.style, { width: `${w / k}px`, height: `${h / k}px`, transform: `scale(${k})` });
  };
  new ResizeObserver(size).observe(box); size();
  el.play = () => say('play');
  el.stop = () => say('stop');
  el.finish = async () => { fitPaper(el, box); say('savings'); await new Promise(done => setTimeout(done, 700)); };
  // Keys that were pressed inside the planner also turn the slides
  addEventListener('message', e => {
    const key = e.source === frame.contentWindow && e.origin === location.origin && e.data?.aeolusKey;
    if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'Escape'].includes(key)) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}
