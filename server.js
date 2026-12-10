const express = require('express')
const fs = require('fs')
const path = require('path')

const app = express()
const PORT = process.env.PORT || 3000
const ROOT = process.cwd()
const MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'contents', 'manifest.json'), 'utf8')
)

app.use(express.static(path.join(ROOT, 'public')))

// Subject lookup by slug
const subjectsBySlug = {}
for (const s of MANIFEST.subjects) subjectsBySlug[s.slug] = s

function siteHeader(backHref, backText) {
  return `
    <header class="site-header">
      <div class="header-inner">
        <a class="brand" href="/" aria-label="Sagenk Stud beranda"><span class="brand-mark" aria-hidden="true">?</span><span class="brand-name">Sagenk Stud</span></a>
        <a class="btn btn-secondary header-back" href="${backHref}"><span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>${backText}</a>
      </div>
    </header>`
}

function courseCard(subject) {
  const firstPoint =
    subject.chapters[0] &&
    subject.chapters[0].materi.find((item) => item.type === 'poin')
  const firstText = firstPoint && textItems(firstPoint.items)[0]
  const summary = firstText
    ? firstText.split(/[.!?]/)[0] + '.'
    : `${subject.chapterCount} bab materi belajar tersedia.`
  return `
    <a href="/mapel/${subject.slug}" class="course-card">
      <div class="course-card-copy">
        <div class="course-card-top">
          <span class="course-code">${String(subject.chapterCount).padStart(2, '0')} BAB</span>
          <span class="material-symbols-outlined card-arrow" aria-hidden="true">arrow_outward</span>
        </div>
        <h2>${subject.name}</h2>
        <p>${summary}</p>
      </div>
      <div class="course-card-meta">
        <span>Materi</span><span>Cheat Sheet</span><span>Flash Card</span><span>Latihan Soal</span>
      </div>
    </a>`
}

// ---------- API ----------
app.get('/api/manifest', (req, res) => res.json(MANIFEST))
app.get('/api/subjects', (req, res) => res.json(MANIFEST.subjects))
app.get('/api/subject/:slug', (req, res) => {
  const s = subjectsBySlug[req.params.slug]
  if (!s) return res.status(404).json({ error: 'subject not found' })
  res.json(s)
})
app.get('/api/subject/:slug/bab/:bab', (req, res) => {
  const s = subjectsBySlug[req.params.slug]
  if (!s) return res.status(404).json({ error: 'subject not found' })
  const ch = s.chapters.find((c) => c.slug === req.params.bab)
  if (!ch) return res.status(404).json({ error: 'chapter not found' })
  res.json(ch)
})

// ---------- Pages (server-rendered shell with data injected) ----------
function shell(title, body, dataId, data) {
  const script = data
    ? `<script id="${dataId}" type="application/json">${JSON.stringify(data)}</script>`
    : ''
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Geist:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet"><link rel="stylesheet" href="/style.css"></head><body>${body}${script}<script src="/app.js"></script></body></html>`
}

function textItems(items) {
  return items
    .flat(Infinity)
    .filter((item) => typeof item === 'string' && item.trim())
}

app.get('/', (req, res) => {
  res.send(
    shell(
      'Sagenk Stud',
      `
    <main class="home-shell bg-tech-grid">
      <div class="home-layout">
        <section class="home-copy">
          <div class="home-tag"><span class="material-symbols-outlined text-secondary" aria-hidden="true">menu_book</span><span class="font-mono">SAGENK STUD</span></div>
          <div class="home-intro">
            <h1>Pusat Bahan Belajarmu.</h1>
            <p>Kumpulan materi kuliah, cheat sheet, flash card, dan latihan soal free to use. <br> *Part of Studisia.</p>
          </div>
          <div class="home-actions">
            <a href="/mata-pelajaran" class="btn"><span>Masuk ke Pilihan Mata Kuliah</span><span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a>
            <a href="/support-kreator" class="btn btn-secondary"><span class="material-symbols-outlined text-secondary" aria-hidden="true">qr_code_2</span><span>Support Kreator</span></a>
          </div>
          <div class="social-row">
            <span class="social-caption">Dibuat oleh Kreator · Terhubung di:</span>
            <nav aria-label="Sosial media kreator">
              <a href="https://github.com/AirlanggaSP/" target="_blank" rel="noopener noreferrer"><span class="material-symbols-outlined" aria-hidden="true">code</span>GitHub</a>
              <a href="https://instagram.com/erlangg.sp/" target="_blank" rel="noopener noreferrer"><span class="material-symbols-outlined" aria-hidden="true">photo_camera</span>Instagram</a>
            </nav>
          </div>
        </section>
        <aside class="home-art" aria-label="Ilustrasi dekoratif belajar">
          <div class="art-frame">
            <img class="farm-art" src="/assets/homeimg.jpg" alt="Smart farmer">
          </div>
        </aside>
      </div>
    </main>`
    )
  )
})

