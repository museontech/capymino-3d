import * as THREE from 'three';
import { audio } from './audio';
import { buildCreatureVisual, CELL_SIZE, CreatureVisual } from './creatureBuilder';
import { LEVELS } from './levels';
import { buildGridObstacle, buildRoomDecor } from './roomProps';
import {
  createChevronRugTexture,
  createGridCellTexture,
  createSunbeamOverlayTexture,
  createWarningStripesTexture,
  createWoodFloorTexture,
} from './textures';
import {
  AnimalTheme,
  CellCoord,
  HudSnapshot,
  PieceBlueprint,
  THEME_META,
} from './types';

interface PieceEntity {
  bp: PieceBlueprint;
  /** Normalized cells relative to min(c), min(r) */
  baseCells: CellCoord[];
  /** Solution grid origin for cell[0] at rot=0 */
  solutionOrigin: CellCoord;
  visual: CreatureVisual;
  /** Current 90-deg clockwise rotation step (0..3) */
  rot: number;
  /** Smooth animated yaw angle */
  curYaw: number;
  /** Target rest position in world space */
  targetPos: THREE.Vector3;
  /** Current position */
  pos: THREE.Vector3;
  /** Home tray position (recomputed on resize/viral toggle) */
  homePos: THREE.Vector3;
  /** Grid cells currently occupied if placed */
  placedCells: CellCoord[] | null;
  /** Spring physics state for juicy jelly squash & stretch */
  scaleY: number;
  velScaleY: number;
  liftY: number;
  tiltX: number;
  tiltZ: number;
  shakeTimer: number;
  breatheOffset: number;
  isBabyHero: boolean;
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
  private rugMesh!: THREE.Mesh;
  private gridCellMeshes = new Map<string, THREE.Mesh>();

  private warningTex: THREE.CanvasTexture;
  private cellIdleTex: THREE.CanvasTexture;
  private cellValidTex: THREE.CanvasTexture;
  private cellInvalidTex: THREE.CanvasTexture;
  private cellPlacedTex: THREE.CanvasTexture;

  public theme: AnimalTheme = 'capybara';
  public levelIndex = 0;
  public viralMode = false;

  private pieces: PieceEntity[] = [];
  private occupied = new Map<string, string>(); // "c,r" -> pieceId
  private blockedSet = new Set<string>();
  private gridOriginX = 0;
  private gridOriginZ = 0;

  private customModel: THREE.Object3D | null = null;
  private customModelName: string | null = null;

