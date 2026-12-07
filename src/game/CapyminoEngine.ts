import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { audio } from './audio';
import { buildCreatureVisual, CELL_SIZE, CreatureVisual } from './creatureBuilder';
import { LEVELS } from './levels';
import {
  buildGridObstacle,
  buildRoomDecor,
  buildWovenRugWithTassels,
  RoomDecorRig,
} from './roomProps';
import {
  createChevronRugTexture,
  createGridCellTexture,
  createLeafShadowTexture,
  createSoftShadowTexture,
  createSunbeamOverlayTexture,
  createWarningStripesTexture,
  createWoodFloorTexture,
} from './textures';
import {
  AnimalTheme,
  CellCoord,
  CustomModelConfig,
  CustomModelPose,
  CustomModelStyle,
  HudSnapshot,
  PieceBlueprint,
  THEME_META,
} from './types';

interface PieceEntity {
  bp: PieceBlueprint;
  baseCells: CellCoord[];
  solutionOrigin: CellCoord;
  visual: CreatureVisual;
  rot: number;
  curYaw: number;
  targetPos: THREE.Vector3;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  placedCells: CellCoord[] | null;
  /** Spring physics state for juicy jelly squash & stretch */
  scaleY: number;
  velScaleY: number;
  liftY: number;
  tiltX: number;
  tiltZ: number;
  shakeTimer: number;
  breatheOffset: number;
  /** Mouse petting & playful jiggle micro-state */
  petExcitement: number;
  patCombo: number;
  lastPatTime: number;
  lastBrushTime: number;
  hopVelY: number;
  hopY: number;
  spinBoost: number;
  isBabyHero: boolean;
  customName: string | null;
  customConfig: CustomModelConfig | null;
}

interface FloatingParticle {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  vy: number;
  vx: number;
  life: number;
  maxLife: number;
}

export class CapyminoEngine {
  private container: HTMLElement;
  private fxLayer: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private clock = new THREE.Clock();

  private boardGroup = new THREE.Group();
  private pieceGroup = new THREE.Group();
  private hintGroup = new THREE.Group();
  private gridCellMeshes = new Map<string, THREE.Mesh>();
  private roomDecor!: RoomDecorRig;
  private leafShadowMesh!: THREE.Mesh;
  private obstacleUpdaters: ((t: number) => void)[] = [];

  private warningTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private cellIdleTex: THREE.CanvasTexture;
  private cellValidTex: THREE.CanvasTexture;
  private cellInvalidTex: THREE.CanvasTexture;
  private cellPlacedTex: THREE.CanvasTexture;

  public theme: AnimalTheme = 'capybara';
  public levelIndex = 0;
  public viralMode = false;
  public petMode = false;

  private pieces: PieceEntity[] = [];
  private occupied = new Map<string, string>();
  private blockedSet = new Set<string>();
  private gridOriginX = 0;
  private gridOriginZ = 0;

  // Custom external 3D model state (supports replacing ALL, 1x1 hero, or any specific piece!)
  private activeCustomModel: THREE.Object3D | null = null;
  private activeCustomName: string | null = null;
  public customTarget = 'all'; // 'all' | 'baby' | pieceId
  public customStyle: CustomModelStyle = 'plush';
  public customPose: CustomModelPose = 'cozy';
  public customRotDeg = 0;
  public customScale = 1.0;