app.get('/mata-pelajaran', (req, res) => {
  const cards = MANIFEST.subjects.map((subject) => courseCard(subject)).join('')
  res.send(
    shell(
      'Mata Pelajaran',
      `
    ${siteHeader('/', 'Kembali ke Home')}
    <main class="page-main course-list-page">
      <section class="page-intro">
        <span class="font-mono text-secondary">DAFTAR MATA KULIAH</span>
        <h1>Pilih Mata Kuliah</h1>
        <p>Setiap mata kuliah berisi materi inti, cheat sheet rumus, flash card, dan latihan soal.</p>
      </section>
      <section class="course-grid" aria-label="Daftar mata kuliah">${cards}</section>
    </main>`
    )
  )
})

app.get('/mapel/:slug', (req, res) => {
  const s = subjectsBySlug[req.params.slug]
  if (!s) return res.status(404).send('Subject not found')
  res.send(renderCoursePage(s, req.query.tab || 'materi', null))
})

app.get('/mapel/:slug/bab/:bab', (req, res) => {
  const s = subjectsBySlug[req.params.slug]
  if (!s) return res.status(404).send('Subject not found')
  const ch = s.chapters.find((c) => c.slug === req.params.bab)
  if (!ch) return res.status(404).send('Chapter not found')
  res.send(renderCoursePage(s, req.query.tab || 'materi', ch.slug))
})

app.get('/course-image/:subject/:chapter/:index', (req, res) => {
  const subject = subjectsBySlug[req.params.subject]
  const chapter =
    subject && subject.chapters.find((item) => item.slug === req.params.chapter)
  const index = Number(req.params.index)
  const image =
    chapter && chapter.images && Number.isInteger(index) && index >= 0
      ? chapter.images[index]
      : null
  const match =
    image &&
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(image.src)
  if (!match) return res.status(404).send('Image not found')
  res.set('Cache-Control', 'public, max-age=3600')
  res.type(match[1]).send(Buffer.from(match[2], 'base64'))
})

app.get('/support-kreator', (req, res) => {
  res.send(
    shell(
      'Support Kreator — Sagenk Stud',
      `
    ${siteHeader('/', 'Kembali ke Home')}
    <main class="page-main support-page">
      <div class="support-layout">
        <section class="support-copy">
          <div class="page-intro">
            <span class="font-mono text-secondary">SUPPORT KREATOR</span>
            <h1>Dukung Pengembangan Sagenk Stud</h1>
            <p>Investasi jangka panjang: Traktir kreator es kopi hari ini, nikmati bahan belajarnya gratis. (ga maksa beneran, seikhlasnya aja)</p>
          </div>
          <div class="support-steps">
            <h2>Cara Berkontribusi</h2>
            <ol>
              <li><span>01</span><p>Pindai kode QRIS pada panel di samping dengan aplikasi pembayaran Anda.</p></li>
              <li><span>02</span><p>Masukkan nominal sukarela, lalu konfirmasi pembayaran melalui aplikasi.</p></li>
            </ol>
          </div>
        </section>
        <section class="support-card-wrap" aria-label="QR Pembayaran QRIS">
          <article class="support-card" aria-label="Kode QRIS pembayaran">
            <img class="qris-image" src="/assets/qiris.jpeg" alt="Kode QRIS untuk pembayaran">
          </article>
        </section>
      </div>
    </main>`
    )
  )
})

