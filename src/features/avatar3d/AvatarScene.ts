// 3D avatar sahnasi (three.js): VRM modelni yoki zaxira manekanni chizadi,
// kliplarni (clips.ts) silliq almashtirib o'ynaydi. React'siz — Avatar3DStage
// uni yaratadi va boshqaradi.
//
//  - Holat (aylanuvchi): idle / stretch / rest / run / pushup / guard
//  - Harakat (bir martalik): celebrate / wave / punch / hit — tugagach holatga qaytadi
//  - Ekranda ko'rinmasa yoki ilova fonga o'tsa — kadr chizilmaydi (batareya)
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import { CLIPS, HUMAN_BONES, isClipDone, sampleClip, type AvatarAction, type AvatarState, type ClipName, type HumanBone, type Pose } from "./clips";
import { buildMannequin, widthFactor, type Rig } from "./mannequin";

export interface AvatarSceneOptions {
  gender: "male" | "female";
  bmi: number;
  /** VRM fayl manzili; yo'q bo'lsa — manekan */
  modelUrl?: string | null;
  onModel?: (kind: "vrm" | "mannequin") => void;
}

const FADE_S = 0.35;
const DEG = Math.PI / 180;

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
  private blinkIn = 2.5;
  private blinkT = -1;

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

    this.scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0b1220, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1.6, 3, 2.6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x10b981, 1.6);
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
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        VRMUtils.combineSkeletons(vrm.scene);
        VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse((o) => { o.frustumCulled = false; });
        this.vrm = vrm;
        this.holder.add(vrm.scene);
        const hips = vrm.humanoid.getNormalizedBoneNode("hips");
        this.restHips.copy(hips?.position ?? new THREE.Vector3(0, 0.9, 0));
        this.applyVrmBodyShape();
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
    for (const side of ["left", "right"] as const) {
      scale(`${side}UpperLeg` as HumanBone, 1 + (w - 1) * 0.8, 1 + (w - 1) * 0.8);
      inv(`${side}LowerLeg` as HumanBone, 1 + (w - 1) * 0.8, 1 + (w - 1) * 0.8);
      scale(`${side}LowerLeg` as HumanBone, 1 + (w - 1) * 0.4, 1 + (w - 1) * 0.4);
    }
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
    const target = height * 0.5;
    const dist = (height * 0.66) / Math.tan((this.camera.fov * DEG) / 2) + 0.3;
    this.camera.position.set(0, target + 0.12, dist);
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
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.4 }),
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
      this.fade = Math.min(1, this.fade + dt / FADE_S);
      if (this.fade >= 1) this.previous = null;
    }
    const clip = CLIPS[this.current.name];
    if (isClipDone(clip, this.current.time) && this.fade >= 1) this.crossfadeTo(this.state);

    const target = sampleClip(clip, this.current.time);
    const from = this.previous ? sampleClip(CLIPS[this.previous.name], this.previous.time) : null;
    this.applyPose(from, target, this.fade);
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
    this.vrm?.update(0);
    this.renderer.render(this.scene, this.camera);
  }

  private bone(name: HumanBone): THREE.Object3D | null {
    if (this.vrm) return this.vrm.humanoid.getNormalizedBoneNode(name);
    return this.rig?.bones[name] ?? null;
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
    this.ro?.disconnect();
    this.io?.disconnect();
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
