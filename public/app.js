// Client-side course tabs, flashcards, quizzes, and materi layout.

(function () {
  const subjectDataEl = document.getElementById("subject-data");

  function initCourseTabs() {
    const tablist = document.querySelector('[role="tablist"]');
    if (!tablist) return;
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panels = Array.from(document.querySelectorAll(".course-panel"));
    if (!tabs.length || !panels.length) return;

    function activate(tab, moveFocus) {
      tabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute("aria-selected", selected ? "true" : "false");
        item.tabIndex = selected ? 0 : -1;
        item.classList.toggle("active", selected);
      });
      panels.forEach(panel => {
        panel.hidden = panel.id !== tab.dataset.tabTarget;
      });
      if (moveFocus) tab.focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab, false));
      tab.addEventListener("keydown", event => {
        let nextIndex = index;
        if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(tabs[nextIndex], true);
      });
    });
  }

  function readSubject() {
    return subjectDataEl ? JSON.parse(subjectDataEl.textContent) : null;
  }

  function initMateriLayout() {
    const subject = readSubject();
    if (!subject) return;

    const chapterContents = document.querySelectorAll(".chapter-content");
    const moduleIndexItems = document.querySelectorAll(".module-index-item");
    const keypointsList = document.getElementById("keypoints-list");
    const keypointsChapter = document.getElementById("keypoints-chapter");
    const progressFill = document.querySelector(".progress-fill");
    const progressText = document.querySelector(".progress-text");

    if (!chapterContents.length) return;

    function showChapter(index) {
      moduleIndexItems.forEach((item, i) => {
        item.classList.toggle("active", i === index);
        if (i === index) item.setAttribute("aria-current", "location");
        else item.removeAttribute("aria-current");
      });

      const chapter = subject.chapters[index];
      if (keypointsChapter) keypointsChapter.textContent = chapter.title;
      if (keypointsList) keypointsList.innerHTML = renderKeyPoints(chapter);
      if (progressFill) progressFill.style.width = `${Math.round((index + 1) / subject.chapters.length * 100)}%`;
      if (progressText) progressText.textContent = `${index + 1} / ${subject.chapters.length} modul`;
    }

    function renderKeyPoints(chapter) {
      const keyPoints = chapter.materi.find(item => item.type === "poin");
      const keyItems = keyPoints ? keyPoints.items : [];
      const textItems = items => items.flat(Infinity).filter(item => typeof item === "string" && item.trim());
      return textItems(keyItems).length ? `
        <ul>${textItems(keyItems).slice(0, 8).map(item => `<li>${item}</li>`).join("")}</ul>
      ` : "<p>Ringkasan poin kunci belum tersedia untuk modul ini.</p>";
    }

    moduleIndexItems.forEach((item, index) => {
      item.addEventListener("click", () => showChapter(index));
      item.addEventListener("keydown", (e) => {
        let nextIndex = index;
        if (e.key === "ArrowDown") nextIndex = (index + 1) % moduleIndexItems.length;
        else if (e.key === "ArrowUp") nextIndex = (index - 1 + moduleIndexItems.length) % moduleIndexItems.length;
        else if (e.key === "Home") nextIndex = 0;
        else if (e.key === "End") nextIndex = moduleIndexItems.length - 1;
        else return;
        e.preventDefault();
        moduleIndexItems[nextIndex].focus();
        showChapter(nextIndex);
        chapterContents[nextIndex].scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const index = parseInt(entry.target.dataset.index, 10);
          if (!isNaN(index)) {
            showChapter(index);
          }
        }
      });
    }, {
      threshold: 0,
      rootMargin: "-20% 0px -70% 0px"
    });

    chapterContents.forEach(content => observer.observe(content));

    const initialSlug = subject.initialChapterSlug;
    if (initialSlug) {
      const initialIndex = subject.chapters.findIndex(chapter => chapter.slug === initialSlug);
      if (initialIndex >= 0) {
        showChapter(initialIndex);
        requestAnimationFrame(() => chapterContents[initialIndex].scrollIntoView({ block: "start" }));
      }
    }

    initImageModal();
  }

  function initImageModal() {
    const imageButtons = document.querySelectorAll(".content-image-button");
    if (!imageButtons.length) return;

    // Create modal if not exists
    let modal = document.getElementById("image-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "image-modal";
      modal.className = "image-modal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Gambar materi diperbesar");
      modal.innerHTML = `
        <button class="image-modal-close" aria-label="Tutup gambar"><span class="material-symbols-outlined">close</span></button>
        <img src="" alt="">
      `;
      document.body.appendChild(modal);
    }

    const modalImg = modal.querySelector("img");
    const modalClose = modal.querySelector(".image-modal-close");
    let activeImageButton = null;

    imageButtons.forEach(button => {
      button.addEventListener("click", () => {
        const img = button.querySelector("img");
        activeImageButton = button;
        modalImg.src = img.src;
        modalImg.alt = img.alt;
        modal.classList.add("open");
        document.body.style.overflow = "hidden";
        modalClose.focus();
      });
    });

    function closeModal() {
      modal.classList.remove("open");
      document.body.style.overflow = "";
      modalImg.src = "";
      if (activeImageButton) activeImageButton.focus();
    }

    modalClose.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) closeModal();
    });
  }

  function initFlashcard() {
    const fcard = document.getElementById("fcard");
    if (!fcard || !subjectDataEl) return;
    const fcnt = document.getElementById("fcnt");
    const badge = document.getElementById("fc-side-badge");
    const chapterBadge = document.getElementById("fc-chapter");
    const prev = document.getElementById("fcprev");
    const next = document.getElementById("fcnext");
    const flipButton = document.getElementById("fcflip");
    const chapterSelect = document.getElementById("fc-chapter-select");
    const subject = readSubject();
    const allFlashcards = subject.chapters.flatMap(ch => ch.flashcards.map(card => ({
      ...card,
      chapterTitle: ch.title,
      chapterOrder: ch.order,
      chapterSlug: ch.slug
    })));
    if (!allFlashcards.length) {
      fcard.textContent = "Belum ada flashcard.";
      return;
    }

    let index = 0;
    let flipped = false;

    function show() {
      const card = allFlashcards[index];
      fcard.innerHTML = `${flipped ? `<span class="back">${card.back}</span>` : card.front}<span class="flashcard-hint">Klik kartu atau tombol di bawah untuk membalik</span>`;
      fcard.setAttribute("aria-label", flipped ? "Jawaban flashcard. Balik ke pertanyaan" : "Pertanyaan flashcard. Balik untuk melihat jawaban");
      fcard.dataset.index = index;
      if (fcnt) fcnt.textContent = `Kartu ${index + 1} dari ${allFlashcards.length}`;
      if (badge) badge.textContent = flipped ? "JAWABAN" : "PERTANYAAN";
      if (chapterBadge) chapterBadge.textContent = card.chapterTitle;
      if (chapterSelect) chapterSelect.value = card.chapterSlug;
    }

    function flip() {
      flipped = !flipped;
      show();
    }

    fcard.addEventListener("click", flip);
    fcard.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        flip();
      }
    });
    fcard.setAttribute("tabindex", "0");
    fcard.setAttribute("role", "button");
    if (flipButton) flipButton.addEventListener("click", flip);
    if (prev) prev.addEventListener("click", () => { index = (index - 1 + allFlashcards.length) % allFlashcards.length; flipped = false; show(); });
    if (next) next.addEventListener("click", () => { index = (index + 1) % allFlashcards.length; flipped = false; show(); });
    if (chapterSelect) chapterSelect.addEventListener("change", () => {
      const targetSlug = chapterSelect.value;
      const targetChapter = subject.chapters.find(ch => ch.slug === targetSlug);
      if (targetChapter) {
        const startIndex = subject.chapters.slice(0, targetChapter.order).reduce((sum, ch) => sum + ch.flashcards.length, 0);
        index = startIndex;
        flipped = false;
        show();
      }
    });
    show();
  }

  function initQuiz() {
    const qa = document.getElementById("qa");
    const qmeta = document.getElementById("qmeta");
    if (!qa || !subjectDataEl) return;
    const subject = readSubject();
    const allQuiz = subject.chapters.flatMap(ch => ch.quiz.map(q => ({ ...q, chapterTitle: ch.title, chapterOrder: ch.order })));
    if (!allQuiz.length) {
      qa.innerHTML = "<p class='quiz-empty'>Belum ada soal kuis untuk mata kuliah ini.</p>";
      return;
    }

    let filteredQuiz = allQuiz;
    let index = 0;
    let correct = 0;
    let wrong = 0;
    let answered = false;
    const chapterSelect = document.getElementById("quiz-chapter-select");

    function show() {
      answered = false;
      const question = filteredQuiz[index];
      if (qmeta) qmeta.textContent = `SOAL LATIHAN · ${index + 1} / ${filteredQuiz.length}`;
      qa.innerHTML =
        `<div class="quiz-progress"><div style="width:${Math.round(index / filteredQuiz.length * 100)}%"></div></div>` +
        `<h2 class="quiz-question">${question.question}</h2>` +
        `<div class="quiz-options">${question.options.map((option, optionIndex) => `<button type="button" class="quiz-opt" data-index="${optionIndex}">${"ABCD"[optionIndex]}. ${option}</button>`).join("")}</div>` +
        `<div id="quiz-feedback" class="quiz-feedback" hidden></div>`;
      qa.querySelectorAll(".quiz-opt").forEach(button => {
        button.addEventListener("click", () => answer(Number(button.dataset.index)));
      });
    }

    function answer(selected) {
      if (answered) return;
      answered = true;
      const question = filteredQuiz[index];
      const correctAnswer = selected === question.answer;
      if (correctAnswer) correct++;
      else wrong++;
      qa.querySelectorAll(".quiz-opt").forEach((button, optionIndex) => {
        button.disabled = true;
        if (optionIndex === question.answer) button.classList.add("ok");
        else if (optionIndex === selected) button.classList.add("no");
      });
      qa.querySelector(".quiz-progress > div").style.width = `${Math.round((index + 1) / filteredQuiz.length * 100)}%`;
      const feedback = document.getElementById("quiz-feedback");
      feedback.hidden = false;
      if (!correctAnswer) feedback.classList.add("incorrect");
      feedback.innerHTML = `<strong>${correctAnswer ? "Benar!" : `Belum tepat — kunci: ${"ABCD"[question.answer]}.`}</strong> ${question.explanation || ""}`;
      const next = document.createElement("button");
      next.type = "button";
      next.className = "btn";
      next.textContent = index + 1 < filteredQuiz.length ? "Soal berikutnya" : "Lihat hasil";
      next.addEventListener("click", () => {
        if (index + 1 < filteredQuiz.length) {
          index++;
          show();
        } else {
          result();
        }
      });
      feedback.appendChild(next);
    }

    function result() {
      if (qmeta) qmeta.textContent = "HASIL LATIHAN";
      qa.innerHTML =
        `<div class="quiz-result-grid"><div><strong>${correct} / ${filteredQuiz.length}</strong><span>Skor</span></div><div><strong>${Math.round(correct / filteredQuiz.length * 100)}%</strong><span>Akurasi</span></div><div><strong>${wrong}</strong><span>Salah</span></div></div>` +
        `<button id="qagain" type="button" class="btn">Ulangi latihan ini</button>`;
      document.getElementById("qagain").addEventListener("click", () => {
        index = 0;
        correct = 0;
        wrong = 0;
        show();
      });
    }

    if (chapterSelect) {
      chapterSelect.addEventListener("change", () => {
        const value = chapterSelect.value;
        if (value === "all") {
          filteredQuiz = allQuiz;
        } else {
          const targetChapter = subject.chapters.find(ch => ch.slug === value);
          filteredQuiz = targetChapter ? targetChapter.quiz.map(q => ({ ...q, chapterTitle: targetChapter.title, chapterOrder: targetChapter.order })) : allQuiz;
        }
        index = 0;
        correct = 0;
        wrong = 0;
        show();
      });
    }

    show();
  }

  initCourseTabs();
  initMateriLayout();
  initFlashcard();
  initQuiz();
})();
