/**
 * Binary asset conversion helpers for MIRR's Dexie v2 `assets` table.
 *
 * Stores raw binary bytes (`ArrayBuffer`) + `mime` instead of inline Base64
 * strings inside `entries` — avoids ~33% Base64 overhead, keeps `entries`
 * rows tiny for fast startup, and avoids historic iOS Safari IndexedDB Blob
 * serialization quirks.
 */

export interface BinaryAssetData {
  mime: string;
  bytes: ArrayBuffer;
}

export function dataUrlToBinary(dataUrl: string): BinaryAssetData | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mime = mimeMatch?.[1] ?? 'image/png';

  try {
    if (header.includes(';base64')) {
      const binary = atob(body);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return { mime, bytes: bytes.buffer };
    }
    const decoded = decodeURIComponent(body);
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i += 1) {
      bytes[i] = decoded.charCodeAt(i);
    }
    return { mime, bytes: bytes.buffer };
  } catch {
    return null;
  }
}

export function binaryToDataUrl(data: BinaryAssetData): string {
  const bytes = new Uint8Array(data.bytes);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${data.mime || 'image/png'};base64,${btoa(binary)}`;
}

export function assetId(entryId: string, kind: 'sketch' | 'annotation'): string {
  return `${entryId}:${kind}`;
}