function renderCoursePage(subject, selectedTab, initialChapterSlug) {
  const availableTabs = ['materi', 'cheatsheet', 'flashcard', 'kuis']
  const activeTab = availableTabs.includes(selectedTab) ? selectedTab : 'materi'
  const tabItems = [
    ['materi', 'menu_book', 'Materi'],
    ['cheatsheet', 'fact_check', 'Cheat Sheet'],
    ['flashcard', 'style', 'Flash Card'],
    ['kuis', 'quiz', 'Latihan Soal'],
  ]
  const tabs = tabItems
    .map(
      ([id, icon, label]) => `
    <button role="tab" id="tab-${id}" data-tab-target="panel-${id}" aria-selected="${activeTab === id}" aria-controls="panel-${id}" tabindex="${activeTab === id ? '0' : '-1'}" class="course-tab ${activeTab === id ? 'active' : ''}">
      <span class="material-symbols-outlined" aria-hidden="true">${icon}</span><span>${label}</span>
    </button>`
    )
    .join('')
  const panels = tabItems
    .map(
      ([id]) => `
    <section role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}" tabindex="0" ${activeTab === id ? '' : 'hidden'} class="course-panel">
      ${renderTabContent(id, subject)}
    </section>`
    )
    .join('')
  const overview = subject.chapters
    .map((item) => item.title)
    .slice(0, 4)
    .join(', ')
  const clientSubject = Object.assign({}, subject, {
    initialChapterSlug,
    chapters: subject.chapters.map((ch) =>
      Object.assign({}, ch, { images: [] })
    ),
  })
  return shell(
    `${subject.name} — Sagenk Stud`,
    `
    ${siteHeader('/mata-pelajaran', 'Pilihan Mata Kuliah')}
    <main class="page-main subweb-page">
      <section class="course-intro">
        <nav class="breadcrumbs" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><a href="/mata-pelajaran">Mata Kuliah</a><span aria-hidden="true">/</span><span aria-current="page">${subject.name}</span>
        </nav>
        <h1>${subject.name}</h1>
        <p>Materi pembelajaran mencakup ${overview}${subject.chapters.length > 4 ? ', dan topik lainnya' : ''}.</p>
      </section>
      <div class="course-tabs-wrap">
        <div role="tablist" aria-label="Mode belajar mata kuliah" class="course-tabs">${tabs}</div>
        <div class="course-panels">${panels}</div>
      </div>
    </main>`,
    'subject-data',
    clientSubject
  )
}

