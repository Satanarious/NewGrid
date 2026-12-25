import { state } from './context.js';
import { $ } from '../../shared/util.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0;
let lastFrame = 0;
let running = false;
let width = 0;
let height = 0;
let particles = [];
const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

function resize() {
  const canvas = $('#living-canvas');
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  width = Math.min(2400, window.innerWidth);
  height = Math.min(1600, window.innerHeight);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext('2d');
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  const count = Math.min(22, Math.max(10, Math.round(width / 90)));
  particles = Array.from({ length: count }, (_, index) => ({
    x: (index * 0.61803398875 % 1) * width,
    y: (index * 0.38196601125 % 1) * height,
    radius: 1.5 + (index % 5) * 1.1,
    speed: 0.08 + (index % 4) * 0.025,
    phase: index * 1.7,
  }));
}

function draw(timestamp) {
  if (!running) return;
  frame = requestAnimationFrame(draw);
  if (timestamp - lastFrame < 1000 / 30) return;
  lastFrame = timestamp;
  const canvas = $('#living-canvas');
  const context = canvas.getContext('2d');
  const living = state.wallpaper.living;
  const intensity = living.intensity;
  pointer.x += (pointer.targetX - pointer.x) * 0.055;
  pointer.y += (pointer.targetY - pointer.y) * 0.055;
  for (const element of [$('#wp-img'), $('#wp-video')]) {
    element.style.setProperty('--living-scale', 1.025 + intensity * 0.025);
    element.style.setProperty('--living-x', `${pointer.x * intensity * 9}px`);
    element.style.setProperty('--living-y', `${pointer.y * intensity * 7}px`);
  }
  context.clearRect(0, 0, width, height);
  if (living.ambience === 'drift') return;
  const time = timestamp / 1000;
  if (living.ambience === 'particles') {
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--theme-accent').trim() || '#93baff';
    for (const particle of particles) {
      const x = particle.x + Math.sin(time * particle.speed + particle.phase) * 35 * intensity;
      const y = (particle.y - time * particle.speed * 16 + height * 2) % height;
      context.globalAlpha = 0.08 + intensity * 0.13;
      context.beginPath();
      context.arc(x, y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
  } else {
    for (const particle of particles.slice(0, 8)) {
      const x = particle.x + Math.sin(time * particle.speed + particle.phase) * width * 0.12;
      const y = particle.y + Math.cos(time * particle.speed + particle.phase) * height * 0.1;
      const radius = Math.max(width, height) * (0.1 + particle.radius / 45);
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(147,186,255,${0.018 + intensity * 0.025})`);
      gradient.addColorStop(1, 'rgba(147,186,255,0)');
      context.fillStyle = gradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
  context.globalAlpha = 1;
}

function stop() {
  running = false;
  cancelAnimationFrame(frame);
  const canvas = $('#living-canvas');
  canvas?.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  for (const element of [$('#wp-img'), $('#wp-video')]) if (element) {
    element.style.removeProperty('--living-scale');
    element.style.removeProperty('--living-x');
    element.style.removeProperty('--living-y');
  }
  document.body.dataset.living = 'off';
}

export function syncLivingWallpaper() {
  const enabled = state.wallpaper?.living?.enabled && !document.hidden && !reducedMotion.matches;
  document.body.dataset.living = enabled ? state.wallpaper.living.ambience : 'off';
  if (!enabled) return stop();
  if (running) return;
  running = true;
  resize();
  frame = requestAnimationFrame(draw);
}

export function initLivingWallpaper() {
  window.addEventListener('resize', () => { if (running) resize(); }, { passive: true });
  window.addEventListener('pointermove', (event) => {
    pointer.targetX = event.clientX / Math.max(1, window.innerWidth) * 2 - 1;
    pointer.targetY = event.clientY / Math.max(1, window.innerHeight) * 2 - 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.targetX = 0; pointer.targetY = 0; });
  document.addEventListener('visibilitychange', syncLivingWallpaper);
  reducedMotion.addEventListener('change', syncLivingWallpaper);
  syncLivingWallpaper();
}
