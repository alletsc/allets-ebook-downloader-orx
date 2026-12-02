/*!
  PDF Builder module for My Online Learning Downloader.
  Assembles downloaded ebook assets (OPF spine, XHTML chapters, CSS, images, fonts)
  into a self-contained, print-optimized HTML document for native Chromium PDF export.
*/
(function (factory) {
  if (typeof module !== "undefined" && typeof exports === "object") {
    module.exports = factory();
  } else if (typeof define === "function" && define.amd) {
    define(factory);
  } else {
    (typeof self !== "undefined" ? self : this).pdfBuilder = factory();
  }
})(function () {
  "use strict";

  const pdfBuilder = {};

  const MIME_BY_EXT = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    ico: "image/x-icon",
    woff: "font/woff",
    woff2: "font/woff2",
    ttf: "font/ttf",
    otf: "font/otf",
    eot: "application/vnd.ms-fontobject",
    css: "text/css",
    xhtml: "application/xhtml+xml",
    html: "text/html",
    htm: "text/html",
    xml: "application/xml"
  };

  function inferMimeType(path, explicitMime) {
    if (explicitMime && explicitMime !== "application/octet-stream") {
      return explicitMime;
    }
    const clean = String(path || "").split(/[?#]/)[0];
    const dotIdx = clean.lastIndexOf(".");
    if (dotIdx !== -1) {
      const ext = clean.slice(dotIdx + 1).toLowerCase();
      if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
    }
    return explicitMime || "application/octet-stream";
  }

  function normalizePath(path) {
    if (!path) return "";
    let clean = String(path).replace(/\\/g, "/");
    try {
      clean = decodeURIComponent(clean);
    } catch {
      // Keep original if malformed percent-encoding
    }
    const parts = clean.split("/");
    const resolved = [];
    for (const part of parts) {
      if (!part || part === ".") continue;
      if (part === "..") {
        if (resolved.length > 0) resolved.pop();
      } else {
        resolved.push(part);
      }
    }
    return resolved.join("/");
  }

  function dirname(path) {
    const norm = normalizePath(path);
    const idx = norm.lastIndexOf("/");
    return idx === -1 ? "" : norm.slice(0, idx);
  }

  function resolveRelativePath(baseDir, relPath) {
    if (!relPath) return "";
    const trimmed = String(relPath).trim();
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(trimmed)) {
      return trimmed;
    }
    const withoutQuery = trimmed.split(/[?#]/)[0];
    if (trimmed.startsWith("/")) {
      return normalizePath(withoutQuery);
    }
    return normalizePath(baseDir ? baseDir + "/" + withoutQuery : withoutQuery);
  }

  function toUint8Array(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (typeof data === "string") {
      return new TextEncoder().encode(data);
    }
    return new Uint8Array(0);
  }

  function uint8ToString(bytes) {
    return new TextDecoder("utf-8").decode(toUint8Array(bytes));
  }

  function uint8ToBase64(bytes) {
    const arr = toUint8Array(bytes);
    const chunkSize = 0x8000;
    const parts = [];
    for (let i = 0; i < arr.length; i += chunkSize) {
      const slice = arr.subarray(i, Math.min(i + chunkSize, arr.length));
      parts.push(String.fromCharCode.apply(null, slice));
    }
    return btoa(parts.join(""));
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildAssetStore(collectedFiles) {
    const byPath = new Map();
    const bySuffix = new Map();
    const dataUriCache = new Map();

    for (const entry of collectedFiles) {
      const fullPath = normalizePath(entry.file.full_path);
      const record = {
        file: entry.file,
        fullPath,
        bytes: toUint8Array(entry.fileContents),
        mime: inferMimeType(fullPath, entry.file.media_type)
      };
      byPath.set(fullPath, record);
      if (fullPath.startsWith("OEBPS/")) {
        const stripped = fullPath.slice("OEBPS/".length);
        if (!byPath.has(stripped)) byPath.set(stripped, record);
      }
      const lower = fullPath.toLowerCase();
      if (!bySuffix.has(lower)) bySuffix.set(lower, record);
      const basename = fullPath.split("/").pop().toLowerCase();
      if (basename && !bySuffix.has(basename)) {
        bySuffix.set(basename, record);
      }
    }

    function findAsset(baseDir, rawRef) {
      if (!rawRef) return null;
      let cleanRef = String(rawRef).trim().split(/[?#]/)[0];
      if (!cleanRef || /^(?:data:|blob:|https?:|mailto:|javascript:|#)/i.test(cleanRef)) {
        return null;
      }
      cleanRef = cleanRef.replace(/^\/?api\/v2\/epubs\/[^/]+\/files\//i, "");

      const candidates = [];
      const resolved = resolveRelativePath(baseDir, cleanRef);
      if (resolved) {
        candidates.push(resolved);
        if (!resolved.startsWith("OEBPS/")) {
          candidates.push("OEBPS/" + resolved);
        } else {
          candidates.push(resolved.slice("OEBPS/".length));
        }
      }
      const directNorm = normalizePath(cleanRef);
      if (directNorm) {
        candidates.push(directNorm);
        candidates.push("OEBPS/" + directNorm);
      }

      for (const candidate of candidates) {
        if (byPath.has(candidate)) return byPath.get(candidate);
        const lower = candidate.toLowerCase();
        if (bySuffix.has(lower)) return bySuffix.get(lower);
      }

      // Final fallback: match by path suffix
      const targetSuffix = "/" + directNorm.toLowerCase();
      for (const [key, rec] of byPath.entries()) {
        if (key.toLowerCase().endsWith(targetSuffix)) {
          return rec;
        }
      }

      return null;
    }

    function getDataUri(record) {
      if (!record) return null;
      if (dataUriCache.has(record.fullPath)) {
        return dataUriCache.get(record.fullPath);
      }
      const uri = `data:${record.mime};base64,${uint8ToBase64(record.bytes)}`;
      dataUriCache.set(record.fullPath, uri);
      return uri;
    }

    return { byPath, findAsset, getDataUri };
  }

  function rewriteCssUrls(cssText, cssFullPath, store) {
    const cssDir = dirname(cssFullPath);
    return cssText.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (match, quote, rawUrl) => {
      const trimmed = rawUrl.trim();
      if (!trimmed || /^(?:data:|blob:|https?:|#)/i.test(trimmed)) {
        return match;
      }
      const asset = store.findAsset(cssDir, trimmed);
      if (!asset) return match;
      const dataUri = store.getDataUri(asset);
      return dataUri ? `url("${dataUri}")` : match;
    });
  }

  function parseOpf(collectedFiles, store) {
    const opfEntry = collectedFiles.find(
      (e) =>
        e.file.media_type === "application/oebps-package+xml" ||
        (e.file.full_path && e.file.full_path.toLowerCase().endsWith(".opf"))
    );
    if (!opfEntry) return null;

    const opfPath = normalizePath(opfEntry.file.full_path);
    const opfDir = dirname(opfPath);
    const xmlText = uint8ToString(opfEntry.fileContents);

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlText, "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) {
        return null;
      }

      const manifestById = new Map();
      const itemEls = doc.getElementsByTagName("item");
      for (let i = 0; i < itemEls.length; i++) {
        const el = itemEls[i];
        const id = el.getAttribute("id");
        const href = el.getAttribute("href");
        const mediaType = el.getAttribute("media-type") || "";
        const properties = el.getAttribute("properties") || "";
        if (id && href) {
          const resolvedPath = resolveRelativePath(opfDir, href);
          manifestById.set(id, { id, href, resolvedPath, mediaType, properties });
        }
      }

      const spinePaths = [];
      const itemrefEls = doc.getElementsByTagName("itemref");
      for (let i = 0; i < itemrefEls.length; i++) {
        const el = itemrefEls[i];
        const linear = el.getAttribute("linear");
        if (linear && linear.toLowerCase() === "no") continue;
        const idref = el.getAttribute("idref");
        const item = manifestById.get(idref);
        if (item) {
          const asset = store.findAsset(opfDir, item.href);
          if (asset) {
            spinePaths.push(asset);
          }
        }
      }

      const titleEl = doc.getElementsByTagName("dc:title")[0] || doc.getElementsByTagName("title")[0];
      const creatorEl = doc.getElementsByTagName("dc:creator")[0] || doc.getElementsByTagName("creator")[0];
      const langEl = doc.getElementsByTagName("dc:language")[0] || doc.getElementsByTagName("language")[0];

      return {
        title: titleEl ? titleEl.textContent.trim() : "",
        creator: creatorEl ? creatorEl.textContent.trim() : "",
        language: langEl ? langEl.textContent.trim() : "",
        spineRecords: spinePaths
      };
    } catch (err) {
      console.warn("PDF builder: failed to parse OPF, falling back to chapter list", err);
      return null;
    }
  }

  function parseHtmlDocument(rawHtml) {
    const parser = new DOMParser();
    // Use text/html parser so slightly non-XML-strict HTML fragments still parse cleanly
    return parser.parseFromString(rawHtml, "text/html");
  }

  function sanitizeCssForPrint(css) {
    // Prevent book stylesheets from locking viewport height or clipping pages during print
    return css
      .replace(/\bheight\s*:\s*100vh\b/gi, "height: auto")
      .replace(/\bmin-height\s*:\s*100vh\b/gi, "min-height: auto")
      .replace(/\bposition\s*:\s*fixed\b/gi, "position: static");
  }

  function buildPrintBaseCss() {
    return `
@page {
  size: A4;
  margin: 18mm 15mm 18mm 15mm;
}

* {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}

html, body {
  margin: 0;
  padding: 0;
  background: #ffffff !important;
  color: #111111;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 11pt;
  line-height: 1.5;
  width: 100%;
  height: auto !important;
  overflow: visible !important;
}

#pdf-book-root {
  max-width: 100%;
  margin: 0 auto;
}

.pdf-chapter {
  display: block;
  width: 100%;
  break-before: page;
  page-break-before: always;
}

.pdf-chapter:first-of-type {
  break-before: auto;
  page-break-before: auto;
}

h1, h2, h3, h4, h5, h6 {
  break-after: avoid;
  page-break-after: avoid;
}

figure, .figure, .callout, .tip, .note, .warning, .caution, blockquote, tr {
  break-inside: avoid;
  page-break-inside: avoid;
}

img, svg, canvas, video {
  max-width: 100% !important;
  height: auto !important;
  break-inside: avoid;
  page-break-inside: avoid;
}

pre, code, tt, kbd, samp {
  font-family: Consolas, "Courier New", monospace;
}

pre {
  white-space: pre-wrap !important;
  word-wrap: break-word !important;
  overflow-wrap: anywhere !important;
  overflow: visible !important;
  max-width: 100% !important;
  font-size: 8.5pt !important;
  line-height: 1.38 !important;
  padding: 8px 10px;
  border-radius: 4px;
}

table {
  max-width: 100% !important;
  border-collapse: collapse;
  font-size: 9.5pt;
  table-layout: auto;
  word-wrap: break-word;
}

a {
  text-decoration: none;
}

/* Fallback toolbar (only shown on screen if opened in manual print mode) */
.pdf-fallback-bar {
  position: sticky;
  top: 0;
  z-index: 99999;
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  background: #1a1a1a;
  color: #ffffff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.pdf-fallback-bar.visible {
  display: flex;
}

.pdf-fallback-btn {
  background: #d3002d;
  color: #ffffff;
  border: none;
  border-radius: 4px;
  padding: 8px 16px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.pdf-fallback-btn:hover {
  background: #a50023;
}

@media screen {
  body.manual-print-mode {
    background: #f0f0f0 !important;
  }
  body.manual-print-mode #pdf-book-root {
    max-width: 820px;
    background: #ffffff;
    padding: 36px 48px;
    margin: 24px auto;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
  }
}

@media print {
  .pdf-fallback-bar {
    display: none !important;
  }
  body.manual-print-mode {
    background: #ffffff !important;
  }
  body.manual-print-mode #pdf-book-root {
    max-width: none !important;
    padding: 0 !important;
    margin: 0 !important;
    box-shadow: none !important;
  }
}
`;
  }

  /**
   * Builds a complete, self-contained HTML string ready for Chromium printToPDF or window.print().
   * @param {Object} bookJson - Metadata returned by epub.getBookJson
   * @param {Array<{file: Object, fileContents: Uint8Array|ArrayBuffer}>} collectedFiles - Files collected via epub.getFileContents
   * @param {Object} [options]
   * @param {boolean} [options.manualPrint] - If true, shows the fallback print toolbar and triggers window.print()
   * @param {Function} [options.onProgress] - Optional callback({ step, current, total })
   * @returns {string} Complete HTML document
   */
  pdfBuilder.buildHtml = function (bookJson, collectedFiles, options = {}) {
    const store = buildAssetStore(collectedFiles);
    const opfInfo = parseOpf(collectedFiles, store);

    const bookTitle = (bookJson && bookJson.title) || (opfInfo && opfInfo.title) || "Ebook";
    const bookLang = (bookJson && bookJson.language) || (opfInfo && opfInfo.language) || "en";

    // Determine ordered spine documents
    let spineRecords = opfInfo && opfInfo.spineRecords && opfInfo.spineRecords.length > 0
      ? opfInfo.spineRecords
      : collectedFiles
          .filter((e) => e.file.kind === "chapter")
          .map((e) => store.byPath.get(normalizePath(e.file.full_path)))
          .filter(Boolean);

    // Deduplicate spine records while preserving order
    const seenPaths = new Set();
    spineRecords = spineRecords.filter((rec) => {
      if (seenPaths.has(rec.fullPath)) return false;
      seenPaths.add(rec.fullPath);
      return true;
    });

    // Map normalized chapter path -> chapter index for internal cross-chapter link resolution
    const chapterIndexByPath = new Map();
    spineRecords.forEach((rec, idx) => {
      chapterIndexByPath.set(rec.fullPath, idx);
      chapterIndexByPath.set(rec.fullPath.toLowerCase(), idx);
      if (rec.fullPath.startsWith("OEBPS/")) {
        const stripped = rec.fullPath.slice("OEBPS/".length);
        chapterIndexByPath.set(stripped, idx);
        chapterIndexByPath.set(stripped.toLowerCase(), idx);
      }
    });

    // Collect and rewrite book stylesheets
    const cssParts = [];
    const includedCssPaths = new Set();
    for (const entry of collectedFiles) {
      const normPath = normalizePath(entry.file.full_path);
      const isCss =
        entry.file.kind === "stylesheet" ||
        entry.file.media_type === "text/css" ||
        normPath.toLowerCase().endsWith(".css");
      if (isCss && !includedCssPaths.has(normPath)) {
        includedCssPaths.add(normPath);
        const rawCss = uint8ToString(entry.fileContents);
        const rewritten = sanitizeCssForPrint(rewriteCssUrls(rawCss, normPath, store));
        cssParts.push(`/* ${normPath} */\n${rewritten}`);
      }
    }

    const inlineStyles = [];
    const chapterSections = [];
    const total = spineRecords.length;

    for (let i = 0; i < total; i++) {
      if (options.onProgress) {
        options.onProgress({ step: "chapters", current: i + 1, total });
      }

      const rec = spineRecords[i];
      const chapDir = dirname(rec.fullPath);
      const chapPrefix = `ch${i}_`;
      const rawHtml = uint8ToString(rec.bytes);
      const doc = parseHtmlDocument(rawHtml);

      // Extract any inline <style> elements from chapter
      const styleEls = Array.from(doc.querySelectorAll("style"));
      for (const styleEl of styleEls) {
        const cssText = styleEl.textContent || "";
        if (cssText.trim()) {
          inlineStyles.push(sanitizeCssForPrint(rewriteCssUrls(cssText, rec.fullPath, store)));
        }
        styleEl.remove();
      }

      // Remove scripts, external stylesheet links, meta tags inside body
      doc.querySelectorAll("script, link, iframe, noscript").forEach((el) => el.remove());

      const rootEl = doc.body || doc.documentElement;
      if (!rootEl) continue;

      // Prefix IDs and anchor names to prevent cross-chapter collisions
      rootEl.querySelectorAll("[id]").forEach((el) => {
        const oldId = el.getAttribute("id");
        if (oldId && !oldId.startsWith(chapPrefix)) {
          el.setAttribute("id", chapPrefix + oldId);
        }
      });
      rootEl.querySelectorAll("a[name]").forEach((el) => {
        const oldName = el.getAttribute("name");
        if (oldName && !oldName.startsWith(chapPrefix)) {
          el.setAttribute("name", chapPrefix + oldName);
          if (!el.getAttribute("id")) {
            el.setAttribute("id", chapPrefix + oldName);
          }
        }
      });

      // Rewrite internal and cross-chapter links
      rootEl.querySelectorAll("a[href]").forEach((a) => {
        const href = (a.getAttribute("href") || "").trim();
        if (!href || /^(?:https?:|mailto:|tel:|javascript:)/i.test(href)) {
          return;
        }
        if (href.startsWith("#")) {
          const frag = href.slice(1);
          if (frag) a.setAttribute("href", `#${chapPrefix}${frag}`);
          return;
        }
        const hashIdx = href.indexOf("#");
        const targetPart = hashIdx === -1 ? href : href.slice(0, hashIdx);
        const fragPart = hashIdx === -1 ? "" : href.slice(hashIdx + 1);
        const resolvedTarget = resolveRelativePath(chapDir, targetPart);
        let targetIdx = chapterIndexByPath.get(resolvedTarget);
        if (targetIdx === undefined) {
          targetIdx = chapterIndexByPath.get(resolvedTarget.toLowerCase());
        }
        if (targetIdx === undefined && !resolvedTarget.startsWith("OEBPS/")) {
          targetIdx = chapterIndexByPath.get(("OEBPS/" + resolvedTarget).toLowerCase());
        }
        if (targetIdx !== undefined) {
          a.setAttribute(
            "href",
            fragPart ? `#ch${targetIdx}_${fragPart}` : `#pdf-chapter-${targetIdx}`
          );
        }
      });

      // Embed <img> assets as data URIs
      rootEl.querySelectorAll("img").forEach((img) => {
        const src = img.getAttribute("src");
        img.removeAttribute("srcset");
        img.removeAttribute("loading");
        if (src && !/^(?:data:|https?:|blob:)/i.test(src.trim())) {
          const asset = store.findAsset(chapDir, src);
          if (asset) {
            const dataUri = store.getDataUri(asset);
            if (dataUri) img.setAttribute("src", dataUri);
          }
        }
      });

      // Embed SVG <image href="..."> and <image xlink:href="...">
      rootEl.querySelectorAll("image").forEach((svgImg) => {
        const href = svgImg.getAttribute("href") || svgImg.getAttribute("xlink:href");
        if (href && !/^(?:data:|https?:|blob:)/i.test(href.trim())) {
          const asset = store.findAsset(chapDir, href);
          if (asset) {
            const dataUri = store.getDataUri(asset);
            if (dataUri) {
              svgImg.setAttribute("href", dataUri);
              if (svgImg.hasAttribute("xlink:href")) {
                svgImg.setAttribute("xlink:href", dataUri);
              }
            }
          }
        }
      });

      // Rewrite inline style="background-image: url(...)"
      rootEl.querySelectorAll("[style]").forEach((el) => {
        const styleVal = el.getAttribute("style");
        if (styleVal && /url\(/i.test(styleVal)) {
          el.setAttribute("style", rewriteCssUrls(styleVal, rec.fullPath, store));
        }
      });

      const contentHtml = rootEl.innerHTML.trim();
      if (contentHtml) {
        chapterSections.push(
          `<section id="pdf-chapter-${i}" class="pdf-chapter" data-source="${escapeHtml(rec.fullPath)}">${contentHtml}</section>`
        );
      }
    }

    const manualModeClass = options.manualPrint ? "manual-print-mode" : "";
    const barVisibleClass = options.manualPrint ? "visible" : "";
    const manualScript = options.manualPrint
      ? `<script>
window.addEventListener("load", function() {
  var btn = document.getElementById("pdf-manual-print-btn");
  if (btn) btn.addEventListener("click", function() { window.print(); });
  setTimeout(function() { window.print(); }, 600);
});
</script>`
      : "";

    const allBookCss = cssParts
      .concat(inlineStyles)
      .join("\n\n")
      .replace(/<\/style/gi, "<\\/style");

    return `<!DOCTYPE html>
<html lang="${escapeHtml(bookLang)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(bookTitle)}</title>
  <style id="book-styles">
${allBookCss}
  </style>
  <style id="pdf-print-overrides">
${buildPrintBaseCss()}
  </style>
</head>
<body class="${manualModeClass}">
  <div class="pdf-fallback-bar ${barVisibleClass}">
    <span><strong>${escapeHtml(bookTitle)}</strong> — Use "Save as PDF" / "Salvar como PDF" (ative "Gráficos de segundo plano" para manter cores).</span>
    <button id="pdf-manual-print-btn" class="pdf-fallback-btn" type="button">Salvar como PDF (Ctrl+P)</button>
  </div>
  <main id="pdf-book-root">
${chapterSections.join("\n")}
  </main>
  ${manualScript}
</body>
</html>`;
  };

  return pdfBuilder;
});