function renderTabContent(tab, subject) {
  if (tab === 'materi') {
    return `
      <div class="materi-layout">
        <article class="lesson-card materi-content">
          ${subject.chapters.map((chapter, idx) => renderChapterContent(chapter, subject, idx)).join('')}
        </article>
        <aside class="materi-sidebar" aria-label="Navigasi dan poin kunci modul">
          <div class="keypoints-card">
            <div class="keypoints-header">
              <h3>Poin Kunci</h3>
              <span class="keypoints-chapter" id="keypoints-chapter">${subject.chapters[0].title}</span>
            </div>
            <div class="keypoints-list" id="keypoints-list">
              ${renderKeyPoints(subject.chapters[0])}
            </div>
          </div>
          <nav class="module-index">
            <h3>Daftar Modul</h3>
            ${subject.chapters
              .map(
                (chapter, idx) => `
              <a href="#chapter-${chapter.slug}" class="module-index-item ${idx === 0 ? 'active' : ''}" data-chapter="${chapter.slug}">
                <span class="module-index-num">${String(chapter.order + 1).padStart(2, '0')}</span>
                <span class="module-index-title">${chapter.title}</span>
              </a>
            `
              )
              .join('')}
            <div class="module-progress">
              <span class="progress-label">Progress</span>
              <div class="progress-bar"><div class="progress-fill" style="width: ${Math.round(100 / subject.chapters.length)}%"></div></div>
              <span class="progress-text">1 / ${subject.chapters.length} modul</span>
            </div>
          </nav>
        </aside>
      </div>`
  }
  if (tab === 'cheatsheet') {
    const allCheatsheets = subject.chapters.filter((ch) => ch.cheatsheet)
    if (!allCheatsheets.length)
      return `<article class="empty-card"><span class="material-symbols-outlined" aria-hidden="true">fact_check</span><h2>Cheat Sheet belum tersedia</h2><p>Mata kuliah ini belum memiliki cheat sheet. Anda tetap bisa meninjau materi, flash card, dan latihan soal.</p></article>`
    return `
      <article class="cheatsheet-card">
        <header class="cheatsheet-header">
          <span class="font-mono text-secondary">CHEAT SHEET LENGKAP</span>
          <h2>${subject.name} — Semua Rumus & Ringkasan</h2>
        </header>
        <div class="cheatsheet-chapters">
          ${allCheatsheets
            .map(
              (chapter) => `
            <section class="cheatsheet-chapter" id="cheatsheet-${chapter.slug}">
              <h3 class="chapter-title">${String(chapter.order + 1).padStart(2, '0')} · ${chapter.title}</h3>
              <div class="cheatsheet-body">${chapter.cheatsheet.body.replace(/\n/g, '<br>')}</div>
              <p class="cheatsheet-keypoint">${chapter.cheatsheet.keypoint}</p>
            </section>
          `
            )
            .join('')}
        </div>
        <nav class="cheatsheet-nav"><h3>Navigasi Cheat Sheet</h3>${allCheatsheets.map((item) => `<a href="#cheatsheet-${item.slug}"><span>${String(item.order + 1).padStart(2, '0')}</span>${item.title}</a>`).join('')}</nav>
      </article>`
  }
  if (tab === 'flashcard') {
    const allFlashcards = subject.chapters.flatMap((ch) =>
      ch.flashcards.map((card) => ({
        ...card,
        chapterTitle: ch.title,
        chapterOrder: ch.order,
      }))
    )
    if (!allFlashcards.length)
      return `<article class="empty-card"><span class="material-symbols-outlined" aria-hidden="true">style</span><h2>Flash card belum tersedia</h2><p>Belum ada kartu belajar untuk mata kuliah ini.</p></article>`
    return `
      <section class="flashcard-deck" aria-label="Flash card">
        <div class="flashcard-meta">
          <span id="fcnt">Kartu 1 dari ${allFlashcards.length}</span>
          <span id="fc-side-badge">PERTANYAAN</span>
          <span id="fc-chapter" class="flashcard-chapter-badge">${allFlashcards[0].chapterTitle}</span>
        </div>
        <div id="fcard" class="flashcard-face" data-index="0">${allFlashcards[0].front}<span class="flashcard-hint">Klik kartu atau tombol di bawah untuk membalik</span></div>
        <div class="flashcard-controls">
          <button id="fcprev" type="button" class="btn btn-secondary"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>Sebelumnya</button>
          <button id="fcflip" type="button" class="btn"><span class="material-symbols-outlined" aria-hidden="true">flip</span>Balik Kartu</button>
          <button id="fcnext" type="button" class="btn btn-secondary">Berikutnya<span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
        </div>
        <div class="flashcard-chapter-nav" id="fc-chapter-nav">
          <label for="fc-chapter-select">Lompat ke bab:</label>
          <select id="fc-chapter-select">
            ${subject.chapters
              .filter((ch) => ch.flashcards.length)
              .map(
                (ch) =>
                  `<option value="${ch.slug}">${String(ch.order + 1).padStart(2, '0')} · ${ch.title} (${ch.flashcards.length} kartu)</option>`
              )
              .join('')}
          </select>
        </div>
      </section>`
  }
  if (tab === 'kuis') {
    const allQuiz = subject.chapters.flatMap((ch) =>
      ch.quiz.map((q) => ({
        ...q,
        chapterTitle: ch.title,
        chapterOrder: ch.order,
      }))
    )
    if (!allQuiz.length)
      return `<article class="empty-card"><span class="material-symbols-outlined" aria-hidden="true">quiz</span><h2>Latihan soal belum tersedia</h2><p>Belum ada soal latihan untuk mata kuliah ini.</p></article>`
    return `
      <article class="quiz-card">
        <header class="quiz-header">
          <span class="font-mono text-secondary">LATIHAN SOAL LENGKAP</span>
          <h2>${subject.name} — ${allQuiz.length} Soal</h2>
        </header>
        <div class="quiz-meta"><span id="qmeta"></span><span>Pilihan Ganda</span></div>
        <div id="qa"></div>
        <div class="quiz-chapter-nav" id="quiz-chapter-nav">
          <label for="quiz-chapter-select">Filter bab:</label>
          <select id="quiz-chapter-select">
            <option value="all">Semua Bab (${allQuiz.length} soal)</option>
            ${subject.chapters
              .filter((ch) => ch.quiz.length)
              .map(
                (ch) =>
                  `<option value="${ch.slug}">${String(ch.order + 1).padStart(2, '0')} · ${ch.title} (${ch.quiz.length} soal)</option>`
              )
              .join('')}
          </select>
        </div>
      </article>`
  }
  return ''
}

