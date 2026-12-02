"use strict";

const pdfStreams = new Map();
const activeBlobUrls = new Set();

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== "offscreen") return;

  try {
    switch (message.action) {
      case "pdfStreamStart": {
        pdfStreams.set(message.streamId, []);
        sendResponse({ ok: true });
        break;
      }
      case "pdfStreamChunk": {
        const chunks = pdfStreams.get(message.streamId);
        if (!chunks) {
          sendResponse({ ok: false, error: "Stream not found" });
          break;
        }
        const bytes = message.base64Encoded
          ? base64ToUint8Array(message.data)
          : new TextEncoder().encode(message.data);
        chunks.push(bytes);
        sendResponse({ ok: true });
        break;
      }
      case "pdfStreamFinish": {
        const chunks = pdfStreams.get(message.streamId);
        pdfStreams.delete(message.streamId);
        if (!chunks) {
          sendResponse({ ok: false, error: "Stream not found" });
          break;
        }
        const blob = new Blob(chunks, { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        activeBlobUrls.add(url);
        sendResponse({ ok: true, url, size: blob.size });
        break;
      }
      case "pdfStreamAbort": {
        pdfStreams.delete(message.streamId);
        sendResponse({ ok: true });
        break;
      }
      case "pdfRevokeUrl": {
        if (message.url && activeBlobUrls.has(message.url)) {
          URL.revokeObjectURL(message.url);
          activeBlobUrls.delete(message.url);
        }
        sendResponse({ ok: true });
        break;
      }
      default:
        sendResponse({ ok: false, error: "Unknown action" });
    }
  } catch (err) {
    sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  }
  return true;
});
