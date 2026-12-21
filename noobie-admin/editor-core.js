/**
 * editor-core.js — dùng chung cho các trang soạn thảo của /noobie-admin:
 *  - Autosave nháp vào localStorage theo từng bản ghi (post/page + id)
 *  - Theo dõi "có thay đổi chưa lưu" (dirty tracking)
 *  - Xác nhận khi rời trang (beforeunload + click liên kết nội bộ)
 *  - Phục hồi bản nháp tự lưu khi mở lại trang
 *  - Xem trước Markdown/HTML, tự điền slug từ tiêu đề, phím tắt Ctrl+S
 */
(() => {
  const U = window.SiteUtils;
  if (window.NoobieEditor) return;

  /* ---------- Form helpers ---------- */
  function collectForm(form) {
    const data = {};
    for (const el of form.querySelectorAll("input[name], textarea[name], select[name]")) {
      if (el.type === "checkbox") data[el.name] = el.checked;
      else data[el.name] = el.value;
    }
    return data;
  }

  function fillForm(form, data = {}) {
    for (const el of form.querySelectorAll("input[name], textarea[name], select[name]")) {
      const v = data[el.name];
      if (v === undefined || v === null) continue;
      if (el.type === "checkbox") el.checked = Boolean(v);
      else el.value = String(v);
    }
  }

  /* ---------- Slug tự điền từ tiêu đề ---------- */
  function bindSlugAutoFill(titleInput, slugInput) {
    if (!titleInput || !slugInput) return;
    titleInput.addEventListener("input", () => {
      if (slugInput.dataset.userEdited === "1") return;
      slugInput.value = U.slugify(titleInput.value);
    });
    slugInput.addEventListener("input", () => {
      slugInput.dataset.userEdited = slugInput.value.trim() ? "1" : "0";
    });
  }

  /* ---------- Xem trước Markdown / HTML ---------- */
  function initPreview({ form, textarea, pane, typeGetter, previewTab }) {
    const render = U.debounce(() => {
      const raw = textarea.value;
      pane.innerHTML = typeGetter() === "html" ? raw : U.renderMarkdown(raw).html;
    }, 250);
    textarea.addEventListener("input", render);
    previewTab?.addEventListener("click", render);
    render();
  }

  /* ---------- Phiên soạn thảo: autosave + chặn thoát ---------- */
  function formatClock(ms) {
    return new Date(ms).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function createSession({ form, storageKey, statusEl, entityLabel = "Nội dung" }) {
    const keyOf = typeof storageKey === "function" ? storageKey : () => storageKey;
    let baseline = "";
    let restoreNotice = "";
    let autosaveTimer = null;

    const setStatus = (text) => { if (statusEl) statusEl.textContent = text; };

    const snapshot = () => JSON.stringify(collectForm(form));

    function isDirty() {
      if (!baseline) return false;
      return snapshot() !== baseline;
    }

    function saveDraftLocal() {
      try {
        localStorage.setItem(keyOf(), JSON.stringify({ data: collectForm(form), at: Date.now() }));
        setStatus(`Đã tự lưu nháp lúc ${formatClock(Date.now())}`);
      } catch { /* localStorage đầy hoặc bị chặn — bỏ qua */ }
    }

    function scheduleAutosave() {
      clearTimeout(autosaveTimer);
      autosaveTimer = setTimeout(() => {
        if (isDirty()) saveDraftLocal();
      }, 700);
    }

    function clearDraftLocal() {
      try { localStorage.removeItem(keyOf()); } catch { /* ignore */ }
    }

    /** Gọi sau khi điền dữ liệu gốc (server) vào form để làm mốc so sánh. */
    function setBaselineFromForm() {
      baseline = snapshot();
      setStatus("");
    }

    /** Đọc bản nháp tự lưu; nếu khác dữ liệu gốc thì điền vào form và trả về thời điểm lưu. */
    function restoreDraftIfAny() {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(keyOf()) || "null"); } catch { saved = null; }
      if (!saved || !saved.data) return null;
      if (JSON.stringify(saved.data) === snapshot()) return null;
      fillForm(form, saved.data);
      restoreNotice = `Đã phục hồi bản nháp tự lưu lúc ${formatClock(saved.at)}`;
      setStatus(restoreNotice);
      return saved.at;
    }

    /** Gọi sau khi lưu thành công lên server: cập nhật mốc, xóa nháp cục bộ. */
    function markSaved() {
      baseline = snapshot();
      clearDraftLocal();
      restoreNotice = "";
      setStatus(`Đã lưu lúc ${formatClock(Date.now())}`);
    }

    /* Autosave khi người dùng nhập liệu */
    form.addEventListener("input", scheduleAutosave);
    form.addEventListener("change", scheduleAutosave);

    /* Luôn flush nháp khi rời/ẩn trang */
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && isDirty()) saveDraftLocal();
    });
    window.addEventListener("pagehide", () => { if (isDirty()) saveDraftLocal(); });

    /* Xác nhận trước khi đóng/tải lại tab khi có thay đổi chưa lưu */
    window.addEventListener("beforeunload", (e) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = "";
        return e.returnValue;
      }
    });

    /* Xác nhận khi bấm liên kết điều hướng nội bộ (trừ liên kết xem trước _blank) */
    document.addEventListener("click", (e) => {
      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!anchor || anchor.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      let url;
      try { url = new URL(anchor.href, location.href); } catch { return; }
      if (url.origin !== location.origin) return;
      if (!isDirty()) return;
      if (!confirm(`${entityLabel} có thay đổi chưa lưu. Vẫn rời trang?`)) {
        e.preventDefault();
        return;
      }
      // Cho phép rời trang mà không bật hộp thoại beforeunload lần nữa
      baseline = snapshot();
      clearDraftLocal();
    });

    return {
      isDirty,
      setBaselineFromForm,
      restoreDraftIfAny,
      markSaved,
      saveDraftLocal,
      getRestoreNotice: () => restoreNotice
    };
  }

  /* ---------- Phím tắt Ctrl/Cmd + S ---------- */
  function bindSaveShortcut(form, onSave) {
    form.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSave();
      }
    });
  }

  window.NoobieEditor = {
    collectForm,
    fillForm,
    bindSlugAutoFill,
    initPreview,
    createSession,
    bindSaveShortcut
  };
})();
