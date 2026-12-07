import './styles.css';
import { audio } from './game/audio';
import { CapyminoEngine } from './game/CapyminoEngine';
import { loadCustom3DFile } from './game/modelLoader';
import { AnimalTheme, HudSnapshot, THEME_META } from './game/types';

const app = document.getElementById('app')!;
const canvasWrap = document.getElementById('canvas-wrap')!;
const fxLayer = document.getElementById('fx-layer')!;

const brandEmoji = document.getElementById('brand-emoji')!;
const brandTitle = document.getElementById('brand-title')!;
const levelTitle = document.getElementById('level-title')!;
const hudPlaced = document.getElementById('hud-placed')!;
const hudCells = document.getElementById('hud-cells')!;
const hudLvlNum = document.getElementById('hud-lvl-num')!;
const toastBanner = document.getElementById('toast-banner')!;
const winBanner = document.getElementById('win-banner')!;
const winTitle = document.getElementById('win-title')!;

const btnPrevLvl = document.getElementById('btn-prev-lvl')!;
const btnNextLvl = document.getElementById('btn-next-lvl')!;
const btnWinNext = document.getElementById('btn-win-next')!;
const btnWinReplay = document.getElementById('btn-win-replay')!;

const themeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme]'));
const packBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-pack]'));
const railThemeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-rail-theme]'));

const btnOpenLab = document.getElementById('btn-open-lab')!;
const btnCloseLab = document.getElementById('btn-close-lab')!;
const labDrawer = document.getElementById('lab-drawer')!;
const labActiveTheme = document.getElementById('lab-active-theme')!;
const modelDropZone = document.getElementById('model-drop-zone')!;
const modelFileInput = document.getElementById('model-file-input') as HTMLInputElement;
const btnRestoreModel = document.getElementById('btn-restore-model')!;
const labStatus = document.getElementById('lab-status')!;

const btnHint = document.getElementById('btn-hint')!;
const btnAutoPack = document.getElementById('btn-autopack')!;
const btnViral = document.getElementById('btn-viral')!;
const btnHideUi = document.getElementById('btn-hide-ui')!;
const btnFullscreen = document.getElementById('btn-fullscreen')!;
const btnReset = document.getElementById('btn-reset')!;
const btnMute = document.getElementById('btn-mute')!;

const studioRail = document.getElementById('studio-rail')!;
const railToggleUi = document.getElementById('rail-toggle-ui')!;
const railFullscreen = document.getElementById('rail-fullscreen')!;
const railExitViral = document.getElementById('rail-exit-viral')!;
const railHint = document.getElementById('rail-hint')!;
const railAuto = document.getElementById('rail-auto')!;
const railPrev = document.getElementById('rail-prev')!;
const railNext = document.getElementById('rail-next')!;
const railReset = document.getElementById('rail-reset')!;

let uiHidden = false;

const engine = new CapyminoEngine(canvasWrap, fxLayer, renderHud);
engine.start();

function getFullscreenElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function syncStudioControls() {
  const isFull = Boolean(getFullscreenElement());
  const isViral = engine.viralMode;

  app.classList.toggle('ui-hidden', uiHidden);
  btnHideUi.classList.toggle('active', uiHidden);
  btnHideUi.textContent = uiHidden ? '👁️ Show UI' : '👁️ Hide UI';

  btnFullscreen.classList.toggle('active', isFull);
  btnFullscreen.textContent = isFull ? '⛶ Exit' : '⛶ Full';

  railToggleUi.textContent = uiHidden ? '👁️ Show UI [H]' : '👁️ Hide UI [H]';
  railToggleUi.classList.toggle('rail-primary', uiHidden);
  railFullscreen.textContent = isFull ? '⛶ Exit Full' : '⛶ Fullscreen';
  railFullscreen.classList.toggle('active', isFull);

  studioRail.classList.toggle('hidden', !isViral && !uiHidden);
}

function setUiHidden(hidden: boolean) {
  uiHidden = hidden;
  if (uiHidden) labDrawer.classList.add('hidden');
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
}

async function toggleFullscreen() {
  const docEl = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  try {
    if (!getFullscreenElement()) {
      if (docEl.requestFullscreen) await docEl.requestFullscreen();
      else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
    } else {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
    }
  } catch {
    // Graceful fallback
  } finally {
    syncStudioControls();
    setTimeout(() => engine.onResize(), 100);
  }
}

