import './styles.css';
import { audio } from './game/audio';
import { CapyminoEngine } from './game/CapyminoEngine';
import {
  buildSampleCustom3D,
  isElongatedLoafModel,
  loadCustom3DFile,
  loadCustom3DUrl,
  Sample3DKind,
} from './game/modelLoader';
import {
  AnimalTheme,
  CustomModelPose,
  CustomModelStyle,
  HudSnapshot,
  THEME_META,
} from './game/types';

const app = document.getElementById('app')!;
const stageFrame = document.getElementById('stage-frame')!;
const canvasWrap = document.getElementById('canvas-wrap')!;
const fxLayer = document.getElementById('fx-layer')!;
const canvasDropOverlay = document.getElementById('canvas-drop-overlay')!;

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
const customTargetSelect = document.getElementById('custom-target-select') as HTMLSelectElement;
const modelDropZone = document.getElementById('model-drop-zone')!;
const modelFileInput = document.getElementById('model-file-input') as HTMLInputElement;
const btnSausageCapy = document.getElementById('btn-sausage-capy') as HTMLButtonElement;
const sampleBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sample]'));
const styleBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-style]'));
const poseBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-pose]'));
const btnCustomRot = document.getElementById('btn-custom-rot')!;
const customScaleSlider = document.getElementById('custom-scale-slider') as HTMLInputElement;
const customScaleVal = document.getElementById('custom-scale-val')!;
const btnRestoreModel = document.getElementById('btn-restore-model')!;
const labStatus = document.getElementById('lab-status')!;

const btnPetMode = document.getElementById('btn-pet-mode')!;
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
const railPet = document.getElementById('rail-pet')!;
const railHint = document.getElementById('rail-hint')!;
const railAuto = document.getElementById('rail-auto')!;
const railPrev = document.getElementById('rail-prev')!;
const railNext = document.getElementById('rail-next')!;
const railReset = document.getElementById('rail-reset')!;

let uiHidden = false;
let lastPiecesKey = '';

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

  railPet.textContent = engine.petMode ? '🤚 Pet Brush: ON' : '🤚 Pet Brush: OFF';
  railPet.classList.toggle('active', engine.petMode);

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
    // ignore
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
  btnPetMode.classList.toggle('active', snap.petMode);
  document.title = `${meta.brandTitle} — ${meta.tagline}`;

  themeBtns.forEach((b) => b.classList.toggle('active', b.dataset.theme === snap.theme));
  railThemeBtns.forEach((b) => b.classList.toggle('active', b.dataset.railTheme === snap.theme));
  styleBtns.forEach((b) => b.classList.toggle('active', b.dataset.style === snap.customStyle));
  poseBtns.forEach((b) => b.classList.toggle('active', b.dataset.pose === snap.customPose));
  customScaleVal.textContent = `${snap.customScale.toFixed(2)}x`;
  railPet.textContent = snap.petMode ? '🤚 Pet Brush: ON' : '🤚 Pet Brush: OFF';
  railPet.classList.toggle('active', snap.petMode);

  // Sync target piece selector when level or custom assignments change
  const piecesKey = snap.piecesList.map((p) => `${p.id}:${p.customName ?? ''}`).join('|');
  if (piecesKey !== lastPiecesKey) {
    lastPiecesKey = piecesKey;
    const opts = [
      `<option value="all">🎯 All Buddies on Board (${snap.totalPieces})</option>`,
      `<option value="baby">🐣 1×1 Pocket Buddy Only</option>`,
      ...snap.piecesList.map(
        (p) =>
          `<option value="${p.id}">🧩 ${p.label} (${p.cells} tiles)${p.customName ? ` · [${p.customName}]` : ''}</option>`
      ),
    ];
    customTargetSelect.innerHTML = opts.join('');
  }
  customTargetSelect.value = snap.customTarget;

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

// Gameplay & Studio buttons
btnPrevLvl.addEventListener('click', () => engine.prevLevel());
btnNextLvl.addEventListener('click', () => engine.nextLevel());
btnWinNext.addEventListener('click', () => engine.nextLevel());
btnWinReplay.addEventListener('click', () => engine.resetLevel());

btnPetMode.addEventListener('click', () => engine.setPetMode(!engine.petMode));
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
railPet.addEventListener('click', () => engine.setPetMode(!engine.petMode));
railHint.addEventListener('click', () => engine.triggerHint());
railAuto.addEventListener('click', () => engine.toggleAutoPack());
railPrev.addEventListener('click', () => engine.prevLevel());
railNext.addEventListener('click', () => engine.nextLevel());
railReset.addEventListener('click', () => engine.resetLevel());

// 3D Lab Drawer & External 3D Model Import
btnOpenLab.addEventListener('click', () => labDrawer.classList.toggle('hidden'));
btnCloseLab.addEventListener('click', () => labDrawer.classList.add('hidden'));

customTargetSelect.addEventListener('change', () => {
  engine.updateCustomSettings({ target: customTargetSelect.value });
});

