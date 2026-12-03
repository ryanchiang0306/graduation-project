/**
 * 契約 §3.2 的正規化與 HMAC(交叉驗證與測試用)。
 * 瀏覽器端不持有 CLASSICAL_MAC_KEY;這份程式只用來確認 Python / JS 序列化位元級一致。
 */
export function canonical(value: unknown): string {
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`契約禁止 float / 非安全整數:${value}`);
    return String(value);
  }
  if (typeof value === "string") return jsonString(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${jsonString(k)}:${canonical(obj[k])}`).join(",")}}`;
  }
  throw new Error(`不支援的型別:${typeof value}`);
}

/** 與 Python json.dumps(ensure_ascii=False) 相同:只跳脫 " \\ 與控制字元 */
function jsonString(s: string): string {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (ch === "\b") out += "\\b";
    else if (ch === "\f") out += "\\f";
    else if (c < 0x20) out += `\\u${c.toString(16).padStart(4, "0")}`;
    else out += ch;
  }
  return `${out}"`;
}

export function canonicalMessage(msg: Record<string, unknown>): string {
  const { mac: _mac, ...body } = msg;
  return canonical(body);
}

export async function sign(msg: Record<string, unknown>, key: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" },
                                          false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(canonicalMessage(msg))));
  return `hmac-sha256:${Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}
