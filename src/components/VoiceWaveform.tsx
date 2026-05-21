import { useEffect, useRef } from "react";

interface VoiceWaveformProps {
  active: boolean;
  className?: string;
  bars?: number;
}

/**
 * Live frequency-style waveform driven by the user's microphone.
 * Bars animate in real time based on audio amplitude.
 */
const VoiceWaveform = ({ active, className = "", bars = 24 }: VoiceWaveformProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const barRefs = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    if (!active) {
      cleanup();
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.7;
        source.connect(analyser);
        analyserRef.current = analyser;

        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteFrequencyData(data);
          const els = barRefs.current;
          for (let i = 0; i < els.length; i++) {
            const idx = Math.floor((i / els.length) * data.length);
            // Mirror the bars around the center for a symmetrical look
            const mirroredIdx = i < els.length / 2 ? idx : data.length - 1 - idx;
            const value = data[mirroredIdx] || 0;
            const normalized = Math.max(0.08, value / 255);
            const el = els[i];
            if (el) el.style.transform = `scaleY(${normalized})`;
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch (err) {
        console.error("Waveform mic error:", err);
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const cleanup = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    analyserRef.current = null;
    // Reset bars to idle
    barRefs.current.forEach((el) => {
      if (el) el.style.transform = "scaleY(0.08)";
    });
  };

  if (!active) return null;

  return (
    <div
      ref={containerRef}
      className={`flex items-center justify-center gap-[3px] h-11 px-3 rounded-xl bg-destructive/10 border border-destructive/20 ${className}`}
      aria-label="Listening — voice waveform"
    >
      {Array.from({ length: bars }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            if (el) barRefs.current[i] = el;
          }}
          className="w-[3px] h-full bg-destructive rounded-full origin-center transition-transform duration-75"
          style={{ transform: "scaleY(0.08)" }}
        />
      ))}
    </div>
  );
};

export default VoiceWaveform;