function renderChapterContent(chapter, subject, chapterIndex) {
  const moduleNum = String(chapter.order + 1).padStart(2, '0')
  const sections = chapter.materi.flatMap((item, itemIdx) => {
    if (item.type === 'poin') {
      const html = `
        <section class="content-section" id="${chapter.slug}-poin">
          <div class="section-header">
            <span class="section-number">${moduleNum}.${itemIdx + 1}</span>
            <h3>${item.title}</h3>
          </div>
          <ul class="content-list">${textItems(item.items)
            .map((text) => `<li>${text}</li>`)
            .join('')}</ul>
        </section>`
      return [
        { html, text: `${item.title} ${textItems(item.items).join(' ')}` },
      ]
    }
    if (item.type === 'mendalam') {
      return item.blocks.map((block, blockIdx) => ({
        html: `
          <section class="content-section" id="${chapter.slug}-mendalam-${blockIdx}">
            <div class="section-header">
              <span class="section-number">${moduleNum}.${itemIdx + 1}.${blockIdx + 1}</span>
              <h3>${block.h}</h3>
            </div>
            <div class="content-prose">${block.p.map((text) => `<p>${text}</p>`).join('')}</div>
          </section>`,
        text: `${block.h} ${block.p.join(' ')}`,
      }))
    }
    if (item.type === 'pendalaman') {
      const html = `
        <section class="content-section content-deepening" id="${chapter.slug}-pendalaman">
          <div class="section-header">
            <span class="section-number">${moduleNum}.${itemIdx + 1}</span>
            <h3>${item.title}</h3>
          </div>
          <ul class="content-list">${textItems(item.items)
            .map((text) => `<li>${text}</li>`)
            .join('')}</ul>
        </section>`
      return [
        { html, text: `${item.title} ${textItems(item.items).join(' ')}` },
      ]
    }
    return []
  })

  const imagesBySection = sections.map(() => [])
  ;(chapter.images || []).forEach((image, imgIdx) => {
    const captionWords =
      image.caption.toLowerCase().match(/[a-z0-9]{4,}/g) || []
    let bestIndex = Math.max(0, sections.length - 1)
    let bestScore = 0
    sections.forEach((section, index) => {
      const sectionText = section.text.toLowerCase()
      const score = captionWords.reduce(
        (total, word) => total + (sectionText.includes(word) ? 1 : 0),
        0
      )
      if (score > bestScore) {
        bestScore = score
        bestIndex = index
      }
    })
    const imageHtml = `
      <figure class="content-figure">
        <button type="button" class="content-image-button" aria-label="Perbesar gambar: ${image.caption}">
            <img src="${image.src.startsWith('data:image/') ? `/course-image/${encodeURIComponent(subject.slug)}/${encodeURIComponent(chapter.slug)}/${imgIdx}` : image.src}" alt="${image.caption}" loading="lazy">
        </button>
        <figcaption>Gambar ${moduleNum}.${imgIdx + 1} — ${image.caption}</figcaption>
      </figure>`
    if (sections.length) imagesBySection[bestIndex].push(imageHtml)
  })
  const contentSections = sections
    .map(
      (section, index) => `${section.html}${imagesBySection[index].join('')}`
    )
    .join('')

  return `
    <section class="chapter-content" id="chapter-${chapter.slug}" data-chapter="${chapter.slug}" data-index="${chapterIndex}">
      <header class="chapter-header">
        <span class="chapter-badge">MODUL ${moduleNum} · ${chapter.title}</span>
        <h2>${chapter.title}</h2>
        <p class="chapter-description">Materi lengkap untuk modul ${moduleNum}.</p>
      </header>
      <div class="chapter-body">
        ${contentSections}
      </div>
    </section>`
}

function renderKeyPoints(chapter) {
  const keyPoints = chapter.materi.find((item) => item.type === 'poin')
  const keyItems = keyPoints ? keyPoints.items : []
  return textItems(keyItems).length
    ? `
    <ul>${textItems(keyItems)
      .slice(0, 8)
      .map((item) => `<li>${item}</li>`)
      .join('')}</ul>
  `
    : '<p>Ringkasan poin kunci belum tersedia untuk modul ini.</p>'
}

function renderMaterials(chapter) {
  if (!chapter.materi.length)
    return '<p>Belum tersedia materi untuk modul ini.</p>'
  return chapter.materi
    .map((item) => {
      if (item.type === 'poin') {
        return `<section class="material-section"><h3>${item.title}</h3><ul>${textItems(
          item.items
        )
          .map((text) => `<li>${text}</li>`)
          .join('')}</ul></section>`
      }
      if (item.type === 'mendalam') {
        return `<section class="material-section"><h3>${item.title}</h3>${item.blocks.map((block) => `<h4>${block.h}</h4>${block.p.map((text) => `<p>${text}</p>`).join('')}`).join('')}</section>`
      }
      if (item.type === 'pendalaman') {
        return `<section class="material-section"><h3>${item.title}</h3><ul>${textItems(
          item.items
        )
          .map((text) => `<li>${text}</li>`)
          .join('')}</ul></section>`
      }
      return ''
    })
    .join('')
}

function renderImages(chapter) {
  if (!chapter.images || !chapter.images.length) return ''
  return chapter.images
    .map(
      (image) =>
        `<figure class="lesson-figure"><img src="${image.src}" alt="${image.caption}"><figcaption>${image.caption}</figcaption></figure>`
    )
    .join('')
}

app.listen(PORT, () =>
  console.log(`Server running at http://localhost:${PORT}`)
)
