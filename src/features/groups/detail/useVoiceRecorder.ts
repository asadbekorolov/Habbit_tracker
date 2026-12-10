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
  // Har start() — yangi raqam; clear()/yopilish eskisini bekor qiladi
  const attempt = useRef(0);
  const clipUrl = useRef<string | null>(null);

  const stopTracks = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    if (tick.current) { window.clearInterval(tick.current); tick.current = null; }
  };

  const clear = useCallback(() => {
    attempt.current++;
    if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
    rec.current = null;
    stopTracks();
    if (clipUrl.current) { URL.revokeObjectURL(clipUrl.current); clipUrl.current = null; }
    setClip(null);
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
    const my = attempt.current;
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e: any) {
      if (my === attempt.current) setError(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "failed");
      return;
    }
    // Ruxsat kutilayotganda oyna yopildi yoki qayta bosildi — bu oqim kerak emas
    if (my !== attempt.current) { s.getTracks().forEach((tr) => tr.stop()); return; }
    stream.current = s;
    const chunks: Blob[] = [];
    let r: MediaRecorder;
    try {
      r = new MR(s, { mimeType: format.mime, audioBitsPerSecond: 32000 });
    } catch {
      stopTracks();
      setError("failed");
      return;
    }
    rec.current = r;
    r.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    r.onstop = () => {
      const ms = Date.now() - startedAt.current;
      stopTracks();
      rec.current = null;
      const blob = new Blob(chunks, { type: format.base });
      if (blob.size === 0 || ms < 800) { setStatus("idle"); setElapsed(0); return; }
      const url = URL.createObjectURL(blob);
      clipUrl.current = url;
      setClip({ blob, url, seconds: clampVoiceSeconds(ms), format });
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
    attempt.current++;
    if (clipUrl.current) URL.revokeObjectURL(clipUrl.current);
    if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
    stopTracks();
  }, []);

  return { status, elapsed, clip, error, start, stop, clear };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
