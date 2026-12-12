// 3D avatar sahnasi (three.js): VRM modelni yoki zaxira manekanni chizadi,
// kliplarni (clips.ts) silliq almashtirib o'ynaydi. React'siz — Avatar3DStage
// uni yaratadi va boshqaradi.
//
//  - Holat (aylanuvchi): idle / stretch / rest / run / pushup / guard / read /
//    write / meditate / drink / sip / eat / type / groove (buyum bilan — props.ts)
//  - Harakat (bir martalik): celebrate / wave / punch / hit — tugagach holatga qaytadi
//  - Ekranda ko'rinmasa yoki ilova fonga o'tsa — kadr chizilmaydi (batareya)
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { CLIPS, HUMAN_BONES, isClipDone, sampleClip, type AvatarAction, type AvatarState, type ClipName, type HumanBone, type Pose } from "./clips";
import { buildMannequin, widthFactor, type Rig } from "./mannequin";
import { themeService } from "../../services/themeService";
import { brandHex } from "../../utils/theme";
import { buildProp, disposeProp, PROP_ANCHOR } from "./props";
import type { PropKind } from "./clips";

export interface AvatarSceneOptions {
  gender: "male" | "female";
  bmi: number;
  /** VRM fayl manzili; yo'q bo'lsa — manekan */
  modelUrl?: string | null;
  onModel?: (kind: "vrm" | "mannequin") => void;
  /** GPU konteksti uzilsa (xotira yetmadi) — chaqiruvchi rasmga qaytadi */
  onContextLost?: () => void;
}

/** Telefon GPU xotirasi uchun tekstura chegarasi (VRoid 2048 -> 1024: ~4 marta kam) */
export const MAX_TEXTURE_SIZE = 1024;

/** Katta teksturalarni MAX_TEXTURE_SIZE gacha kichraytiradi (faqat xotirada, fayl o'zgarmaydi) */
export function downscaleTextures(root: THREE.Object3D, max = MAX_TEXTURE_SIZE): number {
  const done = new Set<THREE.Texture>();
  let count = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      for (const value of Object.values(m as unknown as Record<string, unknown>)) {
        const tex = value as THREE.Texture;
        if (!tex || !(tex as THREE.Texture).isTexture || done.has(tex)) continue;
        done.add(tex);
        const img = tex.image as { width?: number; height?: number } | undefined;
        const w = img?.width ?? 0;
        const h = img?.height ?? 0;
        if (!w || !h || Math.max(w, h) <= max) continue;
        const k = max / Math.max(w, h);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * k));
        canvas.height = Math.max(1, Math.round(h * k));
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        try {
          ctx.drawImage(tex.image as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        } catch {
          continue;
        }
        (img as { close?: () => void }).close?.();
        tex.image = canvas;
        tex.needsUpdate = true;
        count++;
      }
    }
  });
  return count;
}

const FADE_S = 0.35;
// Tik turishdan yerga (otjimaniya, o'tirish, yotish) va aksincha — sekinroq o'tish
const FADE_GROUND_S = 0.7;
const DEG = Math.PI / 180;
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Polga tegadigan nuqtalar: suyak va uning polgacha masofasi (metr, son balandligi
 * 0.9 m bo'lgan model uchun — boshqa bo'yga mutanosib). VRM'da oyoq uchi suyagi
 * bor; manekanda yo'q — to'piq ishlatiladi.
 */
const FLOOR_POINTS: readonly (readonly [string, number])[] = [
  ["leftToes", 0.025], ["rightToes", 0.025], ["leftFoot", 0.05], ["rightFoot", 0.05],
  ["leftLowerLeg", 0.055], ["rightLowerLeg", 0.055], ["leftHand", 0.03], ["rightHand", 0.03], ["hips", 0.1], ["chest", 0.11], ["head", 0.1],
];
/** Gavdani taglik markaziga surish uchun chekka nuqtalar */
const SPAN_POINTS: readonly string[] = ["head", "hips", "leftHand", "rightHand", "leftFoot", "rightFoot", "leftLowerLeg", "rightLowerLeg"];
const DEFAULT_VIEW = { y: 0.5, zoom: 1 };