for (const btn of styleBtns) {
  btn.addEventListener('click', () => {
    engine.updateCustomSettings({ style: btn.dataset.style as CustomModelStyle });
  });
}

for (const btn of poseBtns) {
  btn.addEventListener('click', () => {
    engine.updateCustomSettings({ pose: btn.dataset.pose as CustomModelPose });
  });
}

btnCustomRot.addEventListener('click', () => {
  engine.updateCustomSettings({ rotDelta: 90 });
});

let scaleDebounce: number | null = null;
customScaleSlider.addEventListener('input', () => {
  const v = Number(customScaleSlider.value);
  customScaleVal.textContent = `${v.toFixed(2)}x`;
  if (engine.customStyle === 'bend') {
    if (scaleDebounce !== null) window.clearTimeout(scaleDebounce);
    scaleDebounce = window.setTimeout(() => {
      engine.updateCustomSettings({ scale: v });
    }, 90);
  } else {
    engine.updateCustomSettings({ scale: v });
  }
});

function setLabStatus(text: string, kind: 'normal' | 'ok' | 'err' = 'normal') {
  labStatus.textContent = text;
  labStatus.classList.remove('ok', 'err');
  if (kind !== 'normal') labStatus.classList.add(kind);
}

async function handleCustomFile(file: File, dropPoint?: { x: number; y: number }) {
  setLabStatus(`Loading 3D model "${file.name}"...`);
  try {
    const model = await loadCustom3DFile(file);
    const label = file.name.replace(/\.[^.]+$/, '');
    const autoBend = isElongatedLoafModel(model);
    const styleOverride = autoBend ? 'bend' : undefined;
    if (dropPoint) {
      engine.applyCustomModelAtPoint(model, label, dropPoint.x, dropPoint.y, styleOverride);
    } else {
      engine.applyCustomModel(model, label, undefined, styleOverride);
    }
    setLabStatus(
      autoBend
        ? `Auto-bent long model "${label}" into I / L / Z shapes! Use Turn Front 90° to flip head/tail.`
        : `Applied "${label}"! Try Bend L/Z, Plush, Squad, or Hero styles!`,
      'ok'
    );
  } catch (err) {
    setLabStatus(`Load failed: ${(err as Error).message}`, 'err');
  }
}

// Featured 1-Click Sausage Capybara Auto-Bend GLB Preset!
btnSausageCapy.addEventListener('click', async () => {
  setLabStatus('Loading Sausage Capybara GLB & bending along L / Z / I curves...');
  try {
    const model = await loadCustom3DUrl('./models/sausage-capybara.glb');
    engine.applyCustomModel(model, 'Sausage Capy', undefined, 'bend');
    setLabStatus('Auto-bent "Sausage Capy" into every I / L / Z / 1×1 shape! Try Level 2–6 or Pet mode!', 'ok');
  } catch (err) {
    setLabStatus(`Preset load failed: ${(err as Error).message}`, 'err');
  }
});

// 1-Click Built-in 3D Character Swaps (Duck / Shiba / Panda / Alien)
for (const btn of sampleBtns) {
  btn.addEventListener('click', () => {
    const kind = btn.dataset.sample as Sample3DKind;
    const names: Record<Sample3DKind, string> = {
      duck: 'Bath Duck',
      shiba: 'Mochi Shiba',
      panda: 'Bamboo Panda',
      alien: 'Toy Alien',
    };
    const model = buildSampleCustom3D(kind);
    const preferredStyle = engine.customStyle === 'bend' ? 'plush' : engine.customStyle;
    engine.applyCustomModel(model, names[kind], undefined, preferredStyle);
    setLabStatus(`Swapped with 3D "${names[kind]}"! Try switching Bend L/Z / Plush / Squad / Hero styles.`, 'ok');
  });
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
  e.stopPropagation();
  modelDropZone.classList.remove('dragover');
  canvasDropOverlay.classList.add('hidden');
  const f = e.dataTransfer?.files?.[0];
  if (f) handleCustomFile(f);
});

// Direct Drag-and-Drop ANYWHERE onto the 3D game canvas (replaces the animal right under the cursor!)
let dragDepth = 0;
stageFrame.addEventListener('dragenter', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
    dragDepth++;
    canvasDropOverlay.classList.remove('hidden');
  }
});
stageFrame.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
  }
});
stageFrame.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) canvasDropOverlay.classList.add('hidden');
});
stageFrame.addEventListener('drop', (e) => {
  dragDepth = 0;
  canvasDropOverlay.classList.add('hidden');
  const f = e.dataTransfer?.files?.[0];
  if (f) {
    e.preventDefault();
    handleCustomFile(f, { x: e.clientX, y: e.clientY });
  }
});

btnRestoreModel.addEventListener('click', () => {
  engine.clearCustomModels('all');
  setLabStatus('Restored all built-in squishy buddies!', 'ok');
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
