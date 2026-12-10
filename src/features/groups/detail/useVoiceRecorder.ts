// Ovozli isbot yozuvchisi (G12): MediaRecorder, 90 soniyagacha (o'zi to'xtaydi).
import { useCallback, useEffect, useRef, useState } from "react";
import { pickVoiceFormat, clampVoiceSeconds, VOICE_MAX_SECONDS, type VoiceFormat } from "../../../utils/voiceProof";

export type VoiceStatus = "idle" | "recording" | "ready";
export type VoiceError = "unsupported" | "denied" | "failed" | null;
export type VoiceClip = { blob: Blob; url: string; seconds: number; format: VoiceFormat };

export function useVoiceRecorder() {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<VoiceClip | null>(null);
  const [error, setError] = useState<VoiceError>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const startedAt = useRef(0);
  const tick = useRef<number | null>(null);

  const stopTracks = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    if (tick.current) { window.clearInterval(tick.current); tick.current = null; }
  };

  const clear = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
    rec.current = null;
    stopTracks();
    setClip((prev) => { if (prev) URL.revokeObjectURL(prev.url); return null; });
    setStatus("idle");
    setElapsed(0);
    setError(null);
  }, []);

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    clear();
    const MR: typeof MediaRecorder | undefined = (globalThis as any).MediaRecorder;
    if (!MR || !navigator.mediaDevices?.getUserMedia) { setError("unsupported"); return; }
    const format = pickVoiceFormat((m) => MR.isTypeSupported(m));
    if (!format) { setError("unsupported"); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e: any) {
      setError(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "failed");
      return;
    }
    const chunks: Blob[] = [];
    const r = new MR(stream.current, { mimeType: format.mime, audioBitsPerSecond: 32000 });
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    r.onstop = () => {
      const ms = Date.now() - startedAt.current;
      stopTracks();
      rec.current = null;
      const blob = new Blob(chunks, { type: format.base });
      if (blob.size === 0 || ms < 800) { setStatus("idle"); setElapsed(0); return; }
      setClip({ blob, url: URL.createObjectURL(blob), seconds: clampVoiceSeconds(ms), format });
      setStatus("ready");
    };
    startedAt.current = Date.now();
    r.start(1000);
    setStatus("recording");
    setElapsed(0);
    tick.current = window.setInterval(() => {
      const sec = (Date.now() - startedAt.current) / 1000;
      setElapsed(Math.floor(sec));
      if (sec >= VOICE_MAX_SECONDS) stop();
    }, 250);
  }, [clear, stop]);

  // Komponent yopilsa — mikrofon o'chsin
  useEffect(() => () => {
    if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
    stopTracks();
  }, []);

  return { status, elapsed, clip, error, start, stop, clear };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
