import React, { useState, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";

export type VoiceSignals = {
  wordsPerMinute: number;
  totalDurationMs: number;
  totalWords: number;
  longPauseCount: number;      // pauses > 1.5s between segments
  avgPauseMs: number;
  hesitationCount: number;     // "um", "uh", "like", "you know"
  trailingOff: boolean;        // ended with "..." or very slow
  repeatedWords: number;       // word repeated 2+ times in a row
};

interface VoiceInputButtonProps {
  onTranscript: (text: string, signals?: VoiceSignals) => void;
  disabled?: boolean;
  onListeningChange?: (listening: boolean) => void;
}

const HESITATION_RE = /\b(um+|uh+|er+|hmm+|like|you know|i mean|sort of|kind of)\b/gi;

const VoiceInputButton = ({ onTranscript, disabled, onListeningChange }: VoiceInputButtonProps) => {
  const [isListening, setIsListening] = useState(false);

  // Notify parent when listening state changes
  React.useEffect(() => {
    onListeningChange?.(isListening);
  }, [isListening, onListeningChange]);
  const recognitionRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);
  const segmentTimesRef = useRef<number[]>([]);
  const fullTranscriptRef = useRef<string>("");

  const computeSignals = useCallback((): VoiceSignals => {
    const text = fullTranscriptRef.current.trim();
    const totalDurationMs = Date.now() - startTimeRef.current;
    const words = text.split(/\s+/).filter(Boolean);
    const totalWords = words.length;
    const minutes = totalDurationMs / 60000;
    const wordsPerMinute = minutes > 0 ? totalWords / minutes : 0;

    // Pauses between recognition results
    const segs = segmentTimesRef.current;
    const pauses: number[] = [];
    for (let i = 1; i < segs.length; i++) pauses.push(segs[i] - segs[i - 1]);
    const longPauseCount = pauses.filter((p) => p > 1500).length;
    const avgPauseMs = pauses.length ? pauses.reduce((a, b) => a + b, 0) / pauses.length : 0;

    const hesitationCount = (text.match(HESITATION_RE) || []).length;
    const trailingOff = /\.\.\.\s*$/.test(text) || (totalWords > 0 && wordsPerMinute < 70);

    // Repeated consecutive words: "i i", "no no no"
    let repeatedWords = 0;
    const lower = words.map((w) => w.toLowerCase().replace(/[^a-z']/g, ""));
    for (let i = 1; i < lower.length; i++) {
      if (lower[i] && lower[i] === lower[i - 1]) repeatedWords++;
    }

    return {
      wordsPerMinute: Math.round(wordsPerMinute),
      totalDurationMs,
      totalWords,
      longPauseCount,
      avgPauseMs: Math.round(avgPauseMs),
      hesitationCount,
      trailingOff,
      repeatedWords,
    };
  }, []);

  const toggleListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error("Voice input is not supported in your browser. Try Chrome.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = true;

    startTimeRef.current = Date.now();
    segmentTimesRef.current = [];
    fullTranscriptRef.current = "";

    recognition.onresult = (event: any) => {
      let transcript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript;
          segmentTimesRef.current.push(Date.now());
        }
      }
      if (transcript) {
        fullTranscriptRef.current += (fullTranscriptRef.current ? " " : "") + transcript.trim();
        // Emit incrementally without signals; signals sent on stop
        onTranscript(transcript, undefined);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error !== "aborted") {
        toast.error("Could not hear you. Please try again.");
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      // Emit final signals (empty text — caller already received transcript)
      if (fullTranscriptRef.current) {
        onTranscript("", computeSignals());
      }
    };

    recognition.start();
    recognitionRef.current = recognition;
    setIsListening(true);
  }, [isListening, onTranscript, computeSignals]);

  return (
    <Button
      type="button"
      variant={isListening ? "destructive" : "ghost"}
      size="icon"
      onClick={toggleListening}
      disabled={disabled}
      className={`shrink-0 h-11 w-11 rounded-xl ${isListening ? "animate-pulse" : ""}`}
      title={isListening ? "Stop listening" : "Voice input"}
    >
      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </Button>
  );
};

export default VoiceInputButton;
