"use client";

import { useEffect, useRef, useState } from "react";

const FADE_MS = 800;
const FADE_S = FADE_MS / 1000;

function fitSharpVideos(root: HTMLElement) {
  const mobile = window.matchMedia("(max-width: 860px)").matches;
  const width = root.clientWidth;
  const height = root.clientHeight;
  if (!width || !height) return;

  root.querySelectorAll<HTMLVideoElement>(".premiere-video").forEach((video) => {
    const film = root.parentElement;
    if (mobile) {
      video.style.width = "100%";
      video.style.height = "100%";
      video.style.top = "0px";
      video.style.left = "0px";
      film?.style.setProperty("--premiere-video-left", "0px");
      film?.style.setProperty("--premiere-video-width", `${width}px`);
      return;
    }

    const drawW = width * 0.9;
    const left = width - drawW;
    video.style.width = `${drawW}px`;
    video.style.height = "100%";
    video.style.top = "0px";
    video.style.left = `${left}px`;
    video.style.right = "auto";
    film?.style.setProperty("--premiere-video-left", `${left}px`);
    film?.style.setProperty("--premiere-video-width", `${drawW}px`);
  });
}

export function PremiereFilm() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState<0 | 1>(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const layers = [...root.querySelectorAll<HTMLElement>(".premiere-film-layer")];
    const videos = layers.map((layer) => [...layer.querySelectorAll("video")]);
    if (videos.length < 2 || videos.some((pair) => pair.length < 2)) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active: 0 | 1 = 0;
    let fading = false;
    let timer = 0;

    const playPair = (pair: HTMLVideoElement[]) => {
      pair.forEach((video) => {
        video.muted = true;
        void video.play().catch(() => undefined);
      });
    };

    const pausePair = (pair: HTMLVideoElement[]) => {
      pair.forEach((video) => {
        video.pause();
        try {
          video.currentTime = 0;
        } catch {
          /* Metadata may not be ready yet. */
        }
      });
    };

    const sharp = (index: 0 | 1) => videos[index]!.find((video) => video.classList.contains("premiere-video"))!;

    const syncLoop = () => {
      const loop = reduce.matches;
      videos.flat().forEach((video) => {
        video.loop = loop && layers[0]!.contains(video);
      });
      if (loop) {
        pausePair(videos[1]!);
        setFront(0);
        active = 0;
        fading = false;
        playPair(videos[0]!);
      }
    };

    const crossfade = () => {
      if (reduce.matches || fading) return;
      const current = sharp(active);
      const nextIndex: 0 | 1 = active === 0 ? 1 : 0;
      if (!Number.isFinite(current.duration) || current.duration <= FADE_S) {
        try {
          current.currentTime = 0;
        } catch {
          /* Metadata may not be ready yet. */
        }
        playPair(videos[active]!);
        return;
      }

      fading = true;
      videos[nextIndex]!.forEach((video) => {
        try {
          video.currentTime = 0;
        } catch {
          /* Metadata may not be ready yet. */
        }
      });
      playPair(videos[nextIndex]!);
      setFront(nextIndex);

      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        pausePair(videos[active]!);
        active = nextIndex;
        fading = false;
      }, FADE_MS);
    };

    const onTimeUpdate = (event: Event) => {
      const video = event.currentTarget as HTMLVideoElement;
      if (video !== sharp(active) || fading || reduce.matches) return;
      if (!Number.isFinite(video.duration)) return;
      if (video.duration - video.currentTime <= FADE_S) crossfade();
    };

    const onEnded = (event: Event) => {
      const video = event.currentTarget as HTMLVideoElement;
      if (video !== sharp(active)) return;
      crossfade();
    };

    const refit = () => fitSharpVideos(root);
    const observer = new ResizeObserver(refit);
    observer.observe(root);
    window.addEventListener("resize", refit);
    videos.flat().forEach((video) => {
      video.muted = true;
      video.addEventListener("loadedmetadata", refit);
    });
    sharp(0).addEventListener("timeupdate", onTimeUpdate);
    sharp(1).addEventListener("timeupdate", onTimeUpdate);
    sharp(0).addEventListener("ended", onEnded);
    sharp(1).addEventListener("ended", onEnded);

    syncLoop();
    reduce.addEventListener("change", syncLoop);
    playPair(videos[0]!);
    refit();

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", refit);
      reduce.removeEventListener("change", syncLoop);
      videos.flat().forEach((video) => video.removeEventListener("loadedmetadata", refit));
      sharp(0).removeEventListener("timeupdate", onTimeUpdate);
      sharp(1).removeEventListener("timeupdate", onTimeUpdate);
      sharp(0).removeEventListener("ended", onEnded);
      sharp(1).removeEventListener("ended", onEnded);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.querySelectorAll("video").forEach((video) => {
        video.loop = false;
      });
    }
    fitSharpVideos(root);
  }, [front]);

  return (
    <div className="premiere-film-fit" ref={rootRef}>
      <div className={`premiere-film-layer${front === 0 ? " is-front" : ""}`}>
        <video
          className="premiere-video-fill"
          src="/images/short.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/images/short-poster.jpg"
          aria-hidden
        />
        <video
          className="premiere-video"
          src="/images/short.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/images/short-poster.jpg"
        />
      </div>
      <div className={`premiere-film-layer${front === 1 ? " is-front" : ""}`} aria-hidden>
        <video
          className="premiere-video-fill"
          src="/images/short.mp4"
          muted
          playsInline
          preload="auto"
          poster="/images/short-poster.jpg"
        />
        <video
          className="premiere-video"
          src="/images/short.mp4"
          muted
          playsInline
          preload="auto"
          poster="/images/short-poster.jpg"
        />
      </div>
    </div>
  );
}
