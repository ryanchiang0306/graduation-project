import { useEffect, useState } from "react";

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