  // Dragging & pointer state
  private raycaster = new THREE.Raycaster();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.25);
  private pointerNDC = new THREE.Vector2();
  private hoveredPiece: PieceEntity | null = null;
  private draggedPiece: PieceEntity | null = null;
  private dragOffset = new THREE.Vector3();
  private pointerDownPos = new THREE.Vector2();
  private pointerDownTime = 0;
  private lastDragWorld = new THREE.Vector3();
  private dragValidSnap: { cells: CellCoord[]; snapX: number; snapZ: number } | null = null;
  private dragOverGridInvalid = false;

  // Game progress & effects
  private moves = 0;
  private solved = false;
  private winWaveTimer = 0;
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
    this.camera.position.set(0, 14.5, 2.5);
    this.camera.lookAt(0, 0, 0.15);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.container.appendChild(this.renderer.domElement);

    this.warningTex = createWarningStripesTexture();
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
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0xd8a47f, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d4, 1.35);
    sun.position.set(6.5, 13.5, 5.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 30;
    const d = 8.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xdceeff, 0.35);
    fill.position.set(-7, 8, -5);
    this.scene.add(fill);

    // Sunlit honey-oak wooden floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 20),
      new THREE.MeshStandardMaterial({
        map: createWoodFloorTexture(),
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Diagonal golden afternoon sunbeams across floor & rug (Catomino signature!)
    const sunbeam = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 16),
      new THREE.MeshBasicMaterial({
        map: createSunbeamOverlayTexture(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sunbeam.rotation.x = -Math.PI / 2;
    sunbeam.position.set(0.4, 0.08, -0.2);
    this.scene.add(sunbeam);

    // Cozy studio corner props
    this.scene.add(buildRoomDecor());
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
    // Rebuild current level visuals while preserving placement state cleanly
    this.loadLevel(this.levelIndex);
    this.showToast(`Switched to ${THEME_META[theme].emoji} ${THEME_META[theme].shortLabel}!`, 2.2);
  }

  public setViralMode(enabled: boolean) {
    this.viralMode = enabled;
    this.recomputeHomePositions(true);
    this.onResize();
    this.emitHud();
  }

  public setCustomCreatureModel(model: THREE.Object3D | null, name: string | null) {
    this.customModel = model;
    this.customModelName = name;
    for (const p of this.pieces) {
      if (p.isBabyHero) {
        p.visual.setCustomModel(model);
        p.velScaleY = -5.5;
        this.spawnBurst(p.pos, 5);
      }
    }
    audio.playSnap(4);
    this.showToast(
      model && name ? `✨ Dropped custom 3D "${name}" onto the hero buddy!` : 'Restored default buddies!',
      2.8
    );
    this.emitHud();
  }

  public loadLevel(index: number) {
    this.stopAutoPack();
    this.levelIndex = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    const lvl = LEVELS[this.levelIndex];

    this.clearGroup(this.boardGroup);
    this.clearGroup(this.pieceGroup);
    this.clearGroup(this.hintGroup);
    this.gridCellMeshes.clear();
    this.occupied.clear();
    this.blockedSet.clear();
    this.pieces = [];
    this.draggedPiece = null;
    this.hoveredPiece = null;
    this.moves = 0;
    this.solved = false;
    this.winWaveTimer = 0;
    this.hintTimer = 0;

    lvl.blocked.forEach(([c, r]) => this.blockedSet.add(`${c},${r}`));

    this.gridOriginX = -((lvl.cols - 1) * CELL_SIZE) / 2;
    this.gridOriginZ = -((lvl.rows - 1) * CELL_SIZE) / 2;

    // 1. Pastel Chevron Woven Rug under the grid
    const meta = THEME_META[this.theme];
    const rugW = lvl.cols * CELL_SIZE + 2.6;
    const rugH = lvl.rows * CELL_SIZE + 1.15;
    const rugGeo = new THREE.BoxGeometry(rugW, 0.06, rugH);
    const rugTex = createChevronRugTexture(meta.rugBase, meta.rugStripe, meta.rugBorder);
    const rugMat = new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.88,
    });
    const sideMat = new THREE.MeshStandardMaterial({ color: meta.rugBorder, roughness: 0.9 });
    this.rugMesh = new THREE.Mesh(rugGeo, [sideMat, sideMat, rugMat, sideMat, sideMat, sideMat]);
    this.rugMesh.position.set(0, 0.03, 0);
    this.rugMesh.receiveShadow = true;
    this.rugMesh.castShadow = true;
    this.boardGroup.add(this.rugMesh);

    // 2. Crisp white rounded-square grid tiles + decorative blocked obstacles
    const cellGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.96, CELL_SIZE * 0.96);
    for (let r = 0; r < lvl.rows; r++) {
      for (let c = 0; c < lvl.cols; c++) {
        const wx = this.gridOriginX + c * CELL_SIZE;
        const wz = this.gridOriginZ + r * CELL_SIZE;
        if (this.blockedSet.has(`${c},${r}`)) {
          if (lvl.obstacleStyle && lvl.obstacleStyle !== 'none') {
            const obs = buildGridObstacle(lvl.obstacleStyle, this.theme);
            obs.position.set(wx, 0.06, wz);
            this.boardGroup.add(obs);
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
        tile.position.set(wx, 0.068, wz);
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
      const visual = buildCreatureVisual(baseCells, this.theme, bp.variantIndex, this.warningTex);
      const isBabyHero = bp.solutionCells.length === 1;
      if (isBabyHero && this.customModel) {
        visual.setCustomModel(this.customModel);
      }

      // Tag all meshes with pieceId for instant raycasting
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
        isBabyHero,
      };
      this.pieces.push(entity);
    }

    this.recomputeHomePositions(false);
    // Start each piece at its home tray slot with a playful spawn pop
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
      // Arrange pieces neatly in top & bottom rows above/below the rug for tight 9:16 framing!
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
        p.homePos.set(x, 0.06, z);
        if (moveUnplaced && !p.placedCells && this.draggedPiece !== p) {
          p.targetPos.copy(p.homePos);
        }
      });
    } else {
      // Cozy landscape framing: spread around left / right / top / bottom wings of the rug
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
          z = -(halfH + 1.18);
        } else {
          x = traySlot * 1.45;
          z = halfH + 1.2;
        }
        p.homePos.set(x, 0.06, z);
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

  /** Show a glowing golden ghost hint for 1 unplaced piece! */
  public triggerHint() {
    if (this.solved) return;
    const candidate = this.pieces.find((p) => !p.placedCells);
    if (!candidate) return;

    this.clearGroup(this.hintGroup);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(CELL_SIZE * 0.88, CELL_SIZE * 0.88);
    for (const [c, r] of candidate.bp.solutionCells) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(this.gridOriginX + c * CELL_SIZE, 0.09, this.gridOriginZ + r * CELL_SIZE);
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
    audio.playSquishPat();
    this.showToast(`💡 Hint: Try fitting "${candidate.bp.label}" into the golden glow!`, 2.8);
  }

  /**
   * Smoothly auto-packs remaining pieces one-by-one with jelly plops!
   * Super helpful for shooting ultra-clean satisfying puzzle clears in 9:16!
   */
  public toggleAutoPack() {
    if (this.autoPackTimer !== null) {
      this.stopAutoPack();
      return;
    }
    if (this.solved) {
      this.resetLevel();
    }
    const step = () => {
      // Find a piece not in its exact solution slot (prefer unplaced first)
      const unplaced = this.pieces.find((p) => !p.placedCells);
      if (!unplaced) {
        // If pieces are placed in a dead-end arrangement, reset first cleanly
        if (!this.solved) {
          this.resetLevel();
          this.autoPackTimer = window.setTimeout(step, 380);
        } else {
          this.stopAutoPack();
        }
        return;
      }

      // Check if its solution cells are currently blocked by another misplaced piece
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

  /** Rotate a local offset (dx, dz) clockwise by `rot` 90-degree steps */
  private rotateOffset(dx: number, dz: number, rot: number): [number, number] {
    const r = ((rot % 4) + 4) % 4;
    if (r === 0) return [dx, dz];
    if (r === 1) return [-dz, dx];
    if (r === 2) return [-dx, -dz];
    return [dz, -dx];
  }

  /** Compute exact snapped cells & world position given cell[0]'s target grid coord */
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

    // Where cell 0 currently hovers in continuous grid space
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
    p.targetPos.set(snapX, 0.06, snapZ);
    p.velScaleY = -8.5; // Big satisfying jelly plop!
    p.visual.setWarning(false);
    p.visual.setExpression('happy');
    this.moves++;

    // Sympathetic neighbor jelly squish!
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
        other.velScaleY = -4.2;
      }
    }

    const placedCount = this.pieces.filter((x) => x.placedCells !== null).length;
    audio.playSnap(placedCount);
    this.spawnBurst(p.targetPos, 4);
    this.refreshGridHighlights(null, false);

    // Check full grid victory!
    const lvl = LEVELS[this.levelIndex];
    const totalNeeded = lvl.cols * lvl.rows - lvl.blocked.length;
    if (this.occupied.size >= totalNeeded) {
      this.solved = true;
      this.winWaveTimer = 2.4;
      this.clearGroup(this.hintGroup);
      audio.playWinChime();
      this.pieces.forEach((piece, idx) => {
        setTimeout(() => {
          piece.velScaleY = -7.5;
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
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.5, (Math.random() - 0.5) * 0.9)),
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

    // Scroll warning stripes subtly while invalid
    this.warningTex.offset.x = (t * 0.45) % 1;

    // Update every creature's jelly spring physics & breathing!
    for (const p of this.pieces) {
      const isDragged = p === this.draggedPiece;

      // Smooth horizontal follow
      const followRate = isDragged ? 22 : 14;
      const alpha = 1 - Math.exp(-followRate * dt);
      p.pos.x += (p.targetPos.x - p.pos.x) * alpha;
      p.pos.z += (p.targetPos.z - p.pos.z) * alpha;

      // Smooth vertical lift when picked up
      const desiredLift = isDragged ? 0.62 : this.hoveredPiece === p && !p.placedCells ? 0.12 : 0;
      p.liftY += (desiredLift - p.liftY) * (1 - Math.exp(-16 * dt));

      // Shortest-angle elastic rotation interpolation
      const targetYaw = -p.rot * (Math.PI / 2);
      let diff = targetYaw - p.curYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.curYaw += diff * (1 - Math.exp(-18 * dt));

      // Damped harmonic spring for juicy jelly squash & stretch!
      const restScaleY = isDragged ? 1.12 : 1.0;
      const k = 190;
      const damping = 12.5;
      const force = (restScaleY - p.scaleY) * k - p.velScaleY * damping;
      p.velScaleY += force * dt;
      p.scaleY += p.velScaleY * dt;
      p.scaleY = Math.max(0.55, Math.min(1.45, p.scaleY));

      // Volume-preserving horizontal bulge when squashed vertically!
      const breathe = 1 + Math.sin(t * 2.4 + p.breatheOffset) * 0.018;
      const sy = p.scaleY * breathe;
      const sxz = 1 / Math.sqrt(Math.max(0.55, sy));

      // Shake offset on bump error
      let shakeX = 0;
      if (p.shakeTimer > 0) {
        p.shakeTimer = Math.max(0, p.shakeTimer - dt);
        shakeX = Math.sin(p.shakeTimer * 52) * 0.14 * (p.shakeTimer / 0.35);
      }

      // Soft drag velocity lean
      p.tiltX *= Math.exp(-12 * dt);
      p.tiltZ *= Math.exp(-12 * dt);

      p.visual.root.position.set(p.pos.x + shakeX, p.pos.y + p.liftY, p.pos.z);
      p.visual.root.rotation.set(p.tiltX, p.curYaw, p.tiltZ);
      p.visual.root.scale.set(sxz, sy, sxz);
    }

    if (this.winWaveTimer > 0) {
      this.winWaveTimer = Math.max(0, this.winWaveTimer - dt);
    }

    // Update 2D emoji particles projected from 3D world positions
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
      const sc = 0.7 + Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.55;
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
      const id = h.object.userData?.pieceId as string | undefined;
      if (id) {
        const found = this.pieces.find((p) => p.bp.id === id);
        if (found) return found;
      }
    }
    return null;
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
      const piece = this.pickPiece(e.clientX, e.clientY);
      if (!piece) return;

      el.setPointerCapture(e.pointerId);
      this.pointerDownPos.set(e.clientX, e.clientY);
      this.pointerDownTime = performance.now();

      const world = this.getPointerWorld(e.clientX, e.clientY);
      if (!world) return;

      // Lift piece off grid if it was placed
      const wasPlaced = piece.placedCells !== null;
      if (wasPlaced) {
        this.unplacePiece(piece);
        this.solved = false;
      }

      this.draggedPiece = piece;
      this.dragOffset.set(piece.pos.x - world.x, 0, piece.pos.z - world.z);
      this.lastDragWorld.copy(world);
      piece.velScaleY = 5.0; // Springy stretch upward on grab!
      piece.visual.setOutlined(true);
      piece.visual.setExpression('grabbed');
      audio.playPickup();
      this.evaluateDragPreview(piece);
      this.emitHud();
    });

    el.addEventListener('pointermove', (e) => {
      if (this.draggedPiece) {
        const world = this.getPointerWorld(e.clientX, e.clientY);
        if (!world) return;
        const dx = world.x - this.lastDragWorld.x;
        const dz = world.z - this.lastDragWorld.z;
        this.lastDragWorld.copy(world);

        this.draggedPiece.targetPos.set(
          Math.max(-6.8, Math.min(6.8, world.x + this.dragOffset.x)),
          0.06,
          Math.max(-5.2, Math.min(5.2, world.z + this.dragOffset.z))
        );
        // Cute soft jelly velocity tilt
        this.draggedPiece.tiltZ = Math.max(-0.22, Math.min(0.22, -dx * 0.65));
        this.draggedPiece.tiltX = Math.max(-0.22, Math.min(0.22, dz * 0.65));
        this.evaluateDragPreview(this.draggedPiece);
        return;
      }

      // Hover white sticker outline
      const hovered = this.pickPiece(e.clientX, e.clientY);
      if (hovered !== this.hoveredPiece) {
        if (this.hoveredPiece) this.hoveredPiece.visual.setOutlined(false);
        this.hoveredPiece = hovered;
        if (this.hoveredPiece) this.hoveredPiece.visual.setOutlined(true);
        el.style.cursor = this.hoveredPiece ? 'grab' : 'default';
      }
    });

    const releaseDrag = (e: PointerEvent) => {
      const p = this.draggedPiece;
      if (!p) return;
      this.draggedPiece = null;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }

      const distMoved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      const elapsed = performance.now() - this.pointerDownTime;

      if (this.dragValidSnap) {
        this.placePiece(p, this.dragValidSnap.cells, this.dragValidSnap.snapX, this.dragValidSnap.snapZ);
        if (distMoved < 8 && elapsed < 240) {
          // Gentle pat on an already-fitting piece!
          audio.playSquishPat();
        }
      } else if (this.dragOverGridInvalid) {
        // Invalid overlap collision! Red/black flash + funny boing + return to tray
        p.visual.setWarning(true);
        p.visual.setExpression('angry');
        p.shakeTimer = 0.35;
        p.velScaleY = -7.0;
        p.targetPos.copy(p.homePos);
        audio.playBumpError();
        setTimeout(() => {
          if (this.draggedPiece !== p) {
            p.visual.setWarning(false);
            p.visual.setExpression(p.placedCells ? 'happy' : 'idle');
          }
        }, 420);
      } else {
        // Dropped freely in the tray (or quick click-to-rotate outside grid!)
        if (distMoved < 8 && elapsed < 220) {
          p.rot = (p.rot + 1) % 4;
          p.velScaleY = -5.5;
          audio.playRotate();
        } else {
          p.velScaleY = -4.0;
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
      }
    });
  }

  public onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;

    // Fit full sunlit mat + unplaced creature trays comfortably in BOTH Landscape and 9:16 Portrait!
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
      customModelName: this.customModelName,
      toastText: this.toastText,
    });
  }
}
