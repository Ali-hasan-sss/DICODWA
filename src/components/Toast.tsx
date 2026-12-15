"use client";

import { useEffect, useState } from "react";

export type ToastTone = "ok" | "err";

type ToastItem = {
  id: number;
  tone: ToastTone;
  text: string;
};

const listeners = new Set<(items: ToastItem[]) => void>();
let items: ToastItem[] = [];
let nextId = 1;

function emit() {
  const snapshot = items;
  listeners.forEach((listener) => listener(snapshot));
}

export function pushToast(tone: ToastTone, text: string) {
  const id = nextId++;
  items = [...items, { id, tone, text }].slice(-4);
  emit();
  window.setTimeout(() => {
    items = items.filter((item) => item.id !== id);
    emit();
  }, 4200);
}

export function ToastViewport() {
  const [list, setList] = useState<ToastItem[]>([]);

  useEffect(() => {
    listeners.add(setList);
    setList(items);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  if (!list.length) return null;

  return (
    <div className="toast-stack" aria-live="polite">
      {list.map((item) => (
        <p key={item.id} className={`toast ${item.tone}`} role={item.tone === "err" ? "alert" : "status"}>
          {item.text}
        </p>
      ))}
    </div>
  );
}

export function ButtonSpinner() {
  return <span className="btn-spinner" aria-hidden="true" />;
}
