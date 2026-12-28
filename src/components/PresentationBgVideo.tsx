import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { TURLER, type Tur } from "@/data";

interface PresentationBgVideoProps {
  activeStop: number;
  active: boolean;
}

export function PresentationBgVideo({
  activeStop,
  active,
}: PresentationBgVideoProps) {
  const activeTur = activeStop >= 1 ? TURLER[activeStop - 1] ?? null : null;
  const [leavingTur, setLeavingTur] = useState<Tur | null>(null);
  const prevTurRef = useRef<Tur | null>(activeTur);
  const clearTimerRef = useRef<number | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const leavingVideoRef = useRef<HTMLVideoElement | null>(null);

  const ensurePlaying = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return;
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      el.defaultPlaybackRate = 0.62;
      el.playbackRate = 0.62;
      if (active && !document.hidden) {
        void el.play().catch(() => {});
      } else {
        el.pause();
      }
    },
    [active],
  );

  useLayoutEffect(() => {
    if (prevTurRef.current?.id !== activeTur?.id) {
      if (prevTurRef.current) {
        setLeavingTur(prevTurRef.current);
        if (clearTimerRef.current !== null) {
          window.clearTimeout(clearTimerRef.current);
        }
        clearTimerRef.current = window.setTimeout(() => {
          setLeavingTur(null);
          clearTimerRef.current = null;
        }, 1300);
      }
      prevTurRef.current = activeTur;
    }
  }, [activeTur]);

  useEffect(
    () => () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const syncPlayback = () => {
      ensurePlaying(activeVideoRef.current);
      ensurePlaying(leavingVideoRef.current);
    };
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [ensurePlaying, activeTur?.id, leavingTur?.id]);

  const visible = activeTur !== null;

  return (
    <div
      className={`presentation-bg-video-layer${visible ? " is-visible" : ""}`}
      aria-hidden="true"
    >
      {leavingTur && (
        <video
          key={`leave-${leavingTur.id}`}
          ref={leavingVideoRef}
          className="presentation-bg-video is-leaving"
          src={leavingTur.video}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          onLoadedData={(e) => ensurePlaying(e.currentTarget)}
          onCanPlay={(e) => ensurePlaying(e.currentTarget)}
        />
      )}
      {activeTur && (
        <video
          key={`active-${activeTur.id}`}
          ref={activeVideoRef}
          className="presentation-bg-video is-active"
          src={activeTur.video}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          onLoadedData={(e) => ensurePlaying(e.currentTarget)}
          onCanPlay={(e) => ensurePlaying(e.currentTarget)}
        />
      )}
      <div className="presentation-bg-video-scrim" />
    </div>
  );
}