interface Track { name: ClipName; time: number }

export class AvatarScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  private holder = new THREE.Group();
  private clock = new THREE.Clock();
  private frame = 0;
  private running = false;
  private visible = true;
  private disposed = false;
  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;

  private rig: Rig | null = null;
  private vrm: VRM | null = null;
  private restHips = new THREE.Vector3();
  private rawScaled: { node: THREE.Object3D; scale: THREE.Vector3 }[] = [];

  private state: AvatarState = "idle";
  private current: Track = { name: "idle", time: 0 };
  private previous: Track | null = null;
  private fade = 1;
  private fadeS = FADE_S;
  private blinkIn = 2.5;
  private blinkT = -1;
  private props = new Map<PropKind, THREE.Object3D>();
  /** Tik turgan holat uchun kamera (bo'y va masofa); klip `view` shunga nisbatan */
  private stand = { height: 1.72, dist: 5 };
  private viewY = -1;
  private viewZoom = -1;
  /** Tayanib yotishda topilgan qo'shimcha qiyalik (keyingi kadr shundan boshlaydi) */
  private plankDelta = 0;
  private readonly va = new THREE.Vector3();
  private readonly qPose = new THREE.Quaternion();

  private readonly qa = new THREE.Quaternion();
  private readonly qb = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, "XYZ");

  constructor(private container: HTMLElement, private opts: AvatarSceneOptions) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost, false);

    this.scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0b1220, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1.6, 3, 2.6);
    this.scene.add(key);
    const brand = brandHex(themeService.get());
    const rim = new THREE.DirectionalLight(brand, 1.6);
    rim.position.set(-2.4, 2.2, -2);
    this.scene.add(rim);
    this.scene.add(this.buildPedestal());
    this.scene.add(this.holder);

    this.camera.position.set(0, 1.0, 4.6);
    this.camera.lookAt(0, 0.86, 0);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.sync(); }, { threshold: 0.05 });
    this.io.observe(container);
    document.addEventListener("visibilitychange", this.sync);
    this.resize();
    void this.loadModel();
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    console.warn("[Avatar3D] WebGL konteksti uzildi (GPU xotirasi)");
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.opts.onContextLost?.();
  };

  // ─── Model ────────────────────────────────────────────────────────────
  private async loadModel() {
    const url = this.opts.modelUrl;
    if (url) {
      try {
        const loader = new GLTFLoader();
        loader.register((parser) => new VRMLoaderPlugin(parser));
        const gltf = await loader.loadAsync(url);
        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm || !vrm.humanoid) throw new Error("VRM emas");
        if (this.disposed) { VRMUtils.deepDispose(vrm.scene); return; }
        downscaleTextures(vrm.scene);
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        VRMUtils.combineSkeletons(vrm.scene);
        VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse((o) => { o.frustumCulled = false; });
        this.vrm = vrm;
        this.holder.add(vrm.scene);
        const hips = vrm.humanoid.getNormalizedBoneNode("hips");
        this.restHips.copy(hips?.position ?? new THREE.Vector3(0, 0.9, 0));
        this.applyVrmBodyShape();
        this.attachProps();
        this.frameCamera();
        this.opts.onModel?.("vrm");
        this.sync();
        return;
      } catch (e) {
        console.warn("[Avatar3D] VRM yuklanmadi, manekan ko'rsatiladi:", url, e);
      }
    }
    if (this.disposed) return;
    this.useMannequin();
  }

  private useMannequin() {
    this.rig?.dispose();
    if (this.rig) this.holder.remove(this.rig.root);
    this.rig = buildMannequin({ gender: this.opts.gender, bmi: this.opts.bmi });
    this.holder.add(this.rig.root);
    this.restHips.copy(this.rig.bones.hips.position);
    this.attachProps();
    this.frameCamera();
    this.opts.onModel?.("mannequin");
    this.sync();
  }

  /** BMI bo'yicha VRM tanasini kengaytirish (bolalar suyaklari qayta tiklanadi) */
  private applyVrmBodyShape() {
    const vrm = this.vrm;
    if (!vrm) return;
    // Teskari tartibda: bitta suyak bir necha marta o'zgargan bo'lishi mumkin
    for (let i = this.rawScaled.length - 1; i >= 0; i--) this.rawScaled[i].node.scale.copy(this.rawScaled[i].scale);
    this.rawScaled = [];
    const w = widthFactor(this.opts.bmi);
    if (Math.abs(w - 1) < 0.01) return;
    const scale = (bone: HumanBone, sx: number, sz: number) => {
      const node = vrm.humanoid.getRawBoneNode(bone);
      if (!node) return;
      this.rawScaled.push({ node, scale: node.scale.clone() });
      node.scale.set(node.scale.x * sx, node.scale.y, node.scale.z * sz);
    };
    const inv = (bone: HumanBone, sx: number, sz: number) => scale(bone, 1 / sx, 1 / sz);
    const belly = 1 + (w - 1) * 1.2;
    scale("spine", w, belly);
    inv("chest", w, belly);
    scale("chest", w * 0.98, 1 + (w - 1) * 0.7);
    inv("neck", w * 0.98, 1 + (w - 1) * 0.7);
    // Yelkalar: ko'krak masshtabi qo'llarni cho'zmasin (yelka orasi baribir kengayadi)
    inv("leftShoulder", w * 0.98, 1 + (w - 1) * 0.7);
    inv("rightShoulder", w * 0.98, 1 + (w - 1) * 0.7);
    for (const side of ["left", "right"] as const) {
      scale(`${side}UpperLeg` as HumanBone, 1 + (w - 1) * 0.8, 1 + (w - 1) * 0.8);
      inv(`${side}LowerLeg` as HumanBone, 1 + (w - 1) * 0.8, 1 + (w - 1) * 0.8);
      scale(`${side}LowerLeg` as HumanBone, 1 + (w - 1) * 0.4, 1 + (w - 1) * 0.4);
    }
  }

  /** Buyumlarni (kitob, stakan...) joriy skelet suyaklariga biriktiradi */
  private attachProps() {
    for (const kind of Object.keys(PROP_ANCHOR) as PropKind[]) {
      let prop = this.props.get(kind);
      if (!prop) { prop = buildProp(kind); this.props.set(kind, prop); }
      this.bone(PROP_ANCHOR[kind])?.add(prop);
    }
  }

  /** Faqat ustun klipning buyumi ko'rinadi (o'tish yarmida almashadi) */
  private updateProps() {
    const active = this.previous && this.fade < 0.5 ? this.previous : this.current;
    const kind = CLIPS[active.name].prop;
    for (const [k, o] of this.props) o.visible = k === kind;
    if (kind === "book") this.placeBook();
  }

  /**
   * Kitob chap kaft ustida turadi: qo'l uzunligi modelga qarab har xil, shuning
   * uchun joyi son suyagiga nisbatan qotirilmaydi — har kadr chap bilakdan olinadi.
   */
  private placeBook() {
    const book = this.props.get("book");
    const hand = this.bone("leftHand");
    const anchor = book?.parent;
    if (!book || !hand || !anchor) return;
    const k = (this.restHips.y || 0.9) / 0.9;
    hand.getWorldPosition(this.va);
    anchor.worldToLocal(this.va);
    book.position.set(this.va.x - 0.1 * k, this.va.y + 0.035 * k, this.va.z + 0.035 * k);
  }

  /** Bo'yga qarab kamerani joylash */
  private frameCamera() {
    let height = 1.72;
    if (this.vrm) {
      this.vrm.scene.updateMatrixWorld(true);
      const head = this.vrm.humanoid.getNormalizedBoneNode("head");
      if (head) height = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld).y + 0.16;
    } else if (this.rig) {
      height = this.rig.hipsHeight * 1.82;
    }
    this.stand = { height, dist: (height * 0.66) / Math.tan((this.camera.fov * DEG) / 2) + 0.3 };
    this.viewY = -1;
    this.applyView(DEFAULT_VIEW.y, DEFAULT_VIEW.zoom);
  }

  /** Klipga qarab kadr: o'tirgan / yotgan holatda kamera pastroq va yaqinroq */
  private applyView(y: number, zoom: number) {
    if (Math.abs(y - this.viewY) < 1e-4 && Math.abs(zoom - this.viewZoom) < 1e-4) return;
    this.viewY = y;
    this.viewZoom = zoom;
    const target = this.stand.height * y;
    this.camera.position.set(0, target + 0.12 * zoom, this.stand.dist * zoom);
    this.camera.lookAt(0, target, 0);
  }

  private buildPedestal() {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.66, 0.04, 64),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.4, metalness: 0.3 }),
    );
    disc.position.y = -0.02;
    g.add(disc);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.012, 8, 96),
      new THREE.MeshStandardMaterial({ color: brandHex(themeService.get(), 400), emissive: brandHex(themeService.get()), emissiveIntensity: 1.4 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.002;
    g.add(ring);
    return g;
  }

  // ─── Boshqaruv ────────────────────────────────────────────────────────
  setBody(gender: "male" | "female", bmi: number) {
    const changed = gender !== this.opts.gender || Math.abs(bmi - this.opts.bmi) >= 0.5;
    this.opts = { ...this.opts, gender, bmi };
    if (!changed) return;
    if (this.vrm) this.applyVrmBodyShape();
    else if (this.rig) this.useMannequin();
  }

  setState(state: AvatarState) {
    this.state = state;
    if (CLIPS[this.current.name].loop && this.current.name !== state) this.crossfadeTo(state);
  }

  play(action: AvatarAction) {
    this.crossfadeTo(action);
  }

  private crossfadeTo(name: ClipName) {
    this.fadeS = CLIPS[this.current.name].ground || CLIPS[name].ground ? FADE_GROUND_S : FADE_S;
    this.previous = { ...this.current };
    this.current = { name, time: 0 };
    this.fade = 0;
  }

  // ─── Kadr ─────────────────────────────────────────────────────────────
  private sync = () => {
    const shouldRun = this.visible && document.visibilityState === "visible" && !this.disposed && (!!this.vrm || !!this.rig);
    if (shouldRun && !this.running) {
      this.running = true;
      this.clock.getDelta();
      this.frame = requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.running) {
      this.running = false;
      cancelAnimationFrame(this.frame);
    }
  };

  private tick = () => {
    if (!this.running) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.current.time += dt;
    if (this.previous) this.previous.time += dt;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeS);
      if (this.fade >= 1) this.previous = null;
    }
    const clip = CLIPS[this.current.name];
    if (isClipDone(clip, this.current.time) && this.fade >= 1) this.crossfadeTo(this.state);

    const target = sampleClip(clip, this.current.time);
    const from = this.previous ? sampleClip(CLIPS[this.previous.name], this.previous.time) : null;
    this.applyPose(from, target, this.fade);
    this.applyContact(this.fade);
    this.updateProps();
    this.updateBlink(dt);
    this.vrm?.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Klipning `time` soniyadagi pozasini darhol chizadi (ekran tasviri va tekshirish uchun) */
  renderPoseAt(name: ClipName, time: number) {
    this.current = { name, time };
    this.previous = null;
    this.fade = 1;
    this.applyPose(null, sampleClip(CLIPS[name], time), 1);
    this.applyContact(1);
    this.updateProps();
    this.vrm?.update(0);
    this.renderer.render(this.scene, this.camera);
  }

  private bone(name: HumanBone): THREE.Object3D | null {
    if (this.vrm) return this.vrm.humanoid.getNormalizedBoneNode(name);
    return this.rig?.bones[name] ?? null;
  }

  /** HUMAN_BONES dan tashqari suyaklar ham (oyoq uchi) — yo'q bo'lsa null */
  private anyBone(name: string): THREE.Object3D | null {
    if (this.vrm) return this.vrm.humanoid.getNormalizedBoneNode(name as never);
    return (this.rig?.bones as Record<string, THREE.Object3D> | undefined)?.[name] ?? null;
  }

  /** Suyakning `holder` koordinatasidagi o'rni (ota-ona matritsalari yangilanadi) */
  private localPos(node: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    node.getWorldPosition(out);
    return this.holder.worldToLocal(out);
  }

  /**
   * Polga tayanish va kadr (klipning `ground` / `plank` / `view` belgilari).
   * Kliplar orasida silliq: vazn — o'tish ulushi.
   */
  private applyContact(t: number) {
    const s = t * t * (3 - 2 * t);
    const to = CLIPS[this.current.name];
    const from = this.previous ? CLIPS[this.previous.name] : null;
    const mix = (a: number, b: number) => (from ? a + (b - a) * s : b);
    const wPlank = mix(from?.plank ? 1 : 0, to.plank ? 1 : 0);
    // Yerga tegish tuzatishi o'tishning yarmidayoq to'liq kuchga kiradi — oraliq
    // kadrlarda oyoq polga botib ketmasin
    const wGround = Math.min(1, mix(from?.ground ? 1 : 0, to.ground ? 1 : 0) * 2);
    const vf = from?.view ?? DEFAULT_VIEW;
    const vt = to.view ?? DEFAULT_VIEW;
    this.applyView(mix(vf.y, vt.y), mix(vf.zoom, vt.zoom));

    const hips = this.bone("hips");
    if (!hips || (wPlank <= 0 && wGround <= 0)) return;
    const k = (this.restHips.y || 0.9) / 0.9;
    const lowest = (names: readonly string[], out: { y: number; x: number; z: number }) => {
      out.y = Infinity;
      for (const [name, r] of FLOOR_POINTS) {
        if (!names.includes(name)) continue;
        const node = this.anyBone(name);
        if (!node) continue;
        const p = this.localPos(node, this.va);
        if (p.y - r * k < out.y) { out.y = p.y - r * k; out.x = p.x; out.z = p.z; }
      }
      return out;
    };

    if (wPlank > 0) {
      this.qPose.copy(hips.quaternion);
      const hand = { y: 0, x: 0, z: 0 };
      const toe = { y: 0, x: 0, z: 0 };
      let delta = this.plankDelta;
      for (let i = 0; i < 4; i++) {
        hips.quaternion.copy(this.qPose).premultiply(this.qa.setFromAxisAngle(X_AXIS, delta));
        lowest(["leftHand", "rightHand"], hand);
        lowest(["leftToes", "rightToes", "leftFoot", "rightFoot"], toe);
        const span = Math.hypot(hand.x - toe.x, hand.z - toe.z);
        const err = hand.y - toe.y;
        if (!Number.isFinite(err) || span < 0.2 * k || Math.abs(err) < 0.002) break;
        delta = Math.max(-0.6, Math.min(0.6, delta + Math.atan2(err, span)));
      }
      this.plankDelta = delta;
      hips.quaternion.copy(this.qPose).premultiply(this.qa.setFromAxisAngle(X_AXIS, delta * wPlank));
    }

    if (wGround > 0) {
      const low = lowest(FLOOR_POINTS.map(([n]) => n), { y: 0, x: 0, z: 0 });
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const name of SPAN_POINTS) {
        const node = this.anyBone(name);
        if (!node) continue;
        const p = this.localPos(node, this.va);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      if (Number.isFinite(low.y)) hips.position.y -= low.y * wGround;
      if (Number.isFinite(minX)) {
        hips.position.x -= ((minX + maxX) / 2) * wGround;
        hips.position.z -= ((minZ + maxZ) / 2) * wGround;
      }
    }
  }

  private toQuat(v: [number, number, number] | undefined, out: THREE.Quaternion) {
    if (!v) return out.identity();
    this.euler.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, "XYZ");
    return out.setFromEuler(this.euler);
  }

  private applyPose(from: Pose | null, to: Pose, t: number) {
    const s = t * t * (3 - 2 * t);
    for (const name of HUMAN_BONES) {
      const node = this.bone(name);
      if (!node) continue;
      this.toQuat(to.bones[name], this.qb);
      if (from) {
        this.toQuat(from.bones[name], this.qa);
        node.quaternion.copy(this.qa).slerp(this.qb, s);
      } else {
        node.quaternion.copy(this.qb);
      }
    }
    const hipsNode = this.bone("hips");
    const hipsH = this.restHips.y || 0.95;
    const off = (p: Pose | null, i: number) => (p?.hips?.[i] ?? 0) * hipsH;
    if (hipsNode) {
      const mix = (i: number) => (from ? off(from, i) + (off(to, i) - off(from, i)) * s : off(to, i));
      hipsNode.position.set(this.restHips.x + mix(0), this.restHips.y + mix(1), this.restHips.z + mix(2));
    }
    const grip = from ? (from.grip ?? 0) + ((to.grip ?? 0) - (from.grip ?? 0)) * s : to.grip ?? 0;
    this.applyGrip(grip);

    const yaw = from ? (from.yaw ?? 0) + ((to.yaw ?? 0) - (from.yaw ?? 0)) * s : to.yaw ?? 0;
    this.holder.rotation.y = yaw * DEG;

    const em = this.vrm?.expressionManager;
    if (em) {
      const f = (k: "happy" | "relaxed" | "surprised") => {
        const a = from?.face?.[k] ?? 0;
        const b = to.face?.[k] ?? 0;
        return from ? a + (b - a) * s : b;
      };
      em.setValue("happy", f("happy"));
      em.setValue("relaxed", f("relaxed"));
      em.setValue("surprised", f("surprised"));
    }
  }

  /**
   * Barmoqlar (faqat VRM): T-pozada kaft pastga, barmoqlar +X (chap) / -X (o'ng).
   * Bukish — kaft tomonga: chap qo'lda Z manfiy, o'ngda musbat.
   */
  private applyGrip(grip: number) {
    const vrm = this.vrm;
    if (!vrm) return;
    const curl = 14 + grip * 70;
    for (const side of ["left", "right"] as const) {
      const sign = side === "left" ? -1 : 1;
      for (const finger of ["Index", "Middle", "Ring", "Little"] as const) {
        for (const [joint, k] of [["Proximal", 1], ["Intermediate", 1.1], ["Distal", 0.8]] as const) {
          const node = vrm.humanoid.getNormalizedBoneNode(`${side}${finger}${joint}` as never);
          if (!node) continue;
          this.euler.set(0, 0, sign * curl * k * DEG, "XYZ");
          node.quaternion.setFromEuler(this.euler);
        }
      }
      // Bosh barmoq: kaft ustiga yopiladi
      for (const [joint, k] of [["Metacarpal", 0.3], ["Proximal", 0.5], ["Distal", 0.6]] as const) {
        const node = vrm.humanoid.getNormalizedBoneNode(`${side}Thumb${joint}` as never);
        if (!node) continue;
        this.euler.set(0, -sign * (10 + grip * 30) * k * DEG, sign * grip * 25 * k * DEG, "XYZ");
        node.quaternion.setFromEuler(this.euler);
      }
    }
  }

  private updateBlink(dt: number) {
    const em = this.vrm?.expressionManager;
    if (!em) return;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const v = this.blinkT < 0.08 ? this.blinkT / 0.08 : Math.max(0, 1 - (this.blinkT - 0.08) / 0.1);
      em.setValue("blink", v);
      if (this.blinkT > 0.2) { this.blinkT = -1; em.setValue("blink", 0); }
      return;
    }
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0; this.blinkIn = 2.5 + Math.random() * 3; }
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.running) this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    cancelAnimationFrame(this.frame);
    document.removeEventListener("visibilitychange", this.sync);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost, false);
    this.ro?.disconnect();
    this.io?.disconnect();
    for (const o of this.props.values()) disposeProp(o);
    this.props.clear();
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene);
    this.rig?.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[];
        (Array.isArray(mat) ? mat : [mat]).forEach((x) => x?.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
