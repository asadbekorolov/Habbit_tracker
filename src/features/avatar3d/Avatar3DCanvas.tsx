// 3D avatar kanvasi (lazy chunk: three.js va three-vrm faqat shu yerda).
// AvatarStage uni React.lazy orqali yuklaydi.
import { useEffect, useRef, useState } from "react";
import { AvatarScene } from "./AvatarScene";
import { avatarModelUrl } from "./avatarModels";
import type { AvatarAction, AvatarState } from "./clips";

export interface Avatar3DCanvasProps {
  gender: "male" | "female";
  bmi: number;
  state: AvatarState;
  /** Har oshganda `action` bir marta o'ynaladi */
  actionKey: number;
  action: AvatarAction | null;
  onFail?: () => void;
  onModel?: (kind: "vrm" | "mannequin") => void;
  className?: string;
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Avatar3DCanvas({ gender, bmi, state, actionKey, action, onFail, onModel, className = "" }: Avatar3DCanvasProps) {
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<AvatarScene | null>(null);
  const [failed, setFailed] = useState(false);
  const onModelRef = useRef(onModel);
  onModelRef.current = onModel;

  // Jins o'zgarsa — boshqa model, sahna qayta yaratiladi
  useEffect(() => {
    if (!box.current) return;
    if (!webglAvailable()) { setFailed(true); return; }
    let s: AvatarScene;
    try {
      s = new AvatarScene(box.current, {
        gender,
        bmi,
        modelUrl: avatarModelUrl(gender),
        onModel: (k) => onModelRef.current?.(k),
        onContextLost: () => setFailed(true),
      });
    } catch (e) {
      console.warn("[Avatar3D] WebGL sahnasi yaratilmadi:", e);
      setFailed(true);
      return;
    }
    scene.current = s;
    s.setState(state);
    return () => { s.dispose(); scene.current = null; };
  }, [gender]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { scene.current?.setBody(gender, bmi); }, [gender, bmi]);
  useEffect(() => { scene.current?.setState(state); }, [state]);
  useEffect(() => { if (actionKey > 0 && action) scene.current?.play(action); }, [actionKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (failed) onFail?.(); }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={box} className={`w-full h-full ${className}`} aria-hidden="true" />;
}
