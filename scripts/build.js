// Build script: scan educational HTML files and produce contents/manifest.json
// Each source HTML embeds its learning data as JS literals (const T, S, F, Q, CS, FIG, M, D...).
// We extract them per file -> subject -> chapters -> content categories.
const fs = require('fs')
const path = require('path')
const { parseJsLiteral } = require('./js-literal')

const ROOT = path.resolve(__dirname, '..')
const SOURCE = path.join(ROOT, 'mysrc')
const CONTENTS = path.join(ROOT, 'contents')
fs.mkdirSync(CONTENTS, { recursive: true })

const pythonKeywords = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
  'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from',
  'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield'
])

function codeIdentifiers(code) {
  const withoutCommentsAndStrings = code
    .replace(/#[^\n]*/g, ' ')
    .replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ')
  const functionNames = new Set(
    [...withoutCommentsAndStrings.matchAll(/\bdef\s+([A-Za-z_]\w*)/g)]
      .map(match => match[1])
  )
  return [...new Set(
    [...withoutCommentsAndStrings.matchAll(/\b[A-Za-z_]\w*\b/g)]
      .map(match => match[0])
      .filter(token =>
        token.length > 2 &&
        !pythonKeywords.has(token) &&
        !functionNames.has(token)
      )
  )]
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

// ponytail: pattern -> label map emitted per assignment; server scores vs it. One source, no dup.
const assessmentPatterns = [
  ['fungsi (def)', /\bdef\s+/],
  ['perulangan', /\b(?:for|while)\b/],
  ['kondisi (if)', /\bif\b/],
  ['penanganan error', /\b(?:try|except|raise)\b/],
  ['pemrosesan data', /\b(?:open|Path|csv|json|DictReader|float)\b/],
  ['keluaran (output)', /\b(?:return|print|write|show)\b/],
  ['visualisasi', /\b(?:plt|matplotlib)\b/],
  ['validasi/logging', /\b(?:assert|logging|warning|ValueError|FileNotFoundError)\b/]
]

function createAssessmentParams(task) {
  const code = task.model || task.modelInline || ''
  return {
    referenceTokens: codeIdentifiers(code),
    expectedFeatures: assessmentPatterns
      .filter(([, pattern]) => pattern.test(code))
      .map(([name]) => name),
    featurePatterns: assessmentPatterns.map(([name, pattern]) => [name, pattern.source]),
    referenceLineCount: code.split(/\r?\n/).filter(line => line.trim()).length
  }
}

// ---------- small JS-literal extractor ----------
// Scans a script text for top-level `const NAME = <literal>;` declarations.
// Handles nested arrays/objects and quoted strings (incl. escapes).
function extractConsts(scriptText) {
  const out = {}
  const dataNames = new Set([
    'T',
    'S',
    'M',
    'D',
    'FIG',
    'F',
    'Q',
    'QX',
    'CS',
    'Q_DOC',
    'Q_MAIN',
    'RIS',
    'SRC',
    'ESS',
    'ESSAY',
    'CALC',
    'SELF',
    'QBIMG',
    'CHEAT',
    'GLOS',
    'EX',
    'ESAI',
    'HITUNG',
    'ISIAN',
    'IMPL',
    'KASUS',
  ])
  const re = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*/g
  let m
  while ((m = re.exec(scriptText))) {
    const name = m[1]
    if (!dataNames.has(name)) continue
    let i = m.index + m[0].length
    let value
    try {
      value = readLiteral(scriptText, i)
    } catch (e) {
      throw new Error(`Could not read source field ${name}: ${e.message}`)
    }
    if (!value) continue
    const src = value.src
    try {
      out[name] = parseJsLiteral(src)
    } catch (e) {
      throw new Error(`Could not import source field ${name}: ${e.message}`)
    }
    re.lastIndex = value.end
  }
  return out
}

function readLiteral(s, start) {
  const first = s[start]
  if (first === '{' || first === '[') return readBraced(s, start)
  if (first !== '"' && first !== "'" && first !== '`') return null

  for (let i = start + 1; i < s.length; i++) {
    if (s[i] === '\\') {
      i++
      continue
    }
    if (first === '`' && s[i] === '$' && s[i + 1] === '{') {
      throw new Error('interpolated template literals are not supported')
    }
    if (s[i] === first) return { src: s.slice(start, i + 1), end: i + 1 }
  }
  throw new Error('unterminated string literal')
}

function readBraced(s, start) {
  // start points at { or [
  const open = s[start]
  const close = open === '{' ? '}' : ']'
  let depth = 0
  let i = start
  let inStr = false
  let strChar = null
  while (i < s.length) {
    const ch = s[i]
    if (inStr) {
      if (ch === '\\') {
        i += 2
        continue
      }
      if (ch === strChar) inStr = false
      i++
      continue
    }
    if (ch === '"' || ch === "'") {
      inStr = true
      strChar = ch
      i++
      continue
    }
    if (ch === open) depth++
    else if (ch === close) {
      depth--
      if (depth === 0) return { src: s.slice(start, i + 1), end: i + 1 }
    }
    i++
  }
  return { src: s.slice(start), end: s.length }
}

// Write base64 data-URI images to public/assets/<dir>/, return web path.
// ponytail: fixed paths + server cache beat manifest bloat; no content hashing.
function extractImages(images, dir, slug, chapterSlug) {
  return images.map((img, idx) => {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(img.src || '')
    if (!match) return img
    const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg' }[match[1]] || '.bin'
    const fileName = `${slug}-${chapterSlug}-${idx}${ext}`
    const targetDir = path.join(ROOT, 'public', 'assets', dir)
    fs.mkdirSync(targetDir, { recursive: true })
    fs.writeFileSync(path.join(targetDir, fileName), Buffer.from(match[2], 'base64'))
    return { caption: img.caption, src: `/assets/${dir}/${fileName}` }
  })
}

function collectSourceFiles() {
  if (!fs.existsSync(SOURCE)) {
    return []
  }

  const files = fs
    .readdirSync(SOURCE)
    .filter((f) => /^Belajar_.*\.html$/i.test(f))
    .map((f) => ({ relative: f, full: path.join(SOURCE, f) }))
  const v2 = path.join(SOURCE, 'v2')
  if (fs.existsSync(v2)) {
    for (const folder of fs.readdirSync(v2, { withFileTypes: true })) {
      if (!folder.isDirectory() || folder.name.startsWith('_')) continue
      const directory = path.join(v2, folder.name)
      for (const file of fs.readdirSync(directory)) {
        if (/^Belajar_.*\.html$/i.test(file)) {
          files.push({
            relative: path.join('v2', folder.name, file),
            full: path.join(directory, file),
          })
        }
      }
    }
  }
  return files
}

const files = collectSourceFiles()

if (files.length === 0) {
  const manifestPath = path.join(CONTENTS, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`No source HTML files or generated manifest found in ${ROOT}`)
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  if (!Array.isArray(manifest.subjects)) {
    throw new Error(`Invalid generated manifest: ${manifestPath}`)
  }
  console.log('No source HTML files found; using the committed manifest.')
  process.exit(0)
}

console.log('Found source files:', files)

const subjects = []

for (const sourceFile of files) {
  const { relative: file, full } = sourceFile
  const html = fs.readFileSync(full, 'utf8')
  const scripts = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/g) || []
  const scriptText = scripts.join('\n')

  let data = extractConsts(scriptText)
  if (/dasprog/i.test(file)) {
    const extractedDataPath = path.join(
      SOURCE,
      'v2',
      '_extract',
      'dasprog_webdata.json'
    )
    if (fs.existsSync(extractedDataPath)) {
      data = JSON.parse(fs.readFileSync(extractedDataPath, 'utf8'))
    }
  }

  // Subject name: from <title>, fallback to filename
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
  let subjectName = titleMatch
    ? titleMatch[1].trim()
    : file.replace(/\.html$/i, '')
  // strip "Belajar " prefix and "Gabungan" suffix for a cleaner subject name
  subjectName = subjectName
    .replace(/^(Belajar|UAS)\s+/i, '')
    .replace(/\s+—\s+.*$/, '')
    .replace(/\s+–\s+.*$/, '')
    .replace(/\\u201[34].*$/i, '')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s*\(GFM-\d+\)/i, '')
    .replace(/\s*Gabungan\s*$/i, '')
    .trim()

  const slug = slugify(subjectName)

  const T = data.T || [] // chapter titles
  const S = data.S || [] // materi quick points per chapter
  const M = data.M || [] // penjelasan mendalam per chapter
  const D = data.D || [] // pendalaman per chapter
  const FIG = data.FIG || {} // images per chapter
  const F = data.F || [] // flashcards: [chapterIdx, front, back]
  const Q = data.Q || [...(data.Q_DOC || []), ...(data.Q_MAIN || [])]
  const QX = data.QX || [] // supplemental questions, merged into their chapter
  if (data.CS !== undefined && !Array.isArray(data.CS)) {
    throw new Error(`Expected CS to be a list for ${subjectName}.`)
  }
  if (data.CHEAT !== undefined && typeof data.CHEAT !== 'string') {
    throw new Error(`Expected CHEAT to be HTML text for ${subjectName}.`)
  }
  if (data.GLOS !== undefined && !Array.isArray(data.GLOS)) {
    throw new Error(`Expected GLOS to be a list for ${subjectName}.`)
  }
  const CS = data.CS || [] // cheatsheet: [title, body, keypoint]
  const globalCheatsheet =
    Array.isArray(CS) &&
    CS[0] &&
    (CS[0].fx || /semua bab/i.test(CS[0].h || CS[0][0] || ''))
  const toCheatsheet = (entry) => {
    if (!entry) return null
    if (entry.fx) {
      return {
        title: entry.h,
        body: entry.fx.join('\n'),
        keypoint: entry.kp,
      }
    }
    return Array.isArray(entry)
      ? { title: entry[0], body: entry[1], keypoint: entry[2] }
      : null
  }
  const rawCheatsheet =
    typeof data.CHEAT === 'string' ? data.CHEAT.trim() : ''
  const glossaryHtml = Array.isArray(data.GLOS) && data.GLOS.length
    ? `<div class="cs-card glossary-card"><h3>Glosarium (${data.GLOS.length} istilah)</h3><div class="tblwrap"><table class="t"><tr><th>Istilah</th><th>Pengertian singkat</th></tr>${data.GLOS.map(([term, definition]) => `<tr><td><b>${escapeHtml(term)}</b></td><td>${escapeHtml(definition)}</td></tr>`).join('')}</table></div></div>`
    : ''
  const sourceCheatsheetHtml = rawCheatsheet + glossaryHtml
  const subjectCheatsheet = sourceCheatsheetHtml
    ? {
        title: 'Ringkasan lengkap',
        bodyHtml: sourceCheatsheetHtml,
      }
    : globalCheatsheet
      ? toCheatsheet(CS[0])
      : null
  const cheatsheetCount = CS.length || (sourceCheatsheetHtml ? 1 : 0)
  const supplementaryParts = []
  if (data.RIS) {
    if (typeof data.RIS !== 'string') {
      throw new Error(`Expected RIS to be HTML text for ${subjectName}.`)
    }
    supplementaryParts.push(data.RIS)
  }
  if (data.SRC && !Array.isArray(data.SRC)) {
    throw new Error(`Expected SRC to be a list for ${subjectName}.`)
  }
  if (data.SRC && data.SRC.length) {
    supplementaryParts.push(
      `<section class="source-references"><h3>Daftar sumber</h3><ul>${data.SRC.map((source) => `<li>${source}</li>`).join('')}</ul></section>`
    )
  }
  const supplementaryMaterials = supplementaryParts.join('')

  const quizImageById = new Map()
  if (data.QBIMG) {
    if (typeof data.QBIMG !== 'object' || Array.isArray(data.QBIMG)) {
      throw new Error(`Expected QBIMG to be an image map for ${subjectName}.`)
    }
    const imageEntries = Object.entries(data.QBIMG)
    const images = imageEntries.map(([id, image]) => {
      const [caption, src] = Array.isArray(image)
        ? image
        : [image && image.caption, image && image.src]
      if (typeof caption !== 'string' || typeof src !== 'string') {
        throw new Error(`Invalid QBIMG entry "${id}" for ${subjectName}.`)
      }
      return { caption, src }
    })
    const extractedImages = extractImages(images, slug, slug, 'quiz')
    imageEntries.forEach(([id], index) => {
      quizImageById.set(id, extractedImages[index])
    })
  }

  console.log(`\n== ${subjectName} (${slug})`)
  console.log(
    `   chapters=${T.length} materi(S)=${S.length} deep(M)=${M.length} pendalaman(D)=${D.length} figs=${Object.keys(FIG).length} fc=${F.length} quiz source=${Q.length + QX.length} cs=${cheatsheetCount}`
  )

  const chapters = []
  for (let i = 0; i < T.length; i++) {
    const materi = []
    if (S[i]) materi.push({ type: 'poin', title: 'Poin Cepat', items: S[i] })
    if (M[i])
      materi.push({
        type: 'mendalam',
        title: 'Penjelasan Mendalam',
        blocks: M[i],
      })
    if (D[i])
      materi.push({
        type: 'pendalaman',
        title: 'Pendalaman (di luar materi)',
        items: D[i],
      })
    const imgs = FIG[String(i)] || FIG[i] || []
    const flashcards = F.filter((f) => f[0] == i).map((f) => ({
      front: f[1],
      back: f[2],
    }))
    const quiz = [...Q, ...QX]
      .filter((q) => q[0] == i)
      .map((q) => {
        const question = {
          type: 'choice',
          question: q[1],
          options: (q[2] || []).map((option) =>
            String(option).replace(/^[A-D]\.\s*/, '')
          ),
          answer: q[3],
          explanation: q[4],
        }
        const image = q[6] == null ? null : quizImageById.get(String(q[6]))
        if (image) {
          question.image = image.src
          question.imageAlt = image.caption
        }
        return question
      })
    const sheetIndex = globalCheatsheet ? i + 1 : i
    const cheatsheet = toCheatsheet(
      globalCheatsheet && sheetIndex === 0 ? null : CS[sheetIndex]
    )

    chapters.push({
      slug: slugify(T[i]),
      title: T[i],
      order: i,
      materi,
      cheatsheet,
      flashcards,
      quiz,
      images: extractImages(imgs.map((img) => ({ caption: img[0], src: img[1] })), slug, slug, slugify(T[i])),
    })
  }

  const assessmentParams = []
  const playgroundAssignments = []
  const appendEssay = (chapterIndex, label, question, explanation) => {
    const chapter = chapters[chapterIndex]
    if (!chapter) {
      throw new Error(`Essay "${label}" references missing chapter ${chapterIndex}.`)
    }
    if (typeof question !== 'string' || !question.trim()) {
      throw new Error(`Essay "${label}" is missing its question text.`)
    }
    chapter.quiz.push({
      type: 'essay',
      label,
      question,
      explanation: explanation || '',
    })
  }

  for (const exercise of data.SELF || []) {
    appendEssay(
      Number(exercise.bab) - 1,
      exercise.title,
      exercise.q,
      exercise.ans
    )
  }
  for (const [chapterIndex, title, question, explanation] of data.ESSAY || []) {
    appendEssay(chapterIndex, title, question, explanation)
  }
  for (const [id, chapterNumber, title, question, criteria, scoring] of data.ESS || []) {
    const rubric = Array.isArray(criteria)
      ? criteria.map((item) => `- ${item}`).join('\n')
      : criteria
    appendEssay(
      Number(chapterNumber) - 1,
      `Esai ${id} — ${title}`,
      question,
      [`Poin penilaian:\n${rubric || ''}`, scoring].filter(Boolean).join('\n\n')
    )
  }
  for (const exercise of data.ESAI || []) {
    appendEssay(
      exercise.t,
      exercise.judul,
      exercise.soal,
      exercise.model
    )
  }
  for (const entry of data.CALC || []) {
    if (!Array.isArray(entry)) {
      throw new Error(`Invalid CALC entry for ${subjectName}.`)
    }
    if (Array.isArray(entry[3])) {
      const [chapterIndex, title, question, steps, answer] = entry
      appendEssay(
        chapterIndex,
        title,
        question,
        [...steps, answer].filter(Boolean).join('\n')
      )
    } else {
      const [id, chapterNumber, title, question, steps, answer] = entry
      appendEssay(
        Number(chapterNumber) - 1,
        `Perhitungan ${id} — ${title}`,
        question,
        [...(steps || []), answer].filter(Boolean).join('\n')
      )
    }
  }
  for (const exercise of data.HITUNG || []) {
    appendEssay(
      exercise.t,
      exercise.judul,
      exercise.soal,
      [
        exercise.data ? `Data diketahui: ${exercise.data}` : '',
        ...(exercise.langkah || []),
        exercise.jawaban ? `Jawaban: ${exercise.jawaban}` : '',
        exercise.catatan ? `Catatan: ${exercise.catatan}` : '',
      ].filter(Boolean).join('\n')
    )
  }

  if (slug === 'dasar-dasar-pemrograman') {
    const fillBlankExercises = data.ISIAN || []
    for (const [index, exercise] of fillBlankExercises.entries()) {
      const chapter = chapters[exercise.t]
      if (!chapter) {
        throw new Error(`Fill-in exercise ${index + 1} references missing chapter ${exercise.t}.`)
      }
      chapter.quiz.push({
        id: `dasprog-isian-${index + 1}`,
        type: 'code-fill',
        label: exercise.judul,
        question: exercise.instruksi,
        code: exercise.kode,
        blanks: exercise.blanks,
        explanation: exercise.pemb
      })
    }

    for (const [kind, exercises] of [
      ['case', data.KASUS || []],
      ['implementation', data.IMPL || []]
    ]) {
      for (const [index, exercise] of exercises.entries()) {
        const chapter = chapters[exercise.t]
        if (!chapter) {
          throw new Error(`${kind} assignment ${index + 1} references missing chapter ${exercise.t}.`)
        }
        if (!exercise.model) {
          throw new Error(`${kind} assignment ${index + 1} is missing its reference solution.`)
        }
        const id = `dasprog-${kind}-${index + 1}`
        playgroundAssignments.push({
          id,
          type: kind,
          label: exercise.judul,
          question: exercise.soal,
          chapterOrder: chapter.order,
          chapterTitle: chapter.title
        })
        assessmentParams.push({
          id,
          ...createAssessmentParams(exercise)
        })
      }
    }
    const sourceExercises = data.EX || []
    const exerciseTypes = sourceExercises.reduce((types, exercise) => {
      types[exercise.jenis] = (types[exercise.jenis] || 0) + 1
      return types
    }, {})
    if (
      exerciseTypes['isian-kode'] !== fillBlankExercises.length ||
      exerciseTypes.implementasi !== (data.IMPL || []).length ||
      exerciseTypes['studi kasus'] !== (data.KASUS || []).length
    ) {
      throw new Error('Dasprog EX, ISIAN, IMPL, and KASUS source counts do not match.')
    }
    for (const exercise of sourceExercises) {
      if (exercise.jenis === 'isian-kode' || exercise.jenis === 'implementasi' || exercise.jenis === 'studi kasus') {
        continue
      }
      if (exercise.jenis !== 'pengayaan web') {
        throw new Error(`Unsupported Dasprog exercise type "${exercise.jenis}".`)
      }
      const chapter = chapters[exercise.bab]
      if (!chapter) {
        throw new Error(`Dasprog enrichment "${exercise.judul}" references missing chapter ${exercise.bab}.`)
      }
      if (!exercise.model && !exercise.modelInline) {
        throw new Error(`Dasprog enrichment "${exercise.judul}" is missing its reference solution.`)
      }
      const id = `dasprog-enrichment-${playgroundAssignments.length + 1}`
      playgroundAssignments.push({
        id,
        type: 'implementation',
        label: exercise.judul,
        question: exercise.instruksi.replace(/Kerangka dan petunjuk ada di bawah\.?/gi, '').trim(),
        chapterOrder: chapter.order,
        chapterTitle: chapter.title
      })
      assessmentParams.push({
        id,
        ...createAssessmentParams(exercise)
      })
    }
  }

  const subject = {
    name: subjectName,
    slug,
    source: file,
    chapterCount: chapters.length,
    cheatsheet: subjectCheatsheet,
    chapters,
  }
  if (supplementaryMaterials) {
    subject.supplementaryMaterials = supplementaryMaterials
  }
  if (assessmentParams.length) subject.assessmentParams = assessmentParams
  if (playgroundAssignments.length) {
    subject.playgroundAssignments = playgroundAssignments
  }
  subjects.push(subject)
}

