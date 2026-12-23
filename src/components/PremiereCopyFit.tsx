"use client";

import { useEffect } from "react";

function fitCopy() {
  const copy = document.querySelector<HTMLElement>(".premiere-copy");
  const main = document.querySelector<HTMLElement>(".premiere-copy-main");
  if (!copy || !main) return;

  main.style.transform = "";
  if (!window.matchMedia("(max-width: 860px)").matches) return;

  const styles = getComputedStyle(copy);
  const available = copy.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
  const needed = main.scrollHeight;
  if (!available || !needed || needed <= available) return;

  main.style.transformOrigin = "center center";
  main.style.transform = `scale(${available / needed})`;
}

export function PremiereCopyFit() {
  useEffect(() => {
    fitCopy();
    const copy = document.querySelector(".premiere-copy");
    const observer = copy ? new ResizeObserver(() => fitCopy()) : null;
    if (copy && observer) observer.observe(copy);
    window.addEventListener("resize", fitCopy);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", fitCopy);
    };
  }, []);

  return null;
}
