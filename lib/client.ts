"use client";
import { errorMessage } from "./errors";

export type ApiResult = { ok: boolean; error?: string; message?: string; [k: string]: unknown };

export async function postJSON(url: string, body: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      credentials: "same-origin",
    });
    const data = (await res.json().catch(() => ({ ok: false, error: "SERVER_ERROR" }))) as ApiResult;
    if (!data.ok) data.message = errorMessage(data.error);
    return data;
  } catch {
    return { ok: false, error: "NETWORK", message: errorMessage("NETWORK") };
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

// Present only inside the Android app (see android/). A WebView can't save blob: links by itself.
type AppBridge = {
  startFile(name: string, mime: string): string;
  addChunk(id: string, base64: string): boolean;
  finishFile(id: string): void;
};

async function saveThroughApp(app: AppBridge, blob: Blob, filename: string) {
  const id = app.startFile(filename, blob.type);
  const step = 384 * 1024;
  for (let at = 0; at < blob.size; at += step) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob.slice(at, at + step));
    });
    // Split on "base64," because a video MIME type can itself contain commas.
    if (!app.addChunk(id, dataUrl.slice(dataUrl.indexOf("base64,") + 7))) return;
  }
  app.finishFile(id);
}

export function downloadBlob(blob: Blob, filename: string) {
  const app = (window as unknown as { RoRApp?: AppBridge }).RoRApp;
  if (app) {
    void saveThroughApp(app, blob, filename);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
