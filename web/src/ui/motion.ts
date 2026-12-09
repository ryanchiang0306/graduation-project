import { useEffect, useRef, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** 使用者要求減少動態時,動畫一律直接跳到終點狀態(UI 規則 §4) */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia?.(QUERY).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(QUERY);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** 值變了不立刻換,距離上次換至少隔 holdMs;中間跳過的值直接略過,永遠追到最新 */
export function usePaced<T>(latest: T, holdMs: number): T {
  const [shown, setShown] = useState(latest);
  const lastSwap = useRef(0);
  useEffect(() => {
    if (Object.is(latest, shown)) return;
    const wait = Math.max(0, lastSwap.current + holdMs - Date.now());
    const t = window.setTimeout(() => { lastSwap.current = Date.now(); setShown(latest); }, wait);
    return () => window.clearTimeout(t);
  }, [latest, shown, holdMs]);
  return shown;
}
