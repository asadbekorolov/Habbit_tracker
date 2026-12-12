// Avatar qo'lidagi buyumlar (kitob, stakan, olma, golografik ekran, quloqchin).
// Oddiy shakllar — fayl yuklanmaydi. Har biri suyakka biriktiriladi; suyak
// koordinatasi T-pozada dunyo bilan bir xil (Y — tepa, Z — oldinga, chap +X).
import * as THREE from "three";
import type { HumanBone, PropKind } from "./clips";
import { themeService } from "../../services/themeService";
import { brandHex } from "../../utils/theme";

const brand = (shade: 400 | 500 | 800 | 900 = 500) => brandHex(themeService.get(), shade);

export const PROP_ANCHOR: Record<PropKind, HumanBone> = {
  book: "hips",
  screen: "chest",
  headphones: "head",
  glass: "rightHand",
  mug: "rightHand",
  apple: "rightHand",
};

const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...extra });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.frustumCulled = false;
  return m;
}

/** Ochiq kitob: ikki sahifa va muqova, yuzga qarab qiya */
function book() {
  const g = new THREE.Group();
  const cover = std(brand(), { roughness: 0.6, emissive: brand(900), emissiveIntensity: 0.5 });
  const paper = std("#f1f5f9", { roughness: 0.9 });
  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    half.add(mesh(new THREE.BoxGeometry(0.105, 0.006, 0.15), cover, side * 0.053, -0.004, 0));
    half.add(mesh(new THREE.BoxGeometry(0.098, 0.012, 0.14), paper, side * 0.05, 0.005, 0));
    half.rotation.z = -side * 0.2;
    g.add(half);
  }
  // Son suyagiga nisbatan: qo'llar ustida, ko'krak oldida
  g.position.set(0, 0.13, 0.23);
  g.rotation.x = -0.6;
  return g;
}

/** Golografik ekran va klaviatura (yashil nur) */
function screen() {
  const g = new THREE.Group();
  const glow = (opacity: number) =>
    new THREE.MeshBasicMaterial({ color: brand(400), transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
  const panel = mesh(new THREE.PlaneGeometry(0.34, 0.2), glow(0.22), 0, 0.2, 0.46);
  panel.rotation.x = -0.12;
  g.add(panel);
  const frame = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.34, 0.2)),
    new THREE.LineBasicMaterial({ color: brand(400) }),
  );
  frame.position.copy(panel.position);
  frame.rotation.copy(panel.rotation);
  g.add(frame);
  for (let i = 0; i < 4; i++) {
    const line = mesh(new THREE.PlaneGeometry(0.2 - i * 0.03, 0.012), glow(0.6), -0.05 + i * 0.012, 0.25 - i * 0.03, 0.465);
    line.rotation.x = -0.12;
    g.add(line);
  }
  // Klaviatura: kaftlar ostida (bilak uchi ko'krakdan ~0.25 m oldinda)
  const keys = mesh(new THREE.PlaneGeometry(0.34, 0.12), glow(0.3), 0, -0.02, 0.33);
  keys.rotation.x = -Math.PI / 2 + 0.12;
  g.add(keys);
  return g;
}

/** Quloqchin: bosh ustidagi yoy va ikki quloq yostig'i */
function headphones() {
  const g = new THREE.Group();
  const dark = std("#0f172a", { roughness: 0.4, metalness: 0.4 });
  const accent = std(brand(), { emissive: brand(800), emissiveIntensity: 0.6 });
  const band = mesh(new THREE.TorusGeometry(0.1, 0.008, 8, 32, Math.PI), dark, 0, 0.09, 0);
  g.add(band);
  for (const side of [-1, 1]) {
    const cup = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.026, 20), accent, side * 0.1, 0.075, 0);
    cup.rotation.z = Math.PI / 2;
    g.add(cup);
  }
  // Anime uslubidagi bosh kattaroq (soch bilan) — yoy sochdan tashqarida ko'rinsin
  g.scale.setScalar(1.22);
  g.position.set(0, 0.01, 0.005);
  return g;
}

/** Suv stakani (o'ng kaftda) */
function glass() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.1, 20, 1, true), new THREE.MeshStandardMaterial({
    color: "#e0f2fe", transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false,
  })));
  g.add(mesh(new THREE.CylinderGeometry(0.027, 0.024, 0.065, 20), new THREE.MeshStandardMaterial({
    color: "#38bdf8", transparent: true, opacity: 0.7, roughness: 0.2,
  }), 0, -0.016, 0));
  return inPalm(g);
}

/** Choy/kofe krujkasi */
function mug() {
  const g = new THREE.Group();
  const body = std("#f8fafc", { roughness: 0.35 });
  g.add(mesh(new THREE.CylinderGeometry(0.033, 0.03, 0.08, 20), body));
  g.add(mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.004, 20), std("#7c2d12"), 0, 0.039, 0));
  const handle = mesh(new THREE.TorusGeometry(0.02, 0.006, 8, 16), body, 0, 0, 0.034);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
  return inPalm(g);
}

function apple() {
  const g = new THREE.Group();
  const fruit = mesh(new THREE.SphereGeometry(0.036, 18, 14), std("#dc2626", { roughness: 0.35 }));
  fruit.scale.set(1, 0.9, 1);
  g.add(fruit);
  g.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.02, 6), std("#78350f"), 0, 0.038, 0));
  const leaf = mesh(new THREE.SphereGeometry(0.012, 8, 6), std("#16a34a"), 0.01, 0.042, 0);
  leaf.scale.set(1, 0.3, 0.6);
  g.add(leaf);
  return inPalm(g);
}

/**
 * O'ng kaft: T-pozada qo'l -X tomonga cho'zilgan, kaft pastga (-Y), bosh barmoq
 * oldinga (+Z). Buyum kaft ichida, o'qi bosh barmoq tomonga — qo'l "kaft
 * ichkariga, bosh barmoq tepaga" burilganda (kliplardagi ushlash) tik turadi.
 */
function inPalm(g: THREE.Group) {
  const wrap = new THREE.Group();
  g.rotation.x = Math.PI / 2;
  g.position.set(-0.068, -0.045, 0.012);
  wrap.add(g);
  return wrap;
}

const BUILDERS: Record<PropKind, () => THREE.Object3D> = { book, screen, headphones, glass, mug, apple };

export function buildProp(kind: PropKind): THREE.Object3D {
  const o = BUILDERS[kind]();
  o.name = `prop:${kind}`;
  o.visible = false;
  o.traverse((c) => { c.frustumCulled = false; });
  return o;
}

export function disposeProp(o: THREE.Object3D) {
  o.removeFromParent();
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.geometry) return;
    m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[];
    (Array.isArray(mat) ? mat : [mat]).forEach((x) => x?.dispose());
  });
}
