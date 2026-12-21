/**
 * page-editor.js — trang soạn thảo Custom Page riêng của /noobie-admin:
 *  - page-new.html: tạo trang mới
 *  - page-edit.html?id=<id>: sửa trang có sẵn
 *  - Autosave nháp vào localStorage + phục hồi khi mở lại
 *  - Xác nhận khi thoát khi còn thay đổi chưa lưu
 *  - Xem trước Markdown/HTML, phím tắt Ctrl+S
 */
(() => {
  const U = window.SiteUtils;

  const LIST_URL = "/noobie-admin/index.html#pages";
  let mode = location.pathname.includes("page-edit") ? "edit" : "new";
  let editId = mode === "edit" ? Number(new URLSearchParams(location.search).get("id") || 0) : 0;

  // page-edit.html thiếu ?id= -> chuyển về trang tạo mới
  if (mode === "edit" && !editId) {
    location.replace("/noobie-admin/page-new.html");
    return;
  }

  function shellHtml() {
    const heading = mode === "edit" ? "Sửa Custom Page" : "Tạo Custom Page";
    return `
      <div class="adm-editor">
        <header class="adm-editor-topbar">
          <div class="adm-editor-topbar-left">
            <a href="${LIST_URL}" class="btn btn-text"><span class="material-symbols-outlined icon-sm">arrow_back</span>Danh sách Custom Page</a>
            <h1>${heading}</h1>
          </div>
          <div class="adm-editor-topbar-right">
            <span class="adm-autosave-status" id="autosave-status"></span>
            <a class="btn btn-outline" id="view-live" target="_blank" rel="noopener noreferrer" hidden>
              <span class="material-symbols-outlined icon-sm">open_in_new</span>Xem
            </a>
            <button type="button" class="btn btn-primary" id="save-btn">
              <span class="material-symbols-outlined icon-sm">save</span>Lưu trang
            </button>
          </div>
        </header>

        <form id="editor-form" class="adm-editor-form" autocomplete="off">
          <div class="adm-form-grid">
            <div class="m3-field"><span class="m3-field-label">Tiêu đề *</span><input class="input" name="title" required placeholder="Giới thiệu bản thân"></div>
            <div class="m3-field"><span class="m3-field-label">Slug (để trống sẽ tự tạo)</span><input class="input" name="slug" placeholder="vd: about-me"></div>
            <div class="m3-field"><span class="m3-field-label">Icon (Material Symbols)</span><input class="input" name="icon" placeholder="devices"></div>
            <div class="m3-field">
              <span class="m3-field-label">Loại nội dung</span>
              <select class="input" name="type">
                <option value="markdown" selected>Markdown (an toàn)</option>
                <option value="html">HTML (nâng cao, giữ nguyên thẻ)</option>
              </select>
            </div>
            <div class="m3-field">
              <span class="m3-field-label">Layout</span>
              <select class="input" name="layout">
                <option value="article" selected>article</option>
                <option value="wide">wide</option>
                <option value="blank">blank</option>
              </select>
            </div>
            <div class="m3-field"><span class="m3-field-label">Nhãn Navbar</span><input class="input" name="navLabel" placeholder="Hiện tên này ở menu"></div>
            <div class="m3-field"><span class="m3-field-label">Vị trí Navbar</span><input type="number" class="input" name="navOrder" placeholder="0"></div>
            <div class="m3-field"><span class="m3-field-label">Mô tả SEO</span><input class="input" name="description"></div>
          </div>
          <div>
            <div class="m3-tabs" data-m3-tabs>
              <button type="button" class="m3-tab active" data-tab="write">Viết</button>
              <button type="button" class="m3-tab" data-tab="preview" id="page-preview-tab">Xem trước</button>
            </div>
            <div class="m3-tab-panel active" data-tab-panel="write">
              <textarea class="textarea editor-textarea" name="content" rows="20" spellcheck="false" placeholder="Nội dung trang (Markdown hoặc HTML)..."></textarea>
            </div>
            <div class="m3-tab-panel" data-tab-panel="preview">
              <div class="adm-preview-box article-body" id="page-preview-box"></div>
            </div>
          </div>
          <div class="adm-switch-row">
            <label class="m3-switch">
              <input type="checkbox" name="showTitle" checked>
              <span class="m3-switch-track"></span>
              <span>Hiện tiêu đề</span>
            </label>
            <label class="m3-switch">
              <input type="checkbox" name="nav">
              <span class="m3-switch-track"></span>
              <span>Hiện ở Navbar</span>
            </label>
            <label class="m3-switch">
              <input type="checkbox" name="footer">
              <span class="m3-switch-track"></span>
              <span>Hiện ở Footer</span>
            </label>
            <label class="m3-switch">
              <input type="checkbox" name="noindex">
              <span class="m3-switch-track"></span>
              <span>Chặn SEO (noindex)</span>
            </label>
            <label class="m3-switch">
              <input type="checkbox" name="draft">
              <span class="m3-switch-track"></span>
              <span>Nháp</span>
            </label>
          </div>
        </form>
      </div>`;
  }

  async function loadRecord() {
    if (mode === "new") return null;
    const list = await window.SiteAPI.adminRequest("/pages");
    const page = (Array.isArray(list) ? list : []).find((p) => p.id === editId);
    if (!page) throw new Error(`Không tìm thấy Custom Page #${editId}.`);
    return page;
  }

  function buildPayload(form) {
    const data = NoobieEditor.collectForm(form);
    const navOrderRaw = String(data.navOrder ?? "").trim();
    return {
      title: String(data.title || "").trim(),
      slug: String(data.slug || "").trim(),
      icon: String(data.icon || "").trim(),
      type: data.type === "html" ? "html" : "markdown",
      layout: ["article", "wide", "blank"].includes(data.layout) ? data.layout : "article",
      navLabel: String(data.navLabel || "").trim(),
      navOrder: navOrderRaw === "" ? null : Number(navOrderRaw),
      description: String(data.description || "").trim(),
      content: String(data.content || ""),
      showTitle: Boolean(data.showTitle),
      nav: Boolean(data.nav),
      footer: Boolean(data.footer),
      noindex: Boolean(data.noindex),
      draft: Boolean(data.draft)
    };
  }

  function initEditor(page) {
    const root = document.getElementById("admin-root");
    root.innerHTML = shellHtml();

    const form = root.querySelector("#editor-form");
    const statusEl = root.querySelector("#autosave-status");
    const saveBtn = root.querySelector("#save-btn");
    const viewLive = root.querySelector("#view-live");
    if (page) NoobieEditor.fillForm(form, page);

    const session = NoobieEditor.createSession({
      form,
      storageKey: () => `noobie:autosave:page:${mode === "edit" ? editId : "new"}`,
      statusEl,
      entityLabel: "Custom Page"
    });
    session.setBaselineFromForm();
    if (session.restoreDraftIfAny()) {
      window.showSnackbar?.(session.getRestoreNotice(), { duration: 5000 });
    }

    NoobieEditor.bindSlugAutoFill(form.querySelector('[name="title"]'), form.querySelector('[name="slug"]'));
    NoobieEditor.initPreview({
      form,
      textarea: form.querySelector('[name="content"]'),
      pane: root.querySelector("#page-preview-box"),
      typeGetter: () => form.querySelector('[name="type"]').value,
      previewTab: root.querySelector("#page-preview-tab")
    });
    NoobieEditor.bindSaveShortcut(form, save);

    const updateViewLive = (slug) => {
      if (!slug) return;
      viewLive.hidden = false;
      viewLive.href = `/page.html?slug=${encodeURIComponent(slug)}`;
    };
    updateViewLive(page?.slug);

    async function save() {
      const payload = buildPayload(form);
      if (!payload.title) {
        window.showSnackbar?.("Vui lòng nhập tiêu đề trang.");
        form.querySelector('[name="title"]').focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        let saved;
        if (mode === "edit") {
          saved = await window.SiteAPI.adminRequest(`/pages/${editId}`, { method: "PUT", body: payload });
        } else {
          saved = await window.SiteAPI.adminRequest("/pages", { method: "POST", body: payload });
        }
        session.markSaved();
        window.showSnackbar?.("Đã lưu Custom Page");
        if (mode === "new") {
          // Chuyển sang chế độ sửa bản ghi vừa tạo mà không tải lại trang
          mode = "edit";
          editId = saved.id;
          history.replaceState(null, "", `/noobie-admin/page-edit.html?id=${saved.id}`);
          root.querySelector(".adm-editor-topbar h1").textContent = "Sửa Custom Page";
        }
        updateViewLive(saved.slug);
      } catch (err) {
        window.showSnackbar?.(err.message);
      } finally {
        saveBtn.disabled = false;
      }
    }

    saveBtn.addEventListener("click", save);
  }

  window.NoobieAdmin.boot({
    skipAutoMigrate: true,
    onReady: async () => {
      let page = null;
      if (mode === "edit") {
        try {
          page = await loadRecord();
        } catch (err) {
          window.showSnackbar?.(err.message);
          location.replace(LIST_URL);
          return;
        }
      }
      initEditor(page);
    }
  });
})();
