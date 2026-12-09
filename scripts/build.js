// Build script: scan educational HTML files and produce contents/manifest.json
// Each source HTML embeds its learning data as JS literals (const T, S, F, Q, CS, FIG, M, D...).
// We extract them per file -> subject -> chapters -> content categories.
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const CONTENTS = path.join(ROOT, "contents");
fs.mkdirSync(CONTENTS, { recursive: true });

// ---------- small JS-literal extractor ----------
// Scans a script text for top-level `const NAME = <literal>;` declarations.
// Handles nested arrays/objects and quoted strings (incl. escapes).
function extractConsts(scriptText) {
  const out = {};
  const re = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*/g;
  let m;
  while ((m = re.exec(scriptText))) {
    const name = m[1];
    let i = m.index + m[0].length;
    let value;
    if (scriptText[i] === "{") {
      value = readBraced(scriptText, i);
    } else if (scriptText[i] === "[") {
      value = readBraced(scriptText, i);
    } else if (scriptText[i] === '"' || scriptText[i] === "'") {
      value = readString(scriptText, i);
    } else {
      continue; // not a simple literal we care about
    }
    // value includes trailing ";"
    const src = value.src;
    try {
      out[name] = eval("(" + src + ")"); // data literals only: arrays/objects/strings
    } catch (e) {
      console.warn(`  [skip] ${name}: ${e.message}`);
    }
    re.lastIndex = value.end;
  }
  return out;
}

function readBraced(s, start) {
  // start points at { or [
  const open = s[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let i = start;
  let inStr = false;
  let strChar = null;
  while (i < s.length) {
    const ch = s[i];
    const prev = i > 0 ? s[i - 1] : "";
    if (inStr) {
      if (ch === "\\") { i += 2; continue; }
      if (ch === strChar) inStr = false;
      i++; continue;
    }
    if (ch === '"' || ch === "'") { inStr = true; strChar = ch; i++; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) return { src: s.slice(start, i + 1), end: i + 1 }; }
    i++;
  }
  return { src: s.slice(start), end: s.length };
}

function readString(s, start) {
  const q = s[start];
  let i = start + 1;
  while (i < s.length) {
    if (s[i] === "\\") { i += 2; continue; }
    if (s[i] === q) return { src: s.slice(start, i + 1), end: i + 1 };
    i++;
  }
  return { src: s.slice(start), end: s.length };
}

// ---------- read & strip HTML ----------
function stripHtml(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (_, body) => body).replace(/<[^>]+>/g, " ");
}

const files = fs.readdirSync(ROOT).filter(f => f.toLowerCase().endsWith(".html"));
console.log("Found source files:", files);

if (files.length === 0) {
  const manifestPath = path.join(CONTENTS, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`No source HTML files or existing manifest found in ${ROOT}`);
  }
  console.warn("No source HTML files found; keeping the existing contents/manifest.json.");
  process.exit(0);
}

const subjects = [];

for (const file of files) {
  const full = path.join(ROOT, file);
  const html = fs.readFileSync(full, "utf8");
  const scripts = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/g) || [];
  const scriptText = scripts.join("\n");
  const data = extractConsts(scriptText);

  // Subject name: from <title>, fallback to filename
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  let subjectName = titleMatch ? titleMatch[1].trim() : file.replace(/\.html$/i, "");
  // strip "Belajar " prefix and "Gabungan" suffix for a cleaner subject name
  subjectName = subjectName
    .replace(/^(Belajar|UAS)\s+/i, "")
    .replace(/\s*Gabungan\s*$/i, "")
    .replace(/\s*-\s*.*$/, "")
    .replace(/[—–]$/, "")
    .trim();

  const slug = slugify(subjectName);

  const T = data.T || [];        // chapter titles
  const S = data.S || [];        // materi quick points per chapter
  const M = data.M || [];        // penjelasan mendalam per chapter
  const D = data.D || [];        // pendalaman per chapter
  const FIG = data.FIG || {};    // images per chapter
  const F = data.F || [];        // flashcards: [chapterIdx, front, back]
  const Q = data.Q || [];        // quiz: [chapterIdx, question, options[], correctIdx, explanation]
  const CS = data.CS || [];      // cheatsheet: [title, body, keypoint]

  console.log(`\n== ${subjectName} (${slug})`);
  console.log(`   chapters=${T.length} materi(S)=${S.length} deep(M)=${M.length} pendalaman(D)=${D.length} figs=${Object.keys(FIG).length} fc=${F.length} quiz=${Q.length} cs=${CS.length}`);

  const chapters = [];
  for (let i = 0; i < T.length; i++) {
    const materi = [];
    if (S[i]) materi.push({ type: "poin", title: "Poin Cepat", items: S[i] });
    if (M[i]) materi.push({ type: "mendalam", title: "Penjelasan Mendalam", blocks: M[i] });
    if (D[i]) materi.push({ type: "pendalaman", title: "Pendalaman (di luar materi)", items: D[i] });
    const imgs = FIG[String(i)] || FIG[i] || [];
    const flashcards = F.filter(f => f[0] == i).map(f => ({ front: f[1], back: f[2] }));
    const quiz = Q.filter(q => q[0] == i).map(q => ({
      question: q[1],
      options: q[2],
      answer: q[3],
      explanation: q[4]
    }));
    const cheatsheet = CS[i] ? { title: CS[i][0], body: CS[i][1], keypoint: CS[i][2] } : null;

    chapters.push({
      slug: slugify(T[i]),
      title: T[i],
      order: i,
      materi,
      cheatsheet,
      flashcards,
      quiz,
      images: imgs.map(img => ({ caption: img[0], src: img[1] }))
    });
  }

  subjects.push({
    name: subjectName,
    slug,
    source: file,
    chapterCount: chapters.length,
    chapters
  });
}

// Also detect any unrecognized files (non-html) to report
const allFiles = fs.readdirSync(ROOT);
const nonHtml = allFiles.filter(f => !f.toLowerCase().endsWith(".html") && !f.startsWith(".") && f !== "node_modules" && f !== "contents" && f !== "public" && f !== "scripts" && f !== "package.json" && f !== "package-lock.json" && f !== "server.js");

const manifest = {
  generatedAt: new Date().toISOString(),
  sourceFiles: files,
  subjectCount: subjects.length,
  subjects,
  unclassified: nonHtml
};

fs.writeFileSync(path.join(CONTENTS, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

console.log(`\nManifest written: contents/manifest.json (${subjects.length} subjects)`);