// Frozen extras (were docx-imported; now plain data appended at build).
const plantProtection = subjects.find(s => s.slug === 'plant-protection')
const extraPath = path.join(CONTENTS, 'plant-protection-extra.json')
if (plantProtection && fs.existsSync(extraPath)) {
  const extras = JSON.parse(fs.readFileSync(extraPath, 'utf8'))
  for (const { chapterOrder, ...question } of extras) {
    const chapter = plantProtection.chapters[chapterOrder]
    if (!chapter) throw new Error(`plant-protection-extra: missing chapter ${chapterOrder + 1}`)
    chapter.quiz.push(question)
  }
  console.log(`Imported ${extras.length} frozen Plant Protection questions.`)
}

const manifest = { subjects }
const assetDirectory = path.join(ROOT, 'public', 'assets')
const referencedImages = new Set()

for (const subject of subjects) {
  for (const chapter of subject.chapters) {
    for (const image of chapter.images) referencedImages.add(image.src)
    for (const question of chapter.quiz) {
      if (question.image) referencedImages.add(question.image)
    }
  }
}

// shortcut: pruning relies on the extractor's filename pattern; revisit if it changes.
if (fs.existsSync(assetDirectory)) {
  for (const directory of fs.readdirSync(assetDirectory, { withFileTypes: true })) {
    if (!directory.isDirectory()) continue
    const directoryPath = path.join(assetDirectory, directory.name)
    for (const file of fs.readdirSync(directoryPath, { withFileTypes: true })) {
      if (
        !file.isFile() ||
        !file.name.startsWith(`${directory.name}-`) ||
        !/-\d+\.(?:jpg|jpeg|png|gif|webp|svg|bin)$/i.test(file.name)
      ) {
        continue
      }
      if (!referencedImages.has(`/assets/${directory.name}/${file.name}`)) {
        fs.unlinkSync(path.join(directoryPath, file.name))
      }
    }
    if (fs.readdirSync(directoryPath).length === 0) fs.rmdirSync(directoryPath)
  }
}

fs.writeFileSync(
  path.join(CONTENTS, 'manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
)

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

console.log(
  `\nManifest written: contents/manifest.json (${subjects.length} subjects)`
)
