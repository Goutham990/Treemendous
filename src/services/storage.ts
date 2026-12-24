const PREFIX = "tree.";

export const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | number): void {
    try {
      localStorage.setItem(PREFIX + key, String(value));
    } catch {
      /* private mode or storage full */
    }
  },
};

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return [...b]
      .map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0"))
      .join("");
  }
  return "dev-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

let cachedDevice = store.get("device");
if (!cachedDevice) {
  cachedDevice = generateUuid();
  store.set("device", cachedDevice);
}

export const deviceId: string = cachedDevice;
