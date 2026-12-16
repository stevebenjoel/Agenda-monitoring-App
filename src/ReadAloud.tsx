import { useEffect, useRef, useState } from "react";
import {
  Pause,
  Play,
  Square,
  SkipForward,
  SkipBack,
  Volume2,
} from "lucide-react";
const engine =
  typeof window !== "undefined" ? window.speechSynthesis : undefined;
type Part = { lang: string; text: string };
let interrupt: (() => void) | undefined;
export function Reader({
  parts,
  label = "Read aloud",
}: {
  parts: Part[];
  label?: string;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [active, show] = useState(false),
    [i, position] = useState(0),
    [paused, pause] = useState(false),
    [error, warn] = useState("");
  const [rate, speed] = useState(
    () => Number(localStorage.getItem("speech-rate")) || 1,
  );
  const [, update] = useState(0);
  const run = useRef(0);
  const chunks = parts.flatMap((p) =>
    p.text
      .replace(/https?:\/\/\S+/g, "")
      .split(/\n+|(?<=[.!?؟。])\s+/u)
      .flatMap((t) => t.trim().match(/.{1,180}(?:\s|$)|.{1,180}/gu) ?? [])
      .map((text) => ({ lang: p.lang, text })),
  );
  const signature = JSON.stringify(parts);
  function stop() {
    run.current++;
    if (interrupt === stopRef.current) {
      interrupt = undefined;
      engine?.cancel();
    }
    show(false);
    pause(false);
    position(0);
    warn("");
  }
  const stopRef = useRef(stop);
  useEffect(() => {
    const load = () =>
      setVoices(engine?.getVoices().filter((v) => v.localService) ?? []);
    load();
    engine?.addEventListener("voiceschanged", load);
    return () => {
      engine?.removeEventListener("voiceschanged", load);
      if (interrupt === stopRef.current) {
        run.current++;
        interrupt = undefined;
        engine?.cancel();
      }
    };
  }, []);
  useEffect(() => {
    stop();
  }, [signature]);
  const options = (lang: string) =>
    voices.filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang);
  const voice = (lang: string) =>
    options(lang).find(
      (v) => v.voiceURI === localStorage.getItem("voice-" + lang),
    ) ?? options(lang)[0];
  function start(at: number, r = rate) {
    if (interrupt && interrupt !== stopRef.current) interrupt();
    const key = ++run.current;
    interrupt = stopRef.current;
    engine?.cancel();
    show(true);
    pause(false);
    warn("");
    function next(index: number) {
      if (key !== run.current) return;
      const chunk = chunks[index];
      if (!chunk) {
        stop();
        return;
      }
      position(index);
      const chosen = voice(chunk.lang);
      if (
        !engine ||
        !chosen ||
        typeof SpeechSynthesisUtterance === "undefined"
      ) {
        warn(
          "No local voice for " +
            chunk.lang +
            ". Install a matching device voice or continue reading.",
        );
        return;
      }
      const u = new SpeechSynthesisUtterance(chunk.text);
      u.voice = chosen;
      u.lang = chosen.lang;
      u.rate = r;
      u.onend = () => next(index + 1);
      u.onerror = () => {
        if (run.current === key)
          warn("Playback interrupted. Check your device voice.");
      };
      engine.resume();
      engine.speak(u);
    }
    next(at);
  }
  const lang = chunks[i]?.lang ?? "en";
  return (
    <div className="reader" dir="ltr">
      {!active ? (
        <button type="button" className="link" onClick={() => start(0)}>
          <Volume2 size={16} />
          {label}
        </button>
      ) : (
        <>
          <div className="playbar">
            {!error && (
              <>
                <button
                  disabled={!i}
                  aria-label="Previous sentence"
                  onClick={() => start(i - 1)}
                >
                  <SkipBack />
                </button>
                <button
                  aria-label={paused ? "Resume speech" : "Pause speech"}
                  onClick={() => {
                    if (paused) engine?.resume();
                    else engine?.pause();
                    pause(!paused);
                  }}
                >
                  {paused ? <Play /> : <Pause />}
                </button>
                <button
                  disabled={i >= chunks.length - 1}
                  aria-label="Next sentence"
                  onClick={() => start(i + 1)}
                >
                  <SkipForward />
                </button>
              </>
            )}
            <button aria-label="Stop speech" onClick={stop}>
              <Square />
            </button>
            <small>
              {i + 1} / {chunks.length}
            </small>
            {options(lang).length > 0 && (
              <select
                aria-label="Local voice"
                value={voice(lang)?.voiceURI}
                onChange={(e) => {
                  localStorage.setItem("voice-" + lang, e.target.value);
                  update((n) => n + 1);
                  start(i);
                }}
              >
                {options(lang).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} · {v.lang}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Speech speed"
              value={rate}
              onChange={(e) => {
                localStorage.setItem("speech-rate", e.target.value);
                speed(+e.target.value);
                start(i, +e.target.value);
              }}
            >
              {[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          </div>
          {error ? (
            <small role="status">{error}</small>
          ) : (
            <mark lang={lang} dir="auto">
              {chunks[i]?.text}
            </mark>
          )}
        </>
      )}
    </div>
  );
}
