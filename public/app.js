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
    let fillCorrect = 0;
    let fillReviewed = 0;
    let essayReviewed = 0;
    let answered = false;
    const chapterSelect = document.getElementById("quiz-chapter-select");
    const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);

    function appendNextButton(feedback) {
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

    function resetScores() {
      correct = 0;
      wrong = 0;
      fillCorrect = 0;
      fillReviewed = 0;
      essayReviewed = 0;
    }

    function normalizeBlank(value) {
      return String(value).trim().replace(/\s+/g, "").replace(/["'`]/g, "").toLowerCase();
    }

    function show() {
      answered = false;
      const question = filteredQuiz[index];
      if (qmeta) qmeta.textContent = `SOAL LATIHAN · ${index + 1} / ${filteredQuiz.length}`;
      const label = question.label
        ? `<p class="quiz-question-label">${escapeHtml(question.label)}</p>`
        : "";
      const image = question.image
        ? `<figure class="quiz-question-image"><img src="${escapeHtml(question.image)}" alt="${escapeHtml(question.imageAlt || "Ilustrasi soal")}"></figure>`
        : "";
      const progress = `<div class="quiz-progress"><div style="width:${Math.round(index / filteredQuiz.length * 100)}%"></div></div>`;
      if (question.type === "code-fill") {
        const code = escapeHtml(question.code).replace(/___(\d+)___/g, (_, number) =>
          `<input class="code-blank-input" data-blank-index="${number}" aria-label="Isian ${number}" autocomplete="off" spellcheck="false">`
        );
        qa.innerHTML =
          progress + label + image +
          `<h2 class="quiz-question">${escapeHtml(question.question)}</h2>` +
          `<pre class="quiz-code-block"><code>${code}</code></pre>` +
          `<button id="quiz-check-blanks" type="button" class="btn">Periksa isian</button>` +
          `<div id="quiz-feedback" class="quiz-feedback" hidden></div>`;
        document.getElementById("quiz-check-blanks").addEventListener("click", () => {
          if (answered) return;
          answered = true;
          const blankEntries = Object.entries(question.blanks || {});
          const missed = [];
          let correctBlanks = 0;
          blankEntries.forEach(([number, expected]) => {
            const input = qa.querySelector(`[data-blank-index="${number}"]`);
            const isCorrect = normalizeBlank(input.value) === normalizeBlank(expected);
            input.disabled = true;
            input.classList.add(isCorrect ? "correct" : "incorrect");
            input.setAttribute("aria-invalid", isCorrect ? "false" : "true");
            if (isCorrect) correctBlanks++;
            else missed.push(`${number}: ${expected}`);
          });
          fillReviewed++;
          if (correctBlanks === blankEntries.length) fillCorrect++;
          const feedback = document.getElementById("quiz-feedback");
          feedback.hidden = false;
          feedback.innerHTML =
            `<strong>${correctBlanks} dari ${blankEntries.length} isian benar.</strong>` +
            (missed.length
              ? `<p>Isian yang perlu ditinjau: ${escapeHtml(missed.join("; "))}</p>`
              : "") +
            (question.explanation ? `<p>${escapeHtml(question.explanation)}</p>` : "");
          appendNextButton(feedback);
        });
        return;
      }

      if (question.type === "essay") {
        qa.innerHTML =
          progress + label + image +
          `<h2 class="quiz-question">${escapeHtml(question.question).replace(/\n/g, "<br>")}</h2>` +
          `<p class="quiz-essay-instruction">Coba susun jawaban terlebih dahulu, lalu lihat contoh jawaban.</p>` +
          `<button id="quiz-reveal-answer" type="button" class="btn">Lihat contoh jawaban</button>` +
          `<div id="quiz-feedback" class="quiz-feedback" hidden></div>`;
        document.getElementById("quiz-reveal-answer").addEventListener("click", event => {
          event.currentTarget.remove();
          const feedback = document.getElementById("quiz-feedback");
          feedback.hidden = false;
          feedback.innerHTML =
            `<strong>Contoh jawaban</strong><p>${escapeHtml(question.explanation || "").replace(/\n/g, "<br>")}</p>`;
          essayReviewed++;
          appendNextButton(feedback);
        });
        return;
      }

      qa.innerHTML =
        progress + label + image +
        `<h2 class="quiz-question">${escapeHtml(question.question).replace(/\n/g, "<br>")}</h2>` +
        `<div class="quiz-options">${question.options.map((option, optionIndex) => `<button type="button" class="quiz-opt" data-index="${optionIndex}">${"ABCD"[optionIndex]}. ${escapeHtml(option)}</button>`).join("")}</div>` +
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
      feedback.innerHTML = `<strong>${correctAnswer ? "Benar!" : `Belum tepat — kunci: ${"ABCD"[question.answer]}.`}</strong> ${escapeHtml(question.explanation || "")}`;
      appendNextButton(feedback);
    }

    function result() {
      if (qmeta) qmeta.textContent = "HASIL LATIHAN";
      const choiceCount = filteredQuiz.filter(question => question.type === "choice").length;
      const resultSummary =
        `<div class="quiz-result-grid"><div><strong>${correct} / ${choiceCount}</strong><span>Benar (pilihan ganda)</span></div>` +
        `<div><strong>${fillCorrect} / ${fillReviewed}</strong><span>Isian kode tuntas</span></div>` +
        `<div><strong>${essayReviewed}</strong><span>Uraian ditinjau</span></div>` +
        `<div><strong>${wrong}</strong><span>Pilihan ganda salah</span></div></div>`;
      qa.innerHTML =
        resultSummary +
        `<button id="qagain" type="button" class="btn">Ulangi latihan ini</button>`;
      document.getElementById("qagain").addEventListener("click", () => {
        index = 0;
        resetScores();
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
        resetScores();
        show();
      });
    }

    show();
  }

  function initPlaygroundTasks() {
    const workspace = document.querySelector(".playground-workspace");
    const subject = readSubject();
    if (!workspace || !subject || !subject.playgroundAssignments) return;

    const assignments = subject.playgroundAssignments;
    const taskButtons = Array.from(workspace.querySelectorAll("[data-playground-task]"));
    const chapter = document.getElementById("playground-task-chapter");
    const type = document.getElementById("playground-task-type");
    const title = document.getElementById("playground-task-title");
    const instruction = document.getElementById("playground-task-instruction");
    const answer = document.getElementById("playground-answer");
    const assessButton = document.getElementById("playground-assess");
    const feedback = document.getElementById("playground-feedback");
    const drafts = new Map();
    let selected = assignments[0];
    let requestPending = false;

    function selectAssignment(assignment) {
      if (selected) drafts.set(selected.id, answer.value);
      selected = assignment;
      taskButtons.forEach(button => {
        const active = button.dataset.playgroundTask === assignment.id;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });
      chapter.textContent = assignment.chapterTitle;
      type.textContent = assignment.type === "case" ? "Studi kasus" : "Implementasi";
      title.textContent = assignment.label;
      instruction.textContent = assignment.question;
      answer.value = drafts.get(assignment.id) || "";
      feedback.hidden = true;
      feedback.replaceChildren();
      feedback.classList.remove("incorrect");
      assessButton.textContent = "Nilai solusi";
      assessButton.disabled = false;
    }

    taskButtons.forEach(button => {
      button.addEventListener("click", () => {
        const assignment = assignments.find(item => item.id === button.dataset.playgroundTask);
        if (assignment && assignment.id !== selected.id) selectAssignment(assignment);
      });
    });

    assessButton.addEventListener("click", async () => {
      if (requestPending) return;
      const submittedAnswer = answer.value.trim();
      if (!submittedAnswer) {
        answer.focus();
        return;
      }

      requestPending = true;
      assessButton.disabled = true;
      feedback.hidden = false;
      feedback.classList.remove("incorrect");
      feedback.textContent = "Menilai solusi...";
      try {
        const response = await fetch(`/api/subject/${encodeURIComponent(subject.slug)}/assessment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: selected.id, answer: submittedAnswer })
        });
        const assessment = await response.json();
        if (!response.ok) throw new Error(assessment.error || "Penilaian gagal.");

        const score = document.createElement("strong");
        score.textContent = `Skor parameter: ${assessment.score}/100`;
        const dimensions = document.createElement("ul");
        dimensions.className = "assessment-dimensions";
        assessment.dimensions.forEach(dimension => {
          const item = document.createElement("li");
          item.textContent = `${dimension.name}: ${dimension.score}%`;
          dimensions.appendChild(item);
        });
        const suggestionsTitle = document.createElement("strong");
        suggestionsTitle.textContent = "Saran perbaikan";
        const suggestions = document.createElement("ul");
        assessment.suggestions.forEach(suggestion => {
          const item = document.createElement("li");
          item.textContent = suggestion;
          suggestions.appendChild(item);
        });
        const note = document.createElement("p");
        note.className = "assessment-note";
        note.textContent = assessment.note;
        feedback.replaceChildren(score, dimensions, suggestionsTitle, suggestions, note);
        assessButton.textContent = "Nilai ulang";
      } catch (error) {
        feedback.classList.add("incorrect");
        feedback.textContent = `Penilaian tidak berhasil: ${error.message}`;
      } finally {
        requestPending = false;
        assessButton.disabled = false;
      }
    });

    answer.addEventListener("input", () => {
      drafts.set(selected.id, answer.value);
    });
  }

  function initThemeToggle() {
    const root = document.documentElement;
    const toggles = document.querySelectorAll(".theme-switch__checkbox");
    if (!toggles.length) return;

    function applyTheme(theme) {
      root.dataset.theme = theme;
      toggles.forEach(toggle => { toggle.checked = theme === "dark"; });
    }

    const storedTheme = root.dataset.theme === "dark" ? "dark" : "light";
    applyTheme(storedTheme);
    toggles.forEach(toggle => {
      toggle.addEventListener("change", () => {
        const theme = toggle.checked ? "dark" : "light";
        applyTheme(theme);
        try {
          localStorage.setItem("sagenk-stud-theme", theme);
        } catch (error) {
          console.warn("Preferensi tema tidak dapat disimpan.", error);
        }
      });
    });
  }

  initCourseTabs();
  initMateriLayout();
  initFlashcard();
  initQuiz();
  initPlaygroundTasks();
  initThemeToggle();
})();