function renderHud(snap: HudSnapshot) {
  const meta = THEME_META[snap.theme];
  brandEmoji.textContent = meta.emoji;
  brandTitle.textContent = meta.brandTitle;
  levelTitle.textContent = snap.levelTitle;
  hudPlaced.textContent = `${snap.placedCount} / ${snap.totalPieces}`;
  hudCells.textContent = `${snap.filledCells} / ${snap.totalCells}`;
  hudLvlNum.textContent = `${snap.levelIndex + 1} / ${snap.totalLevels}`;
  btnMute.textContent = snap.muted ? '🔇' : '🔊';
  btnViral.classList.toggle('active', snap.viralMode);
  labActiveTheme.textContent = `${meta.emoji} ${meta.shortLabel}`;
  document.title = `${meta.brandTitle} — ${meta.tagline}`;

  themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === snap.theme));
  railThemeBtns.forEach((b) => b.classList.toggle('active', b.dataset.railTheme === snap.theme));

  if (snap.toastText) {
    toastBanner.textContent = snap.toastText;
    toastBanner.classList.remove('hidden');
  } else {
    toastBanner.classList.add('hidden');
  }

  winTitle.textContent = `${meta.emoji} COZY PERFECT FIT!`;
  winBanner.classList.toggle('hidden', !snap.solved);
}

// Theme switchers
for (const btn of themeBtns) {
  btn.addEventListener('click', () => engine.setTheme(btn.dataset.theme as AnimalTheme));
}
for (const btn of packBtns) {
  btn.addEventListener('click', () => engine.setTheme(btn.dataset.pack as AnimalTheme));
}
for (const btn of railThemeBtns) {
  btn.addEventListener('click', () => engine.setTheme(btn.dataset.railTheme as AnimalTheme));
}

// Level & Gameplay buttons
btnPrevLvl.addEventListener('click', () => engine.prevLevel());
btnNextLvl.addEventListener('click', () => engine.nextLevel());
btnWinNext.addEventListener('click', () => engine.nextLevel());
btnWinReplay.addEventListener('click', () => engine.resetLevel());

btnHint.addEventListener('click', () => engine.triggerHint());
btnAutoPack.addEventListener('click', () => engine.toggleAutoPack());
btnReset.addEventListener('click', () => engine.resetLevel());
btnMute.addEventListener('click', () => {
  audio.muted = !audio.muted;
  btnMute.textContent = audio.muted ? '🔇' : '🔊';
});

btnViral.addEventListener('click', () => {
  const next = !engine.viralMode;
  app.classList.toggle('viral-9-16', next);
  engine.setViralMode(next);
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
});

btnHideUi.addEventListener('click', () => setUiHidden(!uiHidden));
btnFullscreen.addEventListener('click', () => toggleFullscreen());

// Off-canvas Studio Rail bindings
railToggleUi.addEventListener('click', () => setUiHidden(!uiHidden));
railFullscreen.addEventListener('click', () => toggleFullscreen());
railExitViral.addEventListener('click', () => {
  if (engine.viralMode) {
    app.classList.remove('viral-9-16');
    engine.setViralMode(false);
    syncStudioControls();
    requestAnimationFrame(() => engine.onResize());
  }
});
railHint.addEventListener('click', () => engine.triggerHint());
railAuto.addEventListener('click', () => engine.toggleAutoPack());
railPrev.addEventListener('click', () => engine.prevLevel());
railNext.addEventListener('click', () => engine.nextLevel());
railReset.addEventListener('click', () => engine.resetLevel());

// Lab Drawer
btnOpenLab.addEventListener('click', () => labDrawer.classList.toggle('hidden'));
btnCloseLab.addEventListener('click', () => labDrawer.classList.add('hidden'));

function setLabStatus(text: string, kind: 'normal' | 'ok' | 'err' = 'normal') {
  labStatus.textContent = text;
  labStatus.classList.remove('ok', 'err');
  if (kind !== 'normal') labStatus.classList.add(kind);
}

async function handleCustomFile(file: File) {
  setLabStatus(`Loading ${file.name}...`);
  try {
    const model = await loadCustom3DFile(file);
    const label = file.name.replace(/\.[^.]+$/, '');
    engine.setCustomCreatureModel(model, label);
    setLabStatus(`Dropped "${label}" onto the 1×1 Pocket Buddy! Drag it into the grid!`, 'ok');
  } catch (err) {
    setLabStatus(`Load failed: ${(err as Error).message}`, 'err');
  }
}

modelDropZone.addEventListener('click', () => modelFileInput.click());
modelFileInput.addEventListener('change', () => {
  const f = modelFileInput.files?.[0];
  if (f) handleCustomFile(f);
  modelFileInput.value = '';
});
modelDropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  modelDropZone.classList.add('dragover');
});
modelDropZone.addEventListener('dragleave', () => modelDropZone.classList.remove('dragover'));
modelDropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  modelDropZone.classList.remove('dragover');
  const f = e.dataTransfer?.files?.[0];
  if (f) handleCustomFile(f);
});

btnRestoreModel.addEventListener('click', () => {
  engine.setCustomCreatureModel(null, null);
  setLabStatus('Restored built-in Pocket Buddy!', 'ok');
});

document.addEventListener('fullscreenchange', () => {
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
});
document.addEventListener('webkitfullscreenchange', () => {
  syncStudioControls();
  requestAnimationFrame(() => engine.onResize());
});

window.addEventListener('keydown', (e) => {
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement
  ) {
    return;
  }
  if (e.code === 'KeyH') {
    e.preventDefault();
    setUiHidden(!uiHidden);
  }
});

syncStudioControls();
