import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SpeciesSpec, ViewMode } from '../types/dino';
import { createHumanScaleFigure } from './boneGeometry';
import { buildSkeleton, type BuiltSkeleton } from './skeletonBuilder';

export interface SceneCallbacks {
  onBoneSelect: (boneId: string | null) => void;
  onBoneHover: (boneId: string | null, clientX: number, clientY: number) => void;
}

export class DinoScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private currentSkeleton: BuiltSkeleton | null = null;
  private currentSpecies: SpeciesSpec | null = null;
  private humanFigure: THREE.Group;
  private humanMat: THREE.MeshStandardMaterial;
  private floorMesh: THREE.Mesh;
  private floorMat: THREE.ShadowMaterial;
  private gridHelper: THREE.GridHelper | null = null;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;

  private hoveredBoneId: string | null = null;
  private selectedBoneId: string | null = null;
  private viewMode: ViewMode = 'all';

  private pointerDownPos = { x: 0, y: 0 };
  private animFrameId = 0;
  private resizeObserver: ResizeObserver;
  private colorSchemeQuery: MediaQueryList;
  private themeMode: 'system' | 'light' | 'dark' = 'system';

  private camTargetGoal: THREE.Vector3 | null = null;
  private camPosGoal: THREE.Vector3 | null = null;
  private paused = false;
  private needsFitOnResume = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    this.camera.position.set(0, 5.5, 24);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 65;

    // Cancel auto-camera lerp if user manually moves camera
    this.controls.addEventListener('start', () => {
      this.camTargetGoal = null;
      this.camPosGoal = null;
    });

    // Museum lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x1e293b, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6e8, 2.15);
    this.keyLight.position.set(14, 24, 18);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    this.keyLight.shadow.camera.left = -24;
    this.keyLight.shadow.camera.right = 24;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -12;
    this.keyLight.shadow.bias = -0.0006;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 0.75);
    rimLight.position.set(-16, 12, -16);
    this.scene.add(rimLight);

    // Shadow-catching floor
    const floorGeo = new THREE.PlaneGeometry(120, 120);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMat = new THREE.ShadowMaterial({ opacity: 0.28 });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // 1.8m human scale silhouette
    this.humanMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.7,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
    });
    this.humanFigure = createHumanScaleFigure(this.humanMat);
    this.scene.add(this.humanFigure);

    // Theme synchronization
    this.colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    this.colorSchemeQuery.addEventListener('change', this.applyThemeColors);
    this.applyThemeColors();

    // Pointer interaction
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public setThemeMode(mode: 'system' | 'light' | 'dark'): void {
    this.themeMode = mode;
    this.applyThemeColors();
  }

  private isDarkActive(): boolean {
    if (this.themeMode === 'dark') return true;
    if (this.themeMode === 'light') return false;
    return this.colorSchemeQuery.matches;
  }

  private applyThemeColors = (): void => {
    const dark = this.isDarkActive();
    const bgColor = dark ? 0x0b1019 : 0xf4f1ea;
    this.scene.background = new THREE.Color(bgColor);
    this.scene.fog = new THREE.FogExp2(bgColor, 0.0085);

    this.hemiLight.intensity = dark ? 0.85 : 1.1;
    this.hemiLight.groundColor.setHex(dark ? 0x162032 : 0xd6cfc2);
    this.floorMat.opacity = dark ? 0.45 : 0.2;
    this.humanMat.color.setHex(dark ? 0x94a3b8 : 0x475569);

    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      this.gridHelper.dispose();
    }
    const gridMain = dark ? 0x263248 : 0xcfc7b8;
    const gridSub = dark ? 0x161e2e : 0xe3ddd0;
    this.gridHelper = new THREE.GridHelper(60, 60, gridMain, gridSub);
    this.gridHelper.position.y = 0.004;
    this.scene.add(this.gridHelper);
  };

  public loadSpecies(species: SpeciesSpec): void {
    if (this.currentSkeleton) {
      this.scene.remove(this.currentSkeleton.root);
      this.currentSkeleton.dispose();
      this.currentSkeleton = null;
    }

    this.currentSpecies = species;
    this.hoveredBoneId = null;
    this.selectedBoneId = null;

    const built = buildSkeleton(species);
    this.currentSkeleton = built;
    built.setViewMode(this.viewMode);
    this.scene.add(built.root);

    // Position 1.8m human scale figure cleanly clear of the skeleton's torso/limbs
    const spanX = built.bounds.max.x - built.bounds.min.x;
    if (spanX > 20) {
      // For giant sauropods, stand beneath the raised neck for unmistakable scale contrast
      this.humanFigure.position.set(built.bounds.max.x * 0.48, 0, Math.max(2.4, built.bounds.max.z + 1.35));
    } else {
      // For medium/small dinosaurs, stand cleanly to the front-right clear of the skeleton
      this.humanFigure.position.set(built.bounds.max.x + Math.max(0.85, spanX * 0.1), 0, Math.max(0.35, built.bounds.max.z * 0.4));
    }

    if (this.paused || this.container.clientWidth === 0 || this.container.clientHeight === 0) {
      this.needsFitOnResume = true;
    } else {
      this.resetCamera(true);
      this.needsFitOnResume = false;
    }
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = 0;
      this.onPointerLeave();
      return;
    }
    this.handleResize();
    if (this.needsFitOnResume && this.container.clientWidth > 0 && this.container.clientHeight > 0) {
      this.resetCamera(true);
      this.needsFitOnResume = false;
    }
    this.renderer.render(this.scene, this.camera);
    if (!this.animFrameId) {
      this.animate();
    }
  }

  public setViewMode(mode: ViewMode): void {
    this.viewMode = mode;
    this.currentSkeleton?.setViewMode(mode);
  }

  public setShowHumanScale(show: boolean): void {
    this.humanFigure.visible = show;
  }

  public selectBone(boneId: string | null, focusCamera = false): void {
    this.selectedBoneId = boneId;
    this.currentSkeleton?.setHighlight(this.hoveredBoneId, this.selectedBoneId);

    if (focusCamera && boneId && this.currentSkeleton) {
      const targetCenter = this.currentSkeleton.boneCenters.get(boneId);
      if (targetCenter) {
        const meshes = this.currentSkeleton.boneMeshes.get(boneId) ?? [];
        const box = new THREE.Box3();
        for (const m of meshes) box.expandByObject(m);
        const size = new THREE.Vector3();
        box.getSize(size);
        const span = Math.max(2.4, size.length() * 1.45);

        this.camTargetGoal = targetCenter.clone();
        const dir = this.camera.position.clone().sub(this.controls.target);
        if (dir.lengthSq() < 0.01) dir.set(0.2, 0.25, 1);
        dir.normalize();
        this.camPosGoal = targetCenter.clone().addScaledVector(dir, Math.min(18, span * 1.35));
      }
    }
  }

  private computeFitDistance(size: THREE.Vector3, padding = 1.18): number {
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const halfTanV = Math.tan(vFov / 2);
    const halfTanH = halfTanV * Math.max(0.45, this.camera.aspect);
    const distY = ((size.y * 0.5) / halfTanV) * padding;
    const distX = ((size.x * 0.5) / halfTanH) * padding;
    return Math.max(distX, distY, 6);
  }

  private getFitBounds(): { center: THREE.Vector3; size: THREE.Vector3; box: THREE.Box3 } {
    const box = this.currentSkeleton!.bounds.clone();
    if (this.humanFigure.visible) {
      box.expandByObject(this.humanFigure);
    }
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    return { center, size, box };
  }

  public setCameraPreset(preset: 'profile' | 'three-quarter' | 'front' | 'top'): void {
    if (!this.currentSkeleton) return;
    const { center, size, box } = this.getFitBounds();
    const pad = preset === 'front' ? 1.28 : preset === 'three-quarter' ? 1.22 : 1.18;
    const dist = this.computeFitDistance(size, pad);

    this.camTargetGoal = new THREE.Vector3(center.x, Math.max(1.1, center.y * 0.96), 0);
    switch (preset) {
      case 'profile':
        this.camPosGoal = new THREE.Vector3(center.x, center.y * 0.96, dist);
        break;
      case 'three-quarter':
        this.camPosGoal = new THREE.Vector3(center.x + dist * 0.32, center.y * 1.16, dist * 0.95);
        break;
      case 'front':
        this.camPosGoal = new THREE.Vector3(box.max.x + dist * 0.68, center.y * 1.06, dist * 0.3);
        break;
      case 'top': {
        const topDist = this.computeFitDistance(new THREE.Vector3(size.x, size.z, size.y), 1.24);
        this.camPosGoal = new THREE.Vector3(center.x, center.y + topDist, 0.5);
        break;
      }
    }
  }

  public resetCamera(immediate = false): void {
    if (!this.currentSkeleton) return;
    const { center, size } = this.getFitBounds();

    const dist = this.computeFitDistance(size, 1.22);
    const target = new THREE.Vector3(center.x, Math.max(1.1, center.y * 0.96), 0);
    const pos = new THREE.Vector3(center.x + dist * 0.22, center.y * 1.12, dist * 0.97);

    if (immediate) {
      this.controls.target.copy(target);
      this.camera.position.copy(pos);
      this.controls.update();
      this.camTargetGoal = null;
      this.camPosGoal = null;
    } else {
      this.camTargetGoal = target;
      this.camPosGoal = pos;
    }
  }

  private getHitBoneId(clientX: number, clientY: number): string | null {
    if (!this.currentSkeleton) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.currentSkeleton.root.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      const boneId = hit.object.userData?.boneId as string | undefined;
      if (boneId && this.currentSpecies?.bones[boneId]) {
        // In found-only mode, speculated meshes are hidden, so we only hit visible bones
        return boneId;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    const boneId = this.getHitBoneId(e.clientX, e.clientY);
    if (boneId !== this.hoveredBoneId) {
      this.hoveredBoneId = boneId;
      this.currentSkeleton?.setHighlight(this.hoveredBoneId, this.selectedBoneId);
      this.renderer.domElement.style.cursor = boneId ? 'pointer' : 'grab';
    }
    this.callbacks.onBoneHover(boneId, e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Ignore orbit drag

    const boneId = this.getHitBoneId(e.clientX, e.clientY);
    this.selectBone(boneId, false);
    this.callbacks.onBoneSelect(boneId);
  };

  private onPointerLeave = (): void => {
    if (this.hoveredBoneId !== null) {
      this.hoveredBoneId = null;
      this.currentSkeleton?.setHighlight(null, this.selectedBoneId);
      this.renderer.domElement.style.cursor = 'grab';
    }
    this.callbacks.onBoneHover(null, 0, 0);
  };

  private handleResize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.needsFitOnResume) {
      this.resetCamera(true);
      this.needsFitOnResume = false;
    }
  }

  private animate = (): void => {
    if (this.paused) {
      this.animFrameId = 0;
      return;
    }
    this.animFrameId = requestAnimationFrame(this.animate);

    if (this.camTargetGoal && this.camPosGoal) {
      this.controls.target.lerp(this.camTargetGoal, 0.1);
      this.camera.position.lerp(this.camPosGoal, 0.1);
      if (
        this.controls.target.distanceTo(this.camTargetGoal) < 0.03 &&
        this.camera.position.distanceTo(this.camPosGoal) < 0.05
      ) {
        this.camTargetGoal = null;
        this.camPosGoal = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.colorSchemeQuery.removeEventListener('change', this.applyThemeColors);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);

    if (this.currentSkeleton) {
      this.currentSkeleton.dispose();
    }
    this.controls.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
