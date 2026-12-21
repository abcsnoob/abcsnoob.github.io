/**
 * post-editor.js — trang soạn thảo bài viết riêng của /noobie-admin:
 *  - post-new.html: tạo bài viết mới
 *  - post-edit.html?id=<id>: sửa bài viết có sẵn
 *  - Autosave nháp vào localStorage + phục hồi khi mở lại
 *  - Xác nhận khi thoát khi còn thay đổi chưa lưu
 *  - Xem trước Markdown/HTML, phím tắt Ctrl+S
 */
(() => {
  const U = window.SiteUtils;

  const LIST_URL = "/noobie-admin/index.html#posts";
  const isEditMode = location.pathname.includes("post-edit");
  let mode = isEditMode ? "edit" : "new";
  let editId = mode === "edit" ? Number(new URLSearchParams(location.search).get("id") || 0) : 0;

  // post-edit.html thiếu ?id= -> chuyển về trang tạo mới
  if (mode === "edit" && !editId) {
    location.replace("/noobie-admin/post-new.html");
    return;
  }

  function shellHtml() {
    const heading = mode === "edit" ? "Sửa bài viết" : "Tạo bài viết mới";
    const today = new Date().toISOString().slice(0, 10);
    return `
      <div class="adm-editor">
        <header class="adm-editor-topbar">
          <div class="adm-editor-topbar-left">
            <a href="${LIST_URL}" class="btn btn-text"><span class="material-symbols-outlined icon-sm">arrow_back</span>Danh sách bài viết</a>
            <h1>${heading}</h1>
          </div>
          <div class="adm-editor-topbar-right">
            <span class="adm-autosave-status" id="autosave-status"></span>
            <a class="btn btn-outline" id="view-live" target="_blank" rel="noopener noreferrer" hidden>
              <span class="material-symbols-outlined icon-sm">open_in_new</span>Xem
            </a>
            <button type="button" class="btn btn-primary" id="save-btn">
              <span class="material-symbols-outlined icon-sm">save</span>Lưu bài viết
            </button>
          </div>
        </header>

        <form id="editor-form" class="adm-editor-form" autocomplete="off">
          <div class="adm-form-grid">
            <div class="m3-field"><span class="m3-field-label">Tiêu đề *</span><input class="input" name="title" required placeholder="Tiêu đề bài viết"></div>
            <div class="m3-field"><span class="m3-field-label">Slug (để trống sẽ tự tạo)</span><input class="input" name="slug" placeholder="vi-du-bai-viet"></div>
            <div class="m3-field"><span class="m3-field-label">Ngày đăng</span><input type="date" class="input" name="date" value="${today}"></div>
            <div class="m3-field"><span class="m3-field-label">Tags (phân cách dấu phẩy)</span><input class="input" name="tags" placeholder="JavaScript, Web"></div>
            <div class="m3-field"><span class="m3-field-label">Ảnh bìa (URL)</span><input class="input" name="cover" placeholder="https://..."></div>
            <div class="m3-field"><span class="m3-field-label">Thời gian đọc</span><input class="input" name="readTime" placeholder="3 phút đọc"></div>
          </div>
          <div class="m3-field"><span class="m3-field-label">Mô tả ngắn (excerpt)</span><input class="input" name="excerpt" placeholder="Một câu tóm tắt hiển thị ở danh sách blog và mạng xã hội"></div>
          <div class="m3-field">
            <span class="m3-field-label">Loại nội dung</span>
            <select class="input" name="contentType">
              <option value="markdown" selected>Markdown — an toàn, mọi thẻ HTML gõ vào sẽ hiển thị dạng chữ</option>
              <option value="html">HTML — chèn thẳng thẻ HTML (iframe, video, component...)</option>
            </select>
            <p class="meta" style="margin:4px 0 0">Chỉ admin soạn nội dung nên thẻ HTML được giữ nguyên vẹn khi hiển thị. Cẩn thận khi dán code từ nguồn lạ.</p>
          </div>
          <div>
            <div class="m3-tabs" data-m3-tabs>
              <button type="button" class="m3-tab active" data-tab="write">Viết</button>
              <button type="button" class="m3-tab" data-tab="preview" id="post-preview-tab">Xem trước</button>
            </div>
            <div class="m3-tab-panel active" data-tab-panel="write">
              <textarea class="textarea editor-textarea" name="content" rows="20" spellcheck="false" placeholder="## Tiêu đề mục..."></textarea>
            </div>
            <div class="m3-tab-panel" data-tab-panel="preview">
              <div class="adm-preview-box article-body" id="post-preview-box"></div>
            </div>
          </div>
          <div class="adm-switch-row">
            <label class="m3-switch">
              <input type="checkbox" name="pinned">
              <span class="m3-switch-track"></span>
              <span>Ghim bài viết</span>
            </label>
            <label class="m3-switch">
              <input type="checkbox" name="draft">
              <span class="m3-switch-track"></span>
              <span>Lưu nháp (ẩn khỏi blog)</span>
            </label>
          </div>
        </form>
      </div>`;
  }

  async function loadRecord() {
    if (mode === "new") return null;
    const list = await window.SiteAPI.adminRequest("/posts");
    const post = (Array.isArray(list) ? list : []).find((p) => p.id === editId);
    if (!post) throw new Error(`Không tìm thấy bài viết #${editId}.`);
    return post;
  }

  function buildPayload(form) {
    const data = NoobieEditor.collectForm(form);
    return {
      title: String(data.title || "").trim(),
      slug: String(data.slug || "").trim(),
      date: String(data.date || "").trim(),
      tags: String(data.tags || ""),
      cover: String(data.cover || "").trim(),
      readTime: String(data.readTime || "").trim(),
      excerpt: String(data.excerpt || "").trim(),
      content: String(data.content || ""),
      contentType: data.contentType === "html" ? "html" : "markdown",
      pinned: Boolean(data.pinned),
      draft: Boolean(data.draft)
    };
  }

  function initEditor(post) {
    const root = document.getElementById("admin-root");
    root.innerHTML = shellHtml();

    const form = root.querySelector("#editor-form");
    const statusEl = root.querySelector("#autosave-status");
    const saveBtn = root.querySelector("#save-btn");
    const viewLive = root.querySelector("#view-live");
    if (post) NoobieEditor.fillForm(form, post);

    const session = NoobieEditor.createSession({
      form,
      storageKey: () => `noobie:autosave:post:${mode === "edit" ? editId : "new"}`,
      statusEl,
      entityLabel: "Bài viết"
    });
    session.setBaselineFromForm();
    if (session.restoreDraftIfAny()) {
      window.showSnackbar?.(session.getRestoreNotice(), { duration: 5000 });
    }

    NoobieEditor.bindSlugAutoFill(form.querySelector('[name="title"]'), form.querySelector('[name="slug"]'));
    NoobieEditor.initPreview({
      form,
      textarea: form.querySelector('[name="content"]'),
      pane: root.querySelector("#post-preview-box"),
      typeGetter: () => form.querySelector('[name="contentType"]').value,
      previewTab: root.querySelector("#post-preview-tab")
    });
    NoobieEditor.bindSaveShortcut(form, save);

    const updateViewLive = (slug) => {
      if (!slug) return;
      viewLive.hidden = false;
      viewLive.href = `/post.html?slug=${encodeURIComponent(slug)}`;
    };
    updateViewLive(post?.slug);

    async function save() {
      const payload = buildPayload(form);
      if (!payload.title) {
        window.showSnackbar?.("Vui lòng nhập tiêu đề bài viết.");
        form.querySelector('[name="title"]').focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        let saved;
        if (mode === "edit") {
          saved = await window.SiteAPI.adminRequest(`/posts/${editId}`, { method: "PUT", body: payload });
        } else {
          saved = await window.SiteAPI.adminRequest("/posts", { method: "POST", body: payload });
        }
        session.markSaved();
        window.showSnackbar?.("Đã lưu bài viết");
        if (mode === "new") {
          // Chuyển sang chế độ sửa bản ghi vừa tạo mà không tải lại trang
          mode = "edit";
          editId = saved.id;
          history.replaceState(null, "", `/noobie-admin/post-edit.html?id=${saved.id}`);
          root.querySelector(".adm-editor-topbar h1").textContent = "Sửa bài viết";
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
      let post = null;
      if (mode === "edit") {
        try {
          post = await loadRecord();
        } catch (err) {
          window.showSnackbar?.(err.message);
          location.replace(LIST_URL);
          return;
        }
      }
      initEditor(post);
    }
  });
})();
