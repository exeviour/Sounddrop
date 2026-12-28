import type { MusicTrack } from '../types.ts';

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCompactCount(count?: number): string {
  if (!count || count <= 0) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M plays`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K plays`;
  return `${count} plays`;
}

export function sanitizeFileName(raw: string, ext: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  const base = cleaned || 'sounddrop-track';
  return `${base}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Downloads the real audio/video stream from the backend proxy with progress reporting.
 */
export async function downloadTrackStream(
  track: MusicTrack,
  onProgress?: (pct: number) => void
): Promise<{ fileName: string; sizeBytes: number }> {
  const fileName = sanitizeFileName(`${track.artist} - ${track.title}`, track.fileExt);
  const isProxyUrl = track.downloadUrl.startsWith('/api/');
  const url = isProxyUrl
    ? `${track.downloadUrl}&filename=${encodeURIComponent(fileName)}`
    : track.downloadUrl;

  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    if (!isProxyUrl) {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      onProgress?.(100);
      return { fileName, sizeBytes: 0 };
    }
    throw new Error('Download failed');
  }
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

  // For very large mixes (> 25 MB), hand off to native streaming download to avoid buffering in RAM
  if (totalBytes > 25 * 1024 * 1024) {
    response.body?.cancel().catch(() => {});
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    onProgress?.(100);
    return { fileName, sizeBytes: totalBytes };
  }

  if (!response.body || !totalBytes) {
    const blob = await response.blob();
    onProgress?.(100);
    triggerBlobDownload(blob, fileName);
    return { fileName, sizeBytes: blob.size };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (totalBytes > 0) {
        onProgress?.(Math.min(99, Math.round((received / totalBytes) * 100)));
      }
    }
  }

  const blob = new Blob(chunks as BlobPart[], {
    type: response.headers.get('content-type') || (track.mediaKind === 'video' ? 'video/mp4' : 'audio/mpeg'),
  });
  onProgress?.(100);
  triggerBlobDownload(blob, fileName);
  return { fileName, sizeBytes: blob.size };
}

/**
 * Encodes an AudioBuffer to a downloadable 16-bit PCM WAV Blob.
 */
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Fetches an audio track stream and converts it client-side to uncompressed 16-bit WAV.
 */
export async function downloadTrackAsWav(
  track: MusicTrack,
  onProgress?: (pct: number) => void
): Promise<{ fileName: string; sizeBytes: number }> {
  const fileName = sanitizeFileName(`${track.artist} - ${track.title}`, 'wav');
  onProgress?.(10);

  const response = await fetch(track.streamUrl);
  if (!response.ok) {
    throw new Error(`Could not fetch audio stream (${response.status})`);
  }
  const arrayBuffer = await response.arrayBuffer();
  onProgress?.(55);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    onProgress?.(85);
    const wavBlob = audioBufferToWav(decoded);
    onProgress?.(100);
    triggerBlobDownload(wavBlob, fileName);
    return { fileName, sizeBytes: wavBlob.size };
  } finally {
    await ctx.close().catch(() => {});
  }
}