  // Dragging & pointer state
  private raycaster = new THREE.Raycaster();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25);
  private pointerNDC = new THREE.Vector2();
  private pointerWorld = new THREE.Vector3(0, 0, 2);
  private lastPointerWorld = new THREE.Vector3();
  private hoveredPiece: PieceEntity | null = null;
  private draggedPiece: PieceEntity | null = null;
  private pendingPlacedDrag: {
    piece: PieceEntity;
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
  } | null = null;
  private isPetSweeping = false;
  private brushStep = 0;
  private dragOffset = new THREE.Vector3();
  private pointerDownPos = new THREE.Vector2();
  private pointerDownTime = 0;
  private lastDragWorld = new THREE.Vector3();
  private dragValidSnap: { cells: CellCoord[]; snapX: number; snapZ: number } | null = null;
  private dragOverGridInvalid = false;

  // Progress & effects
  private moves = 0;
  private solved = false;
  private hintTimer = 0;
  private toastText = '';
  private toastTimer = 0;
  private autoPackTimer: number | null = null;
  private particles: FloatingParticle[] = [];
  private rafId = 0;

  constructor(
    container: HTMLElement,
    fxLayer: HTMLElement,
    onHud: (snap: HudSnapshot) => void
  ) {
    this.container = container;
    this.fxLayer = fxLayer;
    this.onHud = onHud;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(THEME_META[this.theme].bgTint);

    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60);
    this.camera.position.set(0, 15.0, 2.5);
    this.camera.lookAt(0, 0, 0.12);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.container.appendChild(this.renderer.domElement);

    // Subtle studio PBR IBL environment so glossy frogs, yuzus, ceramic & imported PBR models catch specular glints without washing out matte surfaces
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    this.warningTex = createWarningStripesTexture();
    this.shadowTex = createSoftShadowTexture();
    this.cellIdleTex = createGridCellTexture('rgba(255,255,255,0.92)', 'rgba(255,255,255,0.12)');
    this.cellValidTex = createGridCellTexture('rgba(74,222,128,1.0)', 'rgba(74,222,128,0.28)');
    this.cellInvalidTex = createGridCellTexture('rgba(239,68,68,1.0)', 'rgba(239,68,68,0.26)');
    this.cellPlacedTex = createGridCellTexture('rgba(134,239,172,0.85)', 'rgba(255,255,255,0.06)');

    this.setupLightingAndRoom();
    this.scene.add(this.boardGroup);
    this.scene.add(this.hintGroup);
    this.scene.add(this.pieceGroup);

    this.bindInput();
    this.loadLevel(0);
    this.onResize();
  }

  private setupLightingAndRoom() {
    // Balanced 3-point warm afternoon sunlit studio lighting (rich contrast, zero overexposure)
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0xa86b42, 0.56);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 1.28);
    sun.position.set(6.5, 13.5, 5.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 30;
    const d = 9.0;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);

    const coolRim = new THREE.DirectionalLight(0xc2e2ff, 0.22);
    coolRim.position.set(-7.5, 8.5, -5.5);
    this.scene.add(coolRim);

    const warmBounce = new THREE.PointLight(0xffb46e, 0.18, 16, 1.8);
    warmBounce.position.set(2.5, 3.2, 2.2);
    this.scene.add(warmBounce);

    // Rich honey-oak studio floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 22),
      new THREE.MeshStandardMaterial({
        map: createWoodFloorTexture(),
        roughness: 0.78,
        metalness: 0.02,
        envMapIntensity: 0.22,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Diagonal golden afternoon window light & cozy mullion shade (NormalBlending — crisp warmth, zero white washout!)
    const sunbeam = new THREE.Mesh(
      new THREE.PlaneGeometry(21, 18),
      new THREE.MeshBasicMaterial({
        map: createSunbeamOverlayTexture(),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    sunbeam.rotation.x = -Math.PI / 2;
    sunbeam.position.set(0.35, 0.092, -0.15);
    this.scene.add(sunbeam);

    // Soft swaying tree-leaf dappled shadow overlay in the studio corners
    this.leafShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      new THREE.MeshBasicMaterial({
        map: createLeafShadowTexture(),
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    this.leafShadowMesh.rotation.x = -Math.PI / 2;
    this.leafShadowMesh.position.set(0, 0.096, 0);
    this.scene.add(this.leafShadowMesh);

    // Handcrafted cozy studio corner props + steaming tea + floating dust motes
    this.roomDecor = buildRoomDecor(this.shadowTex);
    this.scene.add(this.roomDecor.group);
  }

  public start() {
    this.clock.start();
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.stopAutoPack();
    this.renderer.dispose();
  }

  public setTheme(theme: AnimalTheme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.scene.background = new THREE.Color(THEME_META[theme].bgTint);
    audio.playRotate();
    this.loadLevel(this.levelIndex);
    this.showToast(`Switched to ${THEME_META[theme].emoji} ${THEME_META[theme].shortLabel}!`, 2.2);
  }

  public setViralMode(enabled: boolean) {
    this.viralMode = enabled;
    this.recomputeHomePositions(true);
    this.onResize();
    this.emitHud();
  }

  public setPetMode(enabled: boolean) {
    this.petMode = enabled;
    this.renderer.domElement.style.cursor = enabled ? 'pointer' : 'default';
    this.showToast(
      enabled
        ? '🤚 Pet Brush ON — sweep across buddies to squish & jiggle them!'
        : '🧩 Drag & Pack mode restored',
      2.4
    );
    this.emitHud();
  }

  /**
   * Apply an imported external 3D model to ALL pieces, the 1x1 hero, or a specific piece!
   */
  public applyCustomModel(
    model: THREE.Object3D,
    name: string,
    targetOverride?: string,
    styleOverride?: CustomModelStyle
  ) {
    this.activeCustomModel = model;
    this.activeCustomName = name;
    if (styleOverride !== undefined) {
      this.customStyle = styleOverride;
    }
    const target = targetOverride ?? this.customTarget;

    const cfg: CustomModelConfig = {
      model,
      name,
      style: this.customStyle,
      pose: this.customPose,
      rotDeg: this.customRotDeg,
      scale: this.customScale,
    };

    let count = 0;
    for (const p of this.pieces) {
      const match =
        target === 'all' ||
        (target === 'baby' && p.isBabyHero) ||
        p.bp.id === target;
      if (!match) continue;
      this.applyConfigToPiece(p, cfg);
      count++;
    }

    audio.playSnap(4);
    const scopeLabel =
      target === 'all'
        ? `all ${count} buddies`
        : target === 'baby'
        ? 'the 1×1 Pocket Buddy'
        : `"${this.pieces.find((x) => x.bp.id === target)?.bp.label ?? 'buddy'}"`;
    const styleNote = this.customStyle === 'bend' ? ' (Auto-Bend L/Z)' : '';
    this.showToast(`✨ Replaced ${scopeLabel} with 3D "${name}"${styleNote}!`, 2.8);
    this.emitHud();
  }

  /** Direct drag-and-drop file onto a specific screen coordinate on the 3D canvas! */
  public applyCustomModelAtPoint(
    model: THREE.Object3D,
    name: string,
    clientX: number,
    clientY: number,
    styleOverride?: CustomModelStyle
  ) {
    const picked = this.pickPiece(clientX, clientY);
    if (picked) {
      this.customTarget = picked.bp.id;
      this.applyCustomModel(model, name, picked.bp.id, styleOverride);
    } else {
      this.applyCustomModel(model, name, this.customTarget, styleOverride);
    }
  }

  public updateCustomSettings(opts: {
    target?: string;
    style?: CustomModelStyle;
    pose?: CustomModelPose;
    rotDelta?: number;
    scale?: number;
  }) {
    if (opts.target !== undefined) this.customTarget = opts.target;
    if (opts.style !== undefined) this.customStyle = opts.style;
    if (opts.pose !== undefined) this.customPose = opts.pose;
    if (opts.rotDelta !== undefined) this.customRotDeg = (this.customRotDeg + opts.rotDelta + 360) % 360;
    if (opts.scale !== undefined) this.customScale = opts.scale;

    // Live re-apply to every piece that currently holds a custom model!
    for (const p of this.pieces) {
      if (!p.customConfig) continue;
      const updated: CustomModelConfig = {
        ...p.customConfig,
        style: this.customStyle,
        pose: this.customPose,
        rotDeg: this.customRotDeg,
        scale: this.customScale,
      };
      this.applyConfigToPiece(p, updated);
    }
    this.emitHud();
  }

  public clearCustomModels(targetOverride?: string) {
    const target = targetOverride ?? 'all';
    for (const p of this.pieces) {
      if (target === 'all' || p.bp.id === target || (target === 'baby' && p.isBabyHero)) {
        p.customConfig = null;
        p.customName = null;
        p.visual.setCustomModel(null);
        p.velScaleY = -5.0;
      }
    }
    if (target === 'all') {
      this.activeCustomModel = null;
      this.activeCustomName = null;
    }
    audio.playRotate();
    this.showToast('↩️ Restored built-in squishy buddies!', 2.2);
    this.emitHud();
  }

  private applyConfigToPiece(p: PieceEntity, cfg: CustomModelConfig) {
    p.customConfig = cfg;
    p.customName = cfg.name;
    p.visual.setCustomModel(cfg);
    // Re-tag pieceId on every imported sub-mesh so dragging & petting work smoothly!
    p.visual.root.traverse((obj) => {
      obj.userData.pieceId = p.bp.id;
    });
    p.velScaleY = -7.0;
    p.petExcitement = 1.0;
    this.spawnBurst(p.pos, 5);
  }

  /** Playful mouse poke / squish interaction on a buddy! */
  private pokeBuddy(p: PieceEntity, isBrush = false) {
    const now = performance.now();
    if (isBrush) {
      if (now - p.lastBrushTime < 140) return;
      p.lastBrushTime = now;
      p.velScaleY = -4.8;
      p.petExcitement = Math.min(1.0, p.petExcitement + 0.55);
      // Soft sway opposite brush direction
      const dx = this.pointerWorld.x - this.lastPointerWorld.x;
      const dz = this.pointerWorld.z - this.lastPointerWorld.z;
      p.tiltZ = Math.max(-0.22, Math.min(0.22, -dx * 1.4));
      p.tiltX = Math.max(-0.22, Math.min(0.22, dz * 1.4));
      this.brushStep++;
      audio.playSoftBrush(this.brushStep);
      if (Math.random() < 0.45) this.spawnBurst(p.pos, 1);
      return;
    }

    // Active click/poke!
    if (now - p.lastPatTime < 900) {
      p.patCombo = Math.min(5, p.patCombo + 1);
    } else {
      p.patCombo = 1;
    }
    p.lastPatTime = now;

    p.velScaleY = -9.2; // Super juicy jelly belly squish!
    p.petExcitement = 1.0;
    p.hopVelY = p.patCombo >= 3 ? 4.4 : 2.1;

    if (p.patCombo >= 3) {
      // Joyful 3-pat combo spin-hop + golden heart shower!
      p.spinBoost = Math.PI * 2;
      audio.playHappyPurr();
      this.spawnBurst(p.pos, 6);
      p.patCombo = 0;
    } else {
      audio.playSquishPat(p.patCombo);
      this.spawnBurst(p.pos, 2);
    }

    // Sympathetic ripple to touching neighbors if tucked in the grid!
    if (p.placedCells) {
      const cellSet = new Set(p.placedCells.map(([c, r]) => `${c},${r}`));
      for (const other of this.pieces) {
        if (other === p || !other.placedCells) continue;
        const touching = other.placedCells.some(([oc, or]) =>
          cellSet.has(`${oc + 1},${or}`) ||
          cellSet.has(`${oc - 1},${or}`) ||
          cellSet.has(`${oc},${or + 1}`) ||
          cellSet.has(`${oc},${or - 1}`)
        );
        if (touching) {
          other.velScaleY = -3.6;
          other.petExcitement = Math.min(1, other.petExcitement + 0.4);
        }
      }
    }
  }

  public loadLevel(index: number) {
    this.stopAutoPack();
    this.levelIndex = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[this.levelIndex];

    this.clearGroup(this.boardGroup);
    this.clearGroup(this.pieceGroup);
    this.clearGroup(this.hintGroup);
    this.gridCellMeshes.clear();
    this.obstacleUpdaters = [];
    this.occupied.clear();
    this.blockedSet.clear();
    this.pieces = [];
    this.draggedPiece = null;
    this.pendingPlacedDrag = null;
    this.hoveredPiece = null;
    this.moves = 0;
    this.solved = false;
    this.hintTimer = 0;

    lvl.blocked.forEach(([c, r]) => this.blockedSet.add(`${c},${r}`));

    this.gridOriginX = -((lvl.cols - 1) * CELL_SIZE) / 2;
    this.gridOriginZ = -((lvl.rows - 1) * CELL_SIZE) / 2;

    // 1. Rounded-corner plush woven chevron rug with real 3D yarn tassels!
    const meta = THEME_META[this.theme];
    const rugW = lvl.cols * CELL_SIZE + 2.55;
    const rugH = lvl.rows * CELL_SIZE + 1.2;
    const rugTex = createChevronRugTexture(meta.rugBase, meta.rugStripe, meta.rugBorder);
    const rugGroup = buildWovenRugWithTassels(rugW, rugH, rugTex, meta.rugBorder, this.shadowTex);
    this.boardGroup.add(rugGroup);

    // 2. Crisp white rounded-square grid tiles + animated blocked obstacles
    const cellGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.96, CELL_SIZE * 0.96);
    for (let r = 0; r < lvl.rows; r++) {
      for (let c = 0; c < lvl.cols; c++) {
        const wx = this.gridOriginX + c * CELL_SIZE;
        const wz = this.gridOriginZ + r * CELL_SIZE;
        if (this.blockedSet.has(`${c},${r}`)) {
          if (lvl.obstacleStyle && lvl.obstacleStyle !== 'none') {
            const obs = buildGridObstacle(lvl.obstacleStyle, this.theme);
            obs.group.position.set(wx, 0.08, wz);
            this.boardGroup.add(obs.group);
            this.obstacleUpdaters.push(obs.update);
          }
          continue;
        }
        const tile = new THREE.Mesh(
          cellGeo,
          new THREE.MeshBasicMaterial({
            map: this.cellIdleTex,
            transparent: true,
            depthWrite: false,
          })
        );
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(wx, 0.088, wz);
        this.boardGroup.add(tile);
        this.gridCellMeshes.set(`${c},${r}`, tile);
      }
    }

    // 3. Build squishy 3D creature pieces
    for (const bp of lvl.pieces) {
      let minC = Infinity;
      let minR = Infinity;
      for (const [c, r] of bp.solutionCells) {
        if (c < minC) minC = c;
        if (r < minR) minR = r;
      }
      const baseCells: CellCoord[] = bp.solutionCells.map(([c, r]) => [c - minC, r - minR]);
      const visual = buildCreatureVisual(
        baseCells,
        this.theme,
        bp.variantIndex,
        this.warningTex,
        this.shadowTex
      );
      const isBabyHero = bp.solutionCells.length === 1;

      visual.root.traverse((obj) => {
        obj.userData.pieceId = bp.id;
      });
      this.pieceGroup.add(visual.root);

      const entity: PieceEntity = {
        bp,
        baseCells,
        solutionOrigin: [bp.solutionCells[0][0], bp.solutionCells[0][1]],
        visual,
        rot: bp.startRot % 4,
        curYaw: -(bp.startRot % 4) * (Math.PI / 2),
        targetPos: new THREE.Vector3(),
        pos: new THREE.Vector3(),
        homePos: new THREE.Vector3(),
        placedCells: null,
        scaleY: 1,
        velScaleY: 0,
        liftY: 0,
        tiltX: 0,
        tiltZ: 0,
        shakeTimer: 0,
        breatheOffset: Math.random() * Math.PI * 2,
        petExcitement: 0,
        patCombo: 0,
        lastPatTime: 0,
        lastBrushTime: 0,
        hopVelY: 0,
        hopY: 0,
        spinBoost: 0,
        isBabyHero,
        customName: null,
        customConfig: null,
      };
      this.pieces.push(entity);

      // Carry active custom model across level changes if target is 'all' or 'baby'
      if (
        this.activeCustomModel &&
        this.activeCustomName &&
        (this.customTarget === 'all' || (this.customTarget === 'baby' && isBabyHero))
      ) {
        this.applyConfigToPiece(entity, {
          model: this.activeCustomModel,
          name: this.activeCustomName,
          style: this.customStyle,
          pose: this.customPose,
          rotDeg: this.customRotDeg,
          scale: this.customScale,
        });
      }
    }

    if (
      this.customTarget !== 'all' &&
      this.customTarget !== 'baby' &&
      !this.pieces.some((p) => p.bp.id === this.customTarget)
    ) {
      this.customTarget = 'all';
    }

    this.recomputeHomePositions(false);
    for (const p of this.pieces) {
      p.pos.copy(p.homePos);
      p.targetPos.copy(p.homePos);
      p.visual.root.position.copy(p.pos);
      p.visual.root.rotation.y = p.curYaw;
      p.velScaleY = -3.8 - Math.random() * 2;
    }

    this.onResize();
    this.emitHud();
  }

  private recomputeHomePositions(moveUnplaced: boolean) {
    const lvl = LEVELS[this.levelIndex];
    const halfW = (lvl.cols * CELL_SIZE) / 2;
    const halfH = (lvl.rows * CELL_SIZE) / 2;
    const portrait = this.viralMode || this.camera.aspect < 0.85;

    if (portrait) {
      const n = this.pieces.length;
      const topCount = Math.ceil(n / 2);
      const botCount = n - topCount;
      this.pieces.forEach((p, idx) => {
        const isTop = idx < topCount;
        const rowIdx = isTop ? idx : idx - topCount;
        const count = isTop ? topCount : botCount;
        const span = Math.min(4.0, Math.max(2.3, (count - 1) * 1.55));
        const x = count === 1 ? 0 : -span / 2 + (rowIdx / (count - 1)) * span;
        const z = isTop ? -(halfH + 2.15) : halfH + 2.15;
        p.homePos.set(x, 0.08, z);
        if (moveUnplaced && !p.placedCells && this.draggedPiece !== p) {
          p.targetPos.copy(p.homePos);
        }
      });
    } else {
      for (const p of this.pieces) {
        const { traySide, traySlot } = p.bp;
        let x = 0;
        let z = 0;
        if (traySide === 'left') {
          x = -(halfW + 2.05);
          z = traySlot * 1.38;
        } else if (traySide === 'right') {
          x = halfW + 2.05;
          z = traySlot * 1.38;
        } else if (traySide === 'top') {
          x = traySlot * 1.45;
          z = -(halfH + 1.2);
        } else {
          x = traySlot * 1.45;
          z = halfH + 1.22;
        }
        p.homePos.set(x, 0.08, z);
        if (moveUnplaced && !p.placedCells && this.draggedPiece !== p) {
          p.targetPos.copy(p.homePos);
        }
      }
    }
  }

  public resetLevel() {
    this.stopAutoPack();
    this.occupied.clear();
    this.solved = false;
    this.moves = 0;
    this.clearGroup(this.hintGroup);
    this.hintTimer = 0;
    for (const p of this.pieces) {
      p.placedCells = null;
      p.rot = p.bp.startRot % 4;
      p.targetPos.copy(p.homePos);
      p.velScaleY = -4.5;
      p.visual.setExpression('idle');
      p.visual.setWarning(false);
    }
    this.refreshGridHighlights(null, false);
    audio.playRotate();
    this.emitHud();
  }

  public nextLevel() {
    this.loadLevel(this.levelIndex + 1);
  }

  public prevLevel() {
    this.loadLevel(this.levelIndex - 1);
  }

  public triggerHint() {
    if (this.solved) return;
    const candidate = this.pieces.find((p) => !p.placedCells);
    if (!candidate) return;

    this.clearGroup(this.hintGroup);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(CELL_SIZE * 0.88, CELL_SIZE * 0.88);
    for (const [c, r] of candidate.bp.solutionCells) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(this.gridOriginX + c * CELL_SIZE, 0.105, this.gridOriginZ + r * CELL_SIZE);
      this.hintGroup.add(m);
    }
    this.hintTimer = 3.2;
    candidate.velScaleY = -6.5;
    candidate.visual.setOutlined(true);
    setTimeout(() => {
      if (this.hoveredPiece !== candidate && this.draggedPiece !== candidate) {
        candidate.visual.setOutlined(false);
      }
    }, 1500);
    audio.playSquishPat(1);
    this.showToast(`💡 Hint: Try fitting "${candidate.bp.label}" into the golden glow!`, 2.8);
  }

  public toggleAutoPack() {
    if (this.autoPackTimer !== null) {
      this.stopAutoPack();
      return;
    }
    if (this.solved) {
      this.resetLevel();
    }
    const step = () => {
      const unplaced = this.pieces.find((p) => !p.placedCells);
      if (!unplaced) {
        if (!this.solved) {
          this.resetLevel();
          this.autoPackTimer = window.setTimeout(step, 380);
        } else {
          this.stopAutoPack();
        }
        return;
      }

      const conflictIds = new Set<string>();
      for (const [c, r] of unplaced.bp.solutionCells) {
        const occ = this.occupied.get(`${c},${r}`);
        if (occ && occ !== unplaced.bp.id) conflictIds.add(occ);
      }
      for (const cid of conflictIds) {
        const cp = this.pieces.find((x) => x.bp.id === cid);
        if (cp) {
          this.unplacePiece(cp);
          cp.targetPos.copy(cp.homePos);
          cp.visual.setExpression('idle');
        }
      }

      unplaced.rot = 0;
      const snap = this.computeExactSnapForOrigin(unplaced, unplaced.solutionOrigin);
      this.placePiece(unplaced, snap.cells, snap.snapX, snap.snapZ);

      if (!this.solved) {
        this.autoPackTimer = window.setTimeout(step, 520);
      } else {
        this.stopAutoPack();
      }
    };
    this.autoPackTimer = window.setTimeout(step, 160);
  }

  private stopAutoPack() {
    if (this.autoPackTimer !== null) {
      clearTimeout(this.autoPackTimer);
      this.autoPackTimer = null;
    }
  }

  public rotateActivePiece() {
    const p = this.draggedPiece ?? this.hoveredPiece;
    if (!p || p.placedCells) return;
    p.rot = (p.rot + 1) % 4;
    p.velScaleY = -5.5;
    audio.playRotate();
    if (this.draggedPiece === p) {
      this.evaluateDragPreview(p);
    }
  }

  private rotateOffset(dx: number, dz: number, rot: number): [number, number] {
    const r = ((rot % 4) + 4) % 4;
    if (r === 0) return [dx, dz];
    if (r === 1) return [-dz, dx];
    if (r === 2) return [-dx, -dz];
    return [dz, -dx];
  }

  private computeExactSnapForOrigin(
    p: PieceEntity,
    cell0: CellCoord
  ): { cells: CellCoord[]; snapX: number; snapZ: number } {
    const cx = p.visual.localCenter.x;
    const cz = p.visual.localCenter.z;
    const [b0c, b0r] = p.baseCells[0];
    const [rdx0, rdz0] = this.rotateOffset(b0c * CELL_SIZE - cx, b0r * CELL_SIZE - cz, p.rot);

    const cells: CellCoord[] = p.baseCells.map(([bc, br]) => {
      const [rdx, rdz] = this.rotateOffset(bc * CELL_SIZE - cx, br * CELL_SIZE - cz, p.rot);
      const dc = Math.round((rdx - rdx0) / CELL_SIZE);
      const dr = Math.round((rdz - rdz0) / CELL_SIZE);
      return [cell0[0] + dc, cell0[1] + dr];
    });

    const snapX = this.gridOriginX + cell0[0] * CELL_SIZE - rdx0;
    const snapZ = this.gridOriginZ + cell0[1] * CELL_SIZE - rdz0;
    return { cells, snapX, snapZ };
  }

  private evaluateDragPreview(p: PieceEntity) {
    const lvl = LEVELS[this.levelIndex];
    const cx = p.visual.localCenter.x;
    const cz = p.visual.localCenter.z;
    const [b0c, b0r] = p.baseCells[0];
    const [rdx0, rdz0] = this.rotateOffset(b0c * CELL_SIZE - cx, b0r * CELL_SIZE - cz, p.rot);

    const gc0 = (p.targetPos.x + rdx0 - this.gridOriginX) / CELL_SIZE;
    const gr0 = (p.targetPos.z + rdz0 - this.gridOriginZ) / CELL_SIZE;
    const c0 = Math.round(gc0);
    const r0 = Math.round(gr0);

    const snap = this.computeExactSnapForOrigin(p, [c0, r0]);
    let insideCount = 0;
    let allValid = true;
    for (const [c, r] of snap.cells) {
      const inBounds = c >= 0 && c < lvl.cols && r >= 0 && r < lvl.rows;
      if (inBounds) insideCount++;
      if (!inBounds || this.blockedSet.has(`${c},${r}`) || this.occupied.has(`${c},${r}`)) {
        allValid = false;
      }
    }

    if (allValid) {
      this.dragValidSnap = snap;
      this.dragOverGridInvalid = false;
      p.visual.setWarning(false);
      p.visual.setExpression('grabbed');
      this.refreshGridHighlights(snap.cells, true);
    } else if (insideCount > 0) {
      this.dragValidSnap = null;
      this.dragOverGridInvalid = true;
      p.visual.setWarning(true);
      p.visual.setExpression('angry');
      this.refreshGridHighlights(snap.cells, false);
    } else {
      this.dragValidSnap = null;
      this.dragOverGridInvalid = false;
      p.visual.setWarning(false);
      p.visual.setExpression('grabbed');
      this.refreshGridHighlights(null, false);
    }
  }

  private refreshGridHighlights(previewCells: CellCoord[] | null, valid: boolean) {
    const previewSet = new Set<string>(previewCells ? previewCells.map(([c, r]) => `${c},${r}`) : []);
    this.gridCellMeshes.forEach((mesh, key) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      if (previewSet.has(key)) {
        mat.map = valid ? this.cellValidTex : this.cellInvalidTex;
      } else if (this.occupied.has(key)) {
        mat.map = this.cellPlacedTex;
      } else {
        mat.map = this.cellIdleTex;
      }
      mat.needsUpdate = true;
    });
  }

  private unplacePiece(p: PieceEntity) {
    if (!p.placedCells) return;
    for (const [c, r] of p.placedCells) {
      if (this.occupied.get(`${c},${r}`) === p.bp.id) {
        this.occupied.delete(`${c},${r}`);
      }
    }
    p.placedCells = null;
  }

  private placePiece(p: PieceEntity, cells: CellCoord[], snapX: number, snapZ: number) {
    this.unplacePiece(p);
    p.placedCells = cells;
    for (const [c, r] of cells) {
      this.occupied.set(`${c},${r}`, p.bp.id);
    }
    p.targetPos.set(snapX, 0.08, snapZ);
    p.velScaleY = -8.8;
    p.petExcitement = 0.85;
    p.visual.setWarning(false);
    p.visual.setExpression('happy');
    this.moves++;

    const cellSet = new Set(cells.map(([c, r]) => `${c},${r}`));
    for (const other of this.pieces) {
      if (other === p || !other.placedCells) continue;
      const touching = other.placedCells.some(([oc, or]) =>
        cellSet.has(`${oc + 1},${or}`) ||
        cellSet.has(`${oc - 1},${or}`) ||
        cellSet.has(`${oc},${or + 1}`) ||
        cellSet.has(`${oc},${or - 1}`)
      );
      if (touching) {
        other.velScaleY = -4.5;
        other.petExcitement = 0.5;
      }
    }

    const placedCount = this.pieces.filter((x) => x.placedCells !== null).length;
    audio.playSnap(placedCount);
    this.spawnBurst(p.targetPos, 4);
    this.refreshGridHighlights(null, false);

    const lvl = LEVELS[this.levelIndex];
    const totalNeeded = lvl.cols * lvl.rows - lvl.blocked.length;
    if (this.occupied.size >= totalNeeded) {
      this.solved = true;
      this.clearGroup(this.hintGroup);
      audio.playWinChime();
      this.pieces.forEach((piece, idx) => {
        setTimeout(() => {
          piece.velScaleY = -7.8;
          piece.hopVelY = 2.6;
          piece.petExcitement = 1.0;
          this.spawnBurst(piece.pos, 4);
        }, idx * 75);
      });
      this.showToast(`✨ COZY PERFECT FIT! All ${this.pieces.length} buddies tucked in!`, 4.5);
    }

    this.emitHud();
  }

  private spawnBurst(worldOrigin: THREE.Vector3, count: number) {
    const emojis = THEME_META[this.theme].particleEmoji;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'fx-pop';
      el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      this.fxLayer.appendChild(el);
      this.particles.push({
        el,
        worldPos: worldOrigin
          .clone()
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.55, (Math.random() - 0.5) * 0.9)),
        vx: (Math.random() - 0.5) * 0.85,
        vy: 1.15 + Math.random() * 0.8,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.45,
      });
    }
  }

  private showToast(msg: string, duration = 2.5) {
    this.toastText = msg;
    this.toastTimer = duration;
    this.emitHud();
  }

  private update(dt: number) {
    const t = this.clock.elapsedTime;

    // Animate sunlit studio ambiance (tea steam, floating golden motes, leaf shadow sway, water ripples)
    this.roomDecor.update(t);
    this.leafShadowMesh.position.x = Math.sin(t * 0.55) * 0.16;
    this.leafShadowMesh.position.z = Math.cos(t * 0.42) * 0.12;
    for (const fn of this.obstacleUpdaters) fn(t);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = '';
        this.emitHud();
      }
    }

    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      const pulse = 0.56 + 0.26 * Math.sin(t * 7.5);
      this.hintGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = pulse;
        }
      });
      if (this.hintTimer <= 0) {
        this.clearGroup(this.hintGroup);
      }
    }

    this.warningTex.offset.x = (t * 0.45) % 1;

    for (const p of this.pieces) {
      const isDragged = p === this.draggedPiece;

      const followRate = isDragged ? 22 : 14;
      const alpha = 1 - Math.exp(-followRate * dt);
      p.pos.x += (p.targetPos.x - p.pos.x) * alpha;
      p.pos.z += (p.targetPos.z - p.pos.z) * alpha;

      // Playful hop physics on petting/win!
      if (p.hopY > 0 || p.hopVelY > 0) {
        p.hopY += p.hopVelY * dt;
        p.hopVelY -= 19.5 * dt;
        if (p.hopY <= 0) {
          p.hopY = 0;
          p.hopVelY = 0;
          p.velScaleY = Math.min(p.velScaleY, -5.2);
        }
      }

      // Spin-hop flourish decay
      let spinOffset = 0;
      if (p.spinBoost > 0.01) {
        const step = p.spinBoost * (1 - Math.exp(-9 * dt));
        p.spinBoost -= step;
        spinOffset = p.spinBoost;
      } else {
        p.spinBoost = 0;
      }

      const desiredLift = isDragged
        ? 0.64
        : this.hoveredPiece === p && !p.placedCells && !this.petMode
        ? 0.14
        : 0;
      p.liftY += (desiredLift - p.liftY) * (1 - Math.exp(-16 * dt));

      const targetYaw = -p.rot * (Math.PI / 2);
      let diff = targetYaw - p.curYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.curYaw += diff * (1 - Math.exp(-18 * dt));

      // Juicy jelly harmonic spring
      const restScaleY = isDragged ? 1.12 : 1.0;
      const force = (restScaleY - p.scaleY) * 195 - p.velScaleY * 12.0;
      p.velScaleY += force * dt;
      p.scaleY += p.velScaleY * dt;
      p.scaleY = Math.max(0.52, Math.min(1.48, p.scaleY));

      const breathe = 1 + Math.sin(t * 2.5 + p.breatheOffset) * (0.02 + p.petExcitement * 0.025);
      const sy = p.scaleY * breathe;
      const sxz = 1 / Math.sqrt(Math.max(0.52, sy));

      let shakeX = 0;
      if (p.shakeTimer > 0) {
        p.shakeTimer = Math.max(0, p.shakeTimer - dt);
        shakeX = Math.sin(p.shakeTimer * 52) * 0.14 * (p.shakeTimer / 0.35);
      }

      p.tiltX *= Math.exp(-10 * dt);
      p.tiltZ *= Math.exp(-10 * dt);
      p.petExcitement = Math.max(0, p.petExcitement - dt * 0.72);

      // Live eye-tracking toward pointer cursor!
      const dxW = this.pointerWorld.x - p.pos.x;
      const dzW = this.pointerWorld.z - p.pos.z;
      const cosY = Math.cos(-p.curYaw);
      const sinY = Math.sin(-p.curYaw);
      const localLookX = dxW * cosY - dzW * sinY;
      const localLookZ = dxW * sinY + dzW * cosY;
      p.visual.updateEyeLook(localLookX, localLookZ);
      p.visual.updateLife(t + p.breatheOffset, p.petExcitement, p.liftY + p.hopY);

      p.visual.root.position.set(p.pos.x + shakeX, p.pos.y + p.liftY + p.hopY, p.pos.z);
      p.visual.root.rotation.set(p.tiltX, p.curYaw + spinOffset, p.tiltZ);
      p.visual.root.scale.set(sxz, sy, sxz);
    }

    // Update 2D floating emoji particles
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.el.remove();
        this.particles.splice(i, 1);
        continue;
      }
      pt.worldPos.x += pt.vx * dt;
      pt.worldPos.y += pt.vy * dt;
      pt.vy *= Math.exp(-2.2 * dt);
      const proj = pt.worldPos.clone().project(this.camera);
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      const fade = 1 - pt.life / pt.maxLife;
      const sc = 0.72 + Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.55;
      pt.el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%) scale(${sc.toFixed(2)})`;
      pt.el.style.opacity = fade.toFixed(2);
    }
  }

  private getPointerWorld(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.dragPlane, hit) ? hit : null;
  }

  private pickPiece(clientX: number, clientY: number): PieceEntity | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.pieceGroup.children, true);
    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur) {
        const id = cur.userData?.pieceId as string | undefined;
        if (id) {
          const found = this.pieces.find((p) => p.bp.id === id);
          if (found) return found;
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  private beginDrag(piece: PieceEntity, world: THREE.Vector3, pointerId: number) {
    const el = this.renderer.domElement;
    try {
      el.setPointerCapture(pointerId);
    } catch {}
    if (piece.placedCells) {
      this.unplacePiece(piece);
      this.solved = false;
    }
    this.draggedPiece = piece;
    this.dragOffset.set(piece.pos.x - world.x, 0, piece.pos.z - world.z);
    this.lastDragWorld.copy(world);
    piece.velScaleY = 5.2;
    piece.visual.setOutlined(true);
    piece.visual.setExpression('grabbed');
    audio.playPickup();
    this.evaluateDragPreview(piece);
    this.emitHud();
  }

  private bindInput() {
    const el = this.renderer.domElement;

    window.addEventListener('resize', () => this.onResize());
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.onResize());
      ro.observe(this.container);
    }

    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        e.preventDefault();
        this.rotateActivePiece();
        return;
      }
      if (e.button !== 0) return;

      this.stopAutoPack();
      const world = this.getPointerWorld(e.clientX, e.clientY);
      if (world) {
        this.lastPointerWorld.copy(this.pointerWorld);
        this.pointerWorld.copy(world);
      }

      const piece = this.pickPiece(e.clientX, e.clientY);

      // In dedicated Pet Brush mode, sweeping or clicking pets everything without lifting!
      if (this.petMode) {
        this.isPetSweeping = true;
        if (piece) this.pokeBuddy(piece, false);
        return;
      }

      if (!piece || !world) return;

      this.pointerDownPos.set(e.clientX, e.clientY);
      this.pointerDownTime = performance.now();

      // If buddy is ALREADY snugly placed in the grid:
      // Short click = super cute belly squish poke! Drag > 8px = lift it back out!
      if (piece.placedCells) {
        this.pendingPlacedDrag = {
          piece,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startTime: performance.now(),
        };
        return;
      }

      this.beginDrag(piece, world, e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      const world = this.getPointerWorld(e.clientX, e.clientY);
      if (world) {
        this.lastPointerWorld.copy(this.pointerWorld);
        this.pointerWorld.copy(world);
      }

      // Check if a pending placed-piece click turned into a deliberate drag!
      if (this.pendingPlacedDrag && world) {
        const d = Math.hypot(
          e.clientX - this.pendingPlacedDrag.startX,
          e.clientY - this.pendingPlacedDrag.startY
        );
        if (d > 8) {
          const { piece, pointerId } = this.pendingPlacedDrag;
          this.pendingPlacedDrag = null;
          this.beginDrag(piece, world, pointerId);
        } else {
          return;
        }
      }

      if (this.draggedPiece && world) {
        const dx = world.x - this.lastDragWorld.x;
        const dz = world.z - this.lastDragWorld.z;
        this.lastDragWorld.copy(world);

        this.draggedPiece.targetPos.set(
          Math.max(-6.8, Math.min(6.8, world.x + this.dragOffset.x)),
          0.08,
          Math.max(-5.2, Math.min(5.2, world.z + this.dragOffset.z))
        );
        this.draggedPiece.tiltZ = Math.max(-0.24, Math.min(0.24, -dx * 0.7));
        this.draggedPiece.tiltX = Math.max(-0.24, Math.min(0.24, dz * 0.7));
        this.evaluateDragPreview(this.draggedPiece);
        return;
      }

      // Hover white sticker outline + gentle mouse-brush jelly jiggle!
      const hovered = this.pickPiece(e.clientX, e.clientY);
      if (hovered !== this.hoveredPiece) {
        if (this.hoveredPiece) this.hoveredPiece.visual.setOutlined(false);
        this.hoveredPiece = hovered;
        if (this.hoveredPiece) {
          this.hoveredPiece.visual.setOutlined(!this.petMode);
          // Delicate jelly brush jiggle whenever mouse enters any buddy!
          this.pokeBuddy(this.hoveredPiece, true);
        }
        el.style.cursor = this.petMode
          ? 'pointer'
          : this.hoveredPiece
          ? 'grab'
          : 'default';
      } else if (this.isPetSweeping && hovered) {
        this.pokeBuddy(hovered, true);
      }
    });

    const releaseDrag = (e: PointerEvent) => {
      this.isPetSweeping = false;

      // Short click on a placed buddy -> adorable belly squish pat (stays in grid!)
      if (this.pendingPlacedDrag) {
        const { piece } = this.pendingPlacedDrag;
        this.pendingPlacedDrag = null;
        this.pokeBuddy(piece, false);
        return;
      }

      const p = this.draggedPiece;
      if (!p) return;
      this.draggedPiece = null;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {}

      const distMoved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      const elapsed = performance.now() - this.pointerDownTime;

      if (this.dragValidSnap) {
        this.placePiece(p, this.dragValidSnap.cells, this.dragValidSnap.snapX, this.dragValidSnap.snapZ);
      } else if (this.dragOverGridInvalid) {
        p.visual.setWarning(true);
        p.visual.setExpression('angry');
        p.shakeTimer = 0.35;
        p.velScaleY = -7.2;
        p.targetPos.copy(p.homePos);
        audio.playBumpError();
        setTimeout(() => {
          if (this.draggedPiece !== p) {
            p.visual.setWarning(false);
            p.visual.setExpression(p.placedCells ? 'happy' : 'idle');
          }
        }, 420);
      } else {
        if (distMoved < 8 && elapsed < 220) {
          p.rot = (p.rot + 1) % 4;
          p.velScaleY = -6.0;
          p.petExcitement = 0.7;
          audio.playRotate();
        } else {
          p.velScaleY = -4.2;
        }
        p.visual.setWarning(false);
        p.visual.setExpression('idle');
      }

      this.dragValidSnap = null;
      this.dragOverGridInvalid = false;
      this.refreshGridHighlights(null, false);
      if (this.hoveredPiece !== p) p.visual.setOutlined(false);
      this.emitHud();
    };

    el.addEventListener('pointerup', releaseDrag);
    el.addEventListener('pointercancel', releaseDrag);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener(
      'wheel',
      (e) => {
        if (this.draggedPiece || (this.hoveredPiece && !this.hoveredPiece.placedCells)) {
          e.preventDefault();
          this.rotateActivePiece();
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'KeyR' || e.code === 'Space') {
        e.preventDefault();
        this.rotateActivePiece();
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        this.triggerHint();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        this.setPetMode(!this.petMode);
      }
    });
  }

  public onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;

    const lvl = LEVELS[this.levelIndex];
    const portrait = this.viralMode || aspect < 0.85;
    const spanX = portrait ? lvl.cols + 2.8 : lvl.cols + 7.4;
    const spanZ = portrait ? lvl.rows + 7.2 : lvl.rows + 4.8;

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distV = spanZ / (2 * Math.tan(vFovRad / 2));
    const distH = spanX / (2 * Math.tan(vFovRad / 2) * Math.max(0.42, aspect));
    const camDist = Math.max(distV, distH) * 1.1;

    this.camera.position.set(0, camDist, camDist * 0.16);
    this.camera.lookAt(0, 0, portrait ? 0.05 : 0.12);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearGroup(g: THREE.Group) {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private emitHud() {
    const lvl = LEVELS[this.levelIndex];
    const totalCells = lvl.cols * lvl.rows - lvl.blocked.length;
    this.onHud({
      theme: this.theme,
      levelIndex: this.levelIndex,
      totalLevels: LEVELS.length,
      levelTitle: lvl.title,
      levelSubtitle: lvl.subtitle,
      placedCount: this.pieces.filter((p) => p.placedCells !== null).length,
      totalPieces: this.pieces.length,
      filledCells: this.occupied.size,
      totalCells,
      moves: this.moves,
      solved: this.solved,
      muted: audio.muted,
      viralMode: this.viralMode,
      petMode: this.petMode,
      customTarget: this.customTarget,
      customStyle: this.customStyle,
      customPose: this.customPose,
      customScale: this.customScale,
      customModelName: this.activeCustomName,
      piecesList: this.pieces.map((p) => ({
        id: p.bp.id,
        label: p.bp.label,
        cells: p.baseCells.length,
        customName: p.customName,
      })),
      toastText: this.toastText,
    });
  }
}
