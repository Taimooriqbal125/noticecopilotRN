import Constants from 'expo-constants';
import { File as NativeFile } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

export type ExtractedNotice = {
  title?: string | null; deadline?: string | null; deadlineSource?: string | null; formUrl?: string | null;
  requiredFields: string[]; nextSteps: string[];
  meta?: { extractionMode?: string | null; reviewRequired?: boolean | null; reviewMessage?: string | null } | null;
};
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
export const messages = {
  generic: 'Could not extract this notice. Please check it and try again.',
  network: 'Could not reach the server. Check your connection and try again.',
  timeout: 'The request took too long. Check your connection and try again.',
  unreadable: 'Could not read that image. Choose it again.',
  type: 'Choose a JPEG or PNG image.',
  size: 'This image is larger than 5 MB.',
  config: 'The API origin is not configured. Set API_BASE_URL and restart the app.',
};


function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function parseNotice(value: unknown): ExtractedNotice {
  if (!record(value) || value.success !== true || !record(value.data)) throw new Error(messages.generic);
  const data = value.data;
  for (const key of ['title', 'deadline', 'deadlineSource', 'formUrl']) {
    if (data[key] !== undefined && data[key] !== null && typeof data[key] !== 'string') throw new Error(messages.generic);
  }
  for (const key of ['requiredFields', 'nextSteps']) {
    if (data[key] !== undefined && (!Array.isArray(data[key]) || !data[key].every((item: unknown) => typeof item === 'string'))) throw new Error(messages.generic);
  }
  if (data.meta !== undefined && data.meta !== null) {
    if (!record(data.meta)) throw new Error(messages.generic);
    for (const key of ['extractionMode', 'reviewMessage']) {
      if (data.meta[key] !== undefined && data.meta[key] !== null && typeof data.meta[key] !== 'string') throw new Error(messages.generic);
    }
    if (data.meta.reviewRequired !== undefined && data.meta.reviewRequired !== null && typeof data.meta.reviewRequired !== 'boolean') throw new Error(messages.generic);
  }
  return { ...data, title: data.title ?? null, deadline: data.deadline ?? null, deadlineSource: data.deadlineSource ?? null, formUrl: data.formUrl ?? null, requiredFields: (data.requiredFields as string[] | undefined) ?? [], nextSteps: (data.nextSteps as string[] | undefined) ?? [] } as ExtractedNotice;
}

export async function validateImage(asset: ImagePickerAsset): Promise<void> {
  if (asset.mimeType !== 'image/jpeg' && asset.mimeType !== 'image/png') throw new Error(messages.type);
  try {
    if (Platform.OS === 'web') {
      if (!asset.file || asset.file.size === 0) throw new Error();
      if (asset.file.size > MAX_IMAGE_SIZE) throw new Error(messages.size);
      await asset.file.slice(0, 1).arrayBuffer();
    } else {
      const file = new NativeFile(asset.uri);
      const info = file.info();
      if (!info.exists || typeof info.size !== 'number' || info.size === 0) throw new Error();
      if (info.size > MAX_IMAGE_SIZE) throw new Error(messages.size);
      const handle = file.open();
      try { await handle.readBytes(1); } finally { handle.close(); }
    }
  } catch (error) {
    if (error instanceof Error && error.message === messages.size) throw error;
    throw new Error(messages.unreadable);
  }
}

function statusMessage(status: number): string {
  const mapped: Record<number, string> = {
    400: 'The notice could not be processed. Check it and try again.',
    413: 'This image is larger than 5 MB. Choose a smaller image.',
    415: 'Choose a JPEG or PNG image and try again.',
    429: 'Too many requests. Please wait a moment, then try again.',
    502: 'The server could not read a usable result. Please try again.',
    503: 'Notice extraction is temporarily unavailable. Please try again later.',
  };
  return mapped[status] ?? (status >= 500 ? 'The server is unavailable right now. Please try again later.' : messages.generic);
}

export async function extractNotice(input: { text: string } | { image: ImagePickerAsset }): Promise<ExtractedNotice> {
  const origin = (Constants.expoConfig?.extra?.API_BASE_URL as string | undefined)?.trim();
  if (!origin) throw new Error(messages.config);
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error(messages.config); }
  if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error(messages.config);
  let body: string | FormData;
  const isText = 'text' in input;
  if (isText) body = JSON.stringify({ text: input.text.trim() });
  else {
    await validateImage(input.image);
    body = new FormData();
    const name = input.image.fileName ?? (input.image.mimeType === 'image/png' ? 'poster.png' : 'poster.jpg');
    if (Platform.OS === 'web') body.append('image', input.image.file!, name);
    else body.append('image', { uri: input.image.uri, name, type: input.image.mimeType } as unknown as Blob);
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let connectTimer: ReturnType<typeof setTimeout>;
    const finish = (error?: string, result?: ExtractedNotice) => {
      if (settled) return;
      settled = true; clearTimeout(connectTimer);
      if (error) reject(new Error(error)); else resolve(result!);
    };
    xhr.open('POST', `${url.origin}/api/notices/extract`);
    xhr.timeout = 30000;
    if (isText) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.upload.onprogress = () => clearTimeout(connectTimer);
    xhr.onreadystatechange = () => { if (xhr.readyState >= 2) clearTimeout(connectTimer); };
    xhr.onerror = () => finish(messages.network);
    xhr.ontimeout = () => finish(messages.timeout);
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) { finish(statusMessage(xhr.status)); return; }
      try { finish(undefined, parseNotice(JSON.parse(xhr.responseText))); } catch { finish(messages.generic); }
    };
    connectTimer = setTimeout(() => { finish(messages.timeout); xhr.abort(); }, 10000);
    xhr.send(body);
  });
}
