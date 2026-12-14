(() => {
"use strict";

const tabs = [...document.querySelectorAll("[data-workspace-tool]")];
const panels = [...document.querySelectorAll("[data-workspace-panel]")];
if (!tabs.length) return;

const $ = (id) => document.getElementById(id);
const workspacePicker = $("workspace-picker");
const documentPicker = $("workspace-document-picker");
const cloudStatus = $("workspace-cloud-status");
let activeWorkspaceId = "";
let activeDocument = null;
let workspaces = [];
let documents = [];
let slideCount = 1;

const read = (key) => { try { return localStorage.getItem("estim-workspace-" + key) || ""; } catch { return ""; } };
const write = (key, value) => { try { localStorage.setItem("estim-workspace-" + key, value); return true; } catch { return false; } };
const hasSession = () => typeof getSessionToken === "function" && Boolean(getSessionToken());

function status(message, target = cloudStatus) {
  if (target) target.textContent = message;
}

function selectTool(name) {
  tabs.forEach((tab) => {
    const active = tab.dataset.workspaceTool === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  panels.forEach((panel) => {
    const active = panel.dataset.workspacePanel === name;
    panel.hidden = !active;
    panel.classList.toggle("active", active);
  });
}
tabs.forEach((tab) => tab.addEventListener("click", () => selectTool(tab.dataset.workspaceTool)));

function safeHtml(value) {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(String(value || ""), "text/html");
  parsed.querySelectorAll("script,style,iframe,object,embed,form,link,meta").forEach((node) => node.remove());
  parsed.body.querySelectorAll("*").forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const val = attribute.value.trim().toLowerCase();
      if (name.startsWith("on") || ((name === "href" || name === "src") && val.startsWith("javascript:"))) {
        node.removeAttribute(attribute.name);
      }
    });
  });
  return parsed.body.innerHTML;
}

function renderNotes(notes) {
  const container = $("workspace-notes");
  if (!container) return;
  container.replaceChildren();
  if (!Array.isArray(notes) || notes.length === 0) {
    const empty = document.createElement("p");
    empty.className = "workspace-empty";
    empty.textContent = "Votre tableau est vide. Ajoutez votre première idée.";
    container.appendChild(empty);
    return;
  }
  notes.forEach((value) => {
    const card = document.createElement("article");
    card.className = "workspace-note";
    card.textContent = String(value);
    container.appendChild(card);
  });
}

function currentToolData() {
  const tool = panels.find((panel) => !panel.hidden)?.dataset.workspacePanel || "docs";
  if (tool === "docs") {
    return { type: "DOCUMENT", title: $("workspace-doc-title").value.trim() || "Document sans titre", content: { html: $("workspace-doc-editor").innerHTML } };
  }
  if (tool === "memoire") {
    return { type: "THESIS", title: $("workspace-memory-title").value.trim() || "Mémoire sans titre", content: { html: $("workspace-memory-editor").innerHTML } };
  }
  if (tool === "sheets") {
    const cells = {};
    document.querySelectorAll("[data-cell]").forEach((cell) => { cells[cell.dataset.cell] = cell.value; });
    return { type: "SPREADSHEET", title: "Feuille de calcul", content: { cells } };
  }
  if (tool === "slides") {
    const slides = [...document.querySelectorAll("#workspace-slides-list .workspace-slide")].map((card) => ({
      title: card.querySelector("input")?.value || "",
      body: card.querySelector("textarea")?.value || ""
    }));
    return { type: "PRESENTATION", title: "Présentation", content: { slides } };
  }
  const notes = [...document.querySelectorAll("#workspace-notes .workspace-note")].map((card) => card.textContent || "");
  return { type: "WHITEBOARD", title: "Tableau d'idées", content: { notes } };
}

function populateDocument(doc) {
  const content = doc?.content && typeof doc.content === "object" ? doc.content : {};
  activeDocument = doc || null;
  if (!doc) {
    $("workspace-doc-title").value = "";
    $("workspace-doc-editor").innerHTML = "";
    $("workspace-memory-title").value = "";
    $("workspace-memory-editor").innerHTML = "";
    document.querySelectorAll("[data-cell]").forEach((cell) => { cell.value = ""; });
    $("workspace-slides-list").replaceChildren();
    slideCount = 0;
    renderNotes([]);
    selectTool("docs");
    return;
  }
  if (doc.type === "DOCUMENT") {
    $("workspace-doc-title").value = doc.title || "";
    $("workspace-doc-editor").innerHTML = safeHtml(content.html);
    selectTool("docs");
  } else if (doc.type === "THESIS") {
    $("workspace-memory-title").value = doc.title || "";
    $("workspace-memory-editor").innerHTML = safeHtml(content.html);
    selectTool("memoire");
  } else if (doc.type === "SPREADSHEET") {
    const cells = content.cells && typeof content.cells === "object" ? content.cells : {};
    document.querySelectorAll("[data-cell]").forEach((cell) => { cell.value = String(cells[cell.dataset.cell] ?? ""); });
    selectTool("sheets");
  } else if (doc.type === "PRESENTATION") {
    const slides = Array.isArray(content.slides) ? content.slides : [];
    $("workspace-slides-list").replaceChildren();
    slideCount = 0;
    slides.forEach((slide) => addSlide(slide.title, slide.body));
    if (!slides.length) addSlide();
    selectTool("slides");
  } else if (doc.type === "WHITEBOARD") {
    renderNotes(content.notes);
    selectTool("board");
  }
}

function addSlide(title = "", body = "") {
  slideCount++;
  const card = document.createElement("article");
  card.className = "workspace-slide";
  const label = document.createElement("span");
  label.textContent = "DIAPOSITIVE " + slideCount;
  const heading = document.createElement("input");
  heading.setAttribute("aria-label", "Titre de la diapositive " + slideCount);
  heading.placeholder = "Titre de la diapositive";
  heading.value = title;
  const text = document.createElement("textarea");
  text.setAttribute("aria-label", "Contenu de la diapositive " + slideCount);
  text.placeholder = "Points essentiels…";
  text.value = body;
  card.append(label, heading, text);
  $("workspace-slides-list").appendChild(card);
}

async function loadWorkspaceList() {
  if (!hasSession()) {
    status("Connectez-vous à votre compte ESTIM pour accéder aux espaces enregistrés sur le serveur.");
    if (workspacePicker) workspacePicker.innerHTML = '<option value="">Connexion requise</option>';
    return;
  }
  status("Chargement de vos espaces…");
  try {
    const result = await apiRequest("/api/workspaces");
    workspaces = Array.isArray(result.workspaces) ? result.workspaces : [];
    workspacePicker.replaceChildren();
    if (!workspaces.length) {
      workspacePicker.add(new Option("Aucun espace — créez votre premier espace", ""));
      activeWorkspaceId = "";
      activeDocument = null;
      documentPicker.innerHTML = '<option value="">Aucun document</option>';
      status("Aucun espace pour le moment. Créez votre premier espace de travail.");
      return;
    }
    workspaces.forEach((workspace) => workspacePicker.add(new Option(workspace.name + " · " + (workspace._count?.documents || 0) + " document(s)", workspace.id)));
    const stillAvailable = workspaces.some((workspace) => workspace.id === activeWorkspaceId);
    activeWorkspaceId = stillAvailable ? activeWorkspaceId : workspaces[0].id;
    workspacePicker.value = activeWorkspaceId;
    await loadDocuments();
    await loadWorkspaceMembers();
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de charger vos espaces.");
  }
}

async function loadDocuments() {
  if (!activeWorkspaceId) return;
  status("Chargement des documents de l’espace…");
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents");
    documents = Array.isArray(result.documents) ? result.documents : [];
    documentPicker.replaceChildren();
    documentPicker.add(new Option("Nouveau document", ""));
    documents.forEach((doc) => documentPicker.add(new Option(doc.title + " · v" + doc.version, doc.id)));
    activeDocument = null;
    populateDocument(null);
    status("Espace connecté. " + documents.length + " document(s) enregistré(s) sur le serveur.");
    await loadWorkspaceMembers();
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de charger les documents.");
  }
}

async function openDocument(id) {
  if (!id) {
    populateDocument(null);
    await loadDocumentRevisions();
    status("Nouveau document : choisissez un outil puis enregistrez votre travail.");
    return;
  }
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(id));
    populateDocument(result.document);
    status("Document chargé depuis le serveur. Version " + result.document.version + ".");
    await loadDocumentComments();
    await loadDocumentRevisions();
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible d’ouvrir ce document.");
  }
}

async function loadDocumentRevisions() {
  const list = $("workspace-revisions-list");
  const target = $("workspace-revisions-status");
  if (!list || !activeWorkspaceId || !activeDocument?.id || !hasSession()) {
    if (list) list.innerHTML = '<p class="workspace-empty">Ouvrez un document enregistré pour consulter son historique.</p>';
    if (target) target.textContent = "Chaque sauvegarde crée une nouvelle version.";
    return;
  }
  if (target) target.textContent = "Chargement de l’historique…";
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id) + "/revisions");
    list.replaceChildren();
    if (!result.revisions?.length) {
      list.innerHTML = '<p class="workspace-empty">Aucune version archivée pour ce document.</p>';
    }
    (result.revisions || []).forEach((revision) => {
      const item = document.createElement("article");
      item.className = "workspace-comment-item";
      const heading = document.createElement("div");
      heading.className = "workspace-comment-meta";
      const version = document.createElement("strong");
      version.textContent = "Version " + revision.version + (revision.version === result.currentVersion ? " · actuelle" : "");
      const date = document.createElement("time");
      date.dateTime = revision.createdAt;
      date.textContent = new Date(revision.createdAt).toLocaleString("fr-FR");
      heading.append(version, date);
      const author = document.createElement("p");
      author.textContent = "Enregistrée par " + ([revision.author?.firstName, revision.author?.lastName].filter(Boolean).join(" ") || "un membre");
      item.append(heading, author);
      if (result.canRestore && revision.version !== result.currentVersion) {
        const restore = document.createElement("button");
        restore.type = "button";
        restore.className = "workspace-action workspace-action-secondary";
        restore.textContent = "Restaurer cette version";
        restore.addEventListener("click", async () => {
          if (!confirm("Restaurer cette version ? Le contenu actuel sera conservé dans l’historique comme une nouvelle version.")) return;
          restore.disabled = true;
          try {
            const restored = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id) + "/revisions/" + encodeURIComponent(revision.id) + "/restore", { method: "POST" });
            activeDocument = restored.document;
            await openDocument(activeDocument.id);
            status("Version " + restored.restoredFromVersion + " restaurée. Une nouvelle version a été créée.", target);
          } catch (error) {
            status(error instanceof Error ? error.message : "Impossible de restaurer cette version.", target);
            restore.disabled = false;
          }
        });
        item.appendChild(restore);
      }
      list.appendChild(item);
    });
    if (target) target.textContent = result.revisions.length + " version(s) conservée(s).";
  } catch (error) {
    if (target) target.textContent = error instanceof Error ? error.message : "Impossible de charger l’historique.";
  }
}

$("workspace-revisions-refresh")?.addEventListener("click", () => { void loadDocumentRevisions(); });

async function loadDocumentComments() {
  const list = $("workspace-comments-list");
  const form = $("workspace-comment-form");
  if (!list || !activeWorkspaceId || !activeDocument?.id || !hasSession()) {
    if (list) list.innerHTML = '<p class="workspace-empty">Ouvrez un document enregistré pour afficher les commentaires.</p>';
    if (form) form.hidden = true;
    return;
  }
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id) + "/comments");
    if (form) form.hidden = !result.canComment;
    list.replaceChildren();
    if (!result.comments?.length) {
      list.innerHTML = '<p class="workspace-empty">Aucun commentaire pour le moment. Lancez la discussion.</p>';
    }
    (result.comments || []).forEach((comment) => {
      const item = document.createElement("article");
      item.className = "workspace-comment-item" + (comment.resolvedAt ? " is-resolved" : "");
      const heading = document.createElement("div");
      heading.className = "workspace-comment-meta";
      const author = document.createElement("strong");
      author.textContent = [comment.author?.firstName, comment.author?.lastName].filter(Boolean).join(" ") || "Membre";
      const date = document.createElement("time");
      date.dateTime = comment.createdAt;
      date.textContent = new Date(comment.createdAt).toLocaleString("fr-FR");
      heading.append(author, date);
      const body = document.createElement("p");
      body.textContent = comment.body;
      item.append(heading, body);
      if (comment.resolvedAt) {
        const state = document.createElement("small");
        state.textContent = "Discussion résolue";
        item.appendChild(state);
      } else if (comment.author?.id === result.currentUserId || result.canManage) {
        const resolve = document.createElement("button");
        resolve.type = "button";
        resolve.className = "workspace-action workspace-action-secondary";
        resolve.textContent = "Marquer comme résolu";
        resolve.addEventListener("click", async () => {
          resolve.disabled = true;
          try {
            await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id) + "/comments/" + encodeURIComponent(comment.id), {
              method: "PATCH", body: JSON.stringify({ resolved: true })
            });
            await loadDocumentComments();
          } catch (error) {
            status(error instanceof Error ? error.message : "Impossible de résoudre ce commentaire.", $("workspace-comment-status"));
            resolve.disabled = false;
          }
        });
        item.appendChild(resolve);
      }
      list.appendChild(item);
    });
    status("Discussion actualisée · " + (result.comments?.length || 0) + " commentaire(s).", $("workspace-comment-status"));
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de charger les commentaires.", $("workspace-comment-status"));
  }
}

async function checkForRemoteDocumentChanges() {
  if (!activeWorkspaceId || !activeDocument?.id || !hasSession()) return;
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id));
    if (result.document.version > activeDocument.version) {
      const target = $("workspace-cloud-status");
      if (!target || target.dataset.remoteVersion === String(result.document.version)) return;
      target.dataset.remoteVersion = String(result.document.version);
      target.replaceChildren();
      const message = document.createElement("span");
      message.textContent = "Une nouvelle version du document est disponible (version " + result.document.version + "). ";
      const reload = document.createElement("button");
      reload.type = "button";
      reload.className = "workspace-action";
      reload.textContent = "Recharger la version";
      reload.addEventListener("click", () => { void openDocument(activeDocument.id); });
      target.append(message, reload);
    }
  } catch { /* Une vérification temporairement indisponible ne bloque pas l’édition. */ }
}

$("workspace-comment-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeDocument?.id || !activeWorkspaceId) return status("Enregistrez d’abord ce document pour ouvrir sa discussion.", $("workspace-comment-status"));
  const input = $("workspace-comment-input");
  const body = input.value.trim();
  if (!body) return;
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id) + "/comments", {
      method: "POST", body: JSON.stringify({ body })
    });
    input.value = "";
    await loadDocumentComments();
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de publier le commentaire.", $("workspace-comment-status"));
  } finally {
    button.disabled = false;
  }
});

$("workspace-comments-refresh")?.addEventListener("click", () => { void loadDocumentComments(); void checkForRemoteDocumentChanges(); });

async function saveCurrentDocument() {
  if (!hasSession()) {
    status("Connectez-vous avant d’enregistrer un document partagé.");
    return;
  }
  if (!activeWorkspaceId) {
    status("Créez ou sélectionnez d’abord un espace de travail.");
    return;
  }
  const data = currentToolData();
  if (data.type === "DOCUMENT") { write("docs-title", data.title); write("docs-body", data.content.html); }
  if (data.type === "THESIS") { write("memoire-title", data.title); write("memoire-body", data.content.html); }
  if (data.type === "SPREADSHEET") Object.entries(data.content.cells).forEach(([key, value]) => write("sheet-" + key, value));
  status("Enregistrement sur le serveur…");
  try {
    let result;
    if (activeDocument && activeDocument.type === data.type) {
      result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents/" + encodeURIComponent(activeDocument.id), {
        method: "PATCH",
        body: JSON.stringify({ expectedVersion: activeDocument.version, title: data.title, content: data.content })
      });
    } else {
      result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents", {
        method: "POST",
        body: JSON.stringify(data)
      });
    }
    activeDocument = result.document;
    const cloudNotice = $("workspace-cloud-status");
    if (cloudNotice) delete cloudNotice.dataset.remoteVersion;
    await loadDocumentsKeepSelection();
    await loadDocumentComments();
    await loadDocumentRevisions();
    status("Enregistré sur le serveur · version " + activeDocument.version + ".");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Échec de l’enregistrement.";
    if (message.includes("409") || message.toLowerCase().includes("version")) {
      status("Ce document a été modifié ailleurs. Rechargez-le avant de réessayer pour éviter d’écraser le travail d’un autre membre.");
    } else {
      status(message);
    }
  }
}

async function loadDocumentsKeepSelection() {
  const savedId = activeDocument?.id;
  const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/documents");
  documents = Array.isArray(result.documents) ? result.documents : [];
  documentPicker.replaceChildren();
  documentPicker.add(new Option("Nouveau document", ""));
  documents.forEach((doc) => documentPicker.add(new Option(doc.title + " · v" + doc.version, doc.id)));
  documentPicker.value = savedId || "";
}

$("workspace-create-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!hasSession()) { status("Connectez-vous avant de créer un espace."); return; }
  const name = $("workspace-create-name").value.trim();
  if (!name) return;
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const result = await apiRequest("/api/workspaces", {
      method: "POST",
      body: JSON.stringify({ name, kind: $("workspace-create-kind").value })
    });
    $("workspace-create-name").value = "";
    activeWorkspaceId = result.workspace.id;
    await loadWorkspaceList();
    workspacePicker.value = activeWorkspaceId;
    status("Espace créé. Vous en êtes le propriétaire.");
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de créer cet espace.");
  } finally {
    button.disabled = false;
  }
});

workspacePicker?.addEventListener("change", async () => {
  activeWorkspaceId = workspacePicker.value;
  activeDocument = null;
  await loadDocuments();
  await loadDocumentComments();
});
documentPicker?.addEventListener("change", () => { void openDocument(documentPicker.value); });
$("workspace-refresh")?.addEventListener("click", () => { void loadWorkspaceList(); });

document.querySelectorAll("[data-workspace-save]").forEach((button) => {
  button.addEventListener("click", () => { void saveCurrentDocument(); });
});

$("workspace-add-slide")?.addEventListener("click", () => addSlide());

$("workspace-memory-template")?.addEventListener("click", () => {
  $("workspace-memory-editor").innerHTML = '<h2>Page de garde</h2><p>Titre du mémoire · Nom de l’étudiant · Filière · Année académique · Encadreur</p><h2>Dédicace</h2><p>À compléter.</p><h2>Remerciements</h2><p>À compléter.</p><h2>Résumé et mots-clés</h2><p>À compléter.</p><h2>Table des matières</h2><p>À générer après structuration du document.</p><h2>Introduction générale</h2><p>Contexte, problématique, objectifs, hypothèses, méthodologie et annonce du plan.</p><h2>Chapitre 1 — Cadre théorique et conceptuel</h2><p>À compléter.</p><h2>Chapitre 2 — Cadre méthodologique</h2><p>À compléter.</p><h2>Chapitre 3 — Présentation, analyse et discussion des résultats</h2><p>À compléter.</p><h2>Conclusion générale et recommandations</h2><p>À compléter.</p><h2>Bibliographie</h2><p>Références à compléter selon les normes demandées par l’établissement.</p><h2>Annexes</h2><p>À compléter.</p>';
});

$("workspace-note-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("workspace-note-input");
  const value = input.value.trim();
  if (!value) return;
  const notes = [...document.querySelectorAll("#workspace-notes .workspace-note")].map((card) => card.textContent || "");
  notes.push(value);
  renderNotes(notes);
  input.value = "";
});

async function loadWorkspaceMembers() {
  const list = $("workspace-members-list");
  const invitationsList = $("workspace-invitations-list");
  const inviteForm = $("workspace-invite-form");
  if (!activeWorkspaceId || !hasSession()) {
    if (list) list.innerHTML = '<p class="workspace-empty">Connectez-vous et sélectionnez un espace.</p>';
    if (inviteForm) inviteForm.hidden = true;
    return;
  }
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/members");
    if (inviteForm) inviteForm.hidden = !result.canManage;
    if (list) {
      list.replaceChildren();
      (result.members || []).forEach((member) => {
        const item = document.createElement("div");
        item.className = "workspace-member-item";
        const name = document.createElement("strong");
        name.textContent = [member.user?.firstName, member.user?.lastName].filter(Boolean).join(" ") || member.user?.email || "Membre";
        const email = document.createElement("span");
        email.textContent = member.user?.email || "";
        const role = document.createElement("small");
        role.textContent = ({ OWNER: "Propriétaire", EDITOR: "Modification", COMMENTER: "Commentaire", VIEWER: "Lecture seule" })[member.role] || member.role;
        item.append(name, email, role);
        if (result.canManage && member.role !== "OWNER") {
          const rolePicker = document.createElement("select");
          rolePicker.className = "workspace-role-picker";
          rolePicker.setAttribute("aria-label", "Rôle de " + (name.textContent || "ce membre"));
          [
            ["EDITOR", "Modification"],
            ["COMMENTER", "Commentaire"],
            ["VIEWER", "Lecture seule"]
          ].forEach(([value, label]) => rolePicker.add(new Option(label, value)));
          rolePicker.value = member.role;
          const saveRole = document.createElement("button");
          saveRole.type = "button";
          saveRole.className = "workspace-action workspace-action-secondary";
          saveRole.textContent = "Modifier le rôle";
          saveRole.addEventListener("click", async () => {
            saveRole.disabled = true;
            try {
              await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/members/" + encodeURIComponent(member.id), {
                method: "PATCH",
                body: JSON.stringify({ role: rolePicker.value })
              });
              status("Rôle du membre mis à jour.", $("workspace-invite-status"));
              await loadWorkspaceMembers();
            } catch (error) {
              status(error instanceof Error ? error.message : "Impossible de modifier le rôle.", $("workspace-invite-status"));
              saveRole.disabled = false;
            }
          });
          item.append(rolePicker, saveRole);
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "workspace-action workspace-action-secondary";
          remove.textContent = "Retirer";
          remove.addEventListener("click", async () => {
            if (!confirm("Retirer ce membre de l’espace ?")) return;
            remove.disabled = true;
            try {
              await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/members/" + encodeURIComponent(member.id), { method: "DELETE" });
              status("Membre retiré de l’espace.", $("workspace-invite-status"));
              await loadWorkspaceMembers();
            } catch (error) {
              status(error instanceof Error ? error.message : "Impossible de retirer ce membre.", $("workspace-invite-status"));
              remove.disabled = false;
            }
          });
          item.appendChild(remove);
        }
        list.appendChild(item);
      });
      if (!result.members?.length) list.innerHTML = '<p class="workspace-empty">Aucun membre enregistré.</p>';
    }
    if (invitationsList) invitationsList.replaceChildren();
    if (result.canManage) {
      const pending = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/invitations");
      (pending.invitations || []).forEach((invitation) => {
        const item = document.createElement("div");
        item.className = "workspace-invitation-item";
        const detail = document.createElement("span");
        detail.textContent = invitation.email + " · " + (invitation.role === "EDITOR" ? "Modification" : "Lecture seule") + " · expire le " + new Date(invitation.expiresAt).toLocaleDateString("fr-FR");
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "workspace-action workspace-action-secondary";
        revoke.textContent = "Révoquer";
        revoke.addEventListener("click", async () => {
          revoke.disabled = true;
          try {
            await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/invitations/" + encodeURIComponent(invitation.id), { method: "DELETE" });
            status("Invitation révoquée.", $("workspace-invite-status"));
            await loadWorkspaceMembers();
          } catch (error) {
            status(error instanceof Error ? error.message : "Impossible de révoquer l’invitation.", $("workspace-invite-status"));
            revoke.disabled = false;
          }
        });
        item.append(detail, revoke);
        invitationsList.appendChild(item);
      });
    }
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de charger les membres.", $("workspace-invite-status"));
  }
}

$("workspace-invite-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeWorkspaceId) return status("Sélectionnez d’abord un espace.", $("workspace-invite-status"));
  const email = $("workspace-invite-email").value.trim();
  const role = $("workspace-invite-role").value;
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const result = await apiRequest("/api/workspaces/" + encodeURIComponent(activeWorkspaceId) + "/invitations", {
      method: "POST",
      body: JSON.stringify({ email, role })
    });
    const inviteUrl = new URL(location.href);
    inviteUrl.searchParams.set("workspaceInvite", result.token);
    inviteUrl.hash = "workspace";
    const holder = $("workspace-invite-status");
    holder.replaceChildren();
    const message = document.createElement("span");
    message.textContent = "Invitation créée (valable 7 jours). Copiez et transmettez ce lien à " + email + " : ";
    const link = document.createElement("input");
    link.type = "text";
    link.readOnly = true;
    link.value = inviteUrl.toString();
    link.setAttribute("aria-label", "Lien d’invitation sécurisé");
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "workspace-action";
    copy.textContent = "Copier le lien";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(inviteUrl.toString());
        copy.textContent = "Lien copié";
      } catch {
        link.focus();
        link.select();
        status("Sélectionnez le lien puis copiez-le.", holder);
      }
    });
    holder.append(message, link, copy);
    $("workspace-invite-email").value = "";
    await loadWorkspaceMembers();
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible de créer l’invitation.", $("workspace-invite-status"));
  } finally {
    button.disabled = false;
  }
});

$("workspace-members-refresh")?.addEventListener("click", () => { void loadWorkspaceMembers(); });

async function acceptWorkspaceInviteFromUrl() {
  const token = new URLSearchParams(location.search).get("workspaceInvite");
  if (!token) return;
  if (!hasSession()) {
    status("Invitation détectée. Connectez-vous avec l’adresse e-mail invitée, puis actualisez cette page.", $("workspace-invite-status"));
    return;
  }
  try {
    const result = await apiRequest("/api/workspace-invitations/accept", {
      method: "POST",
      body: JSON.stringify({ token })
    });
    const url = new URL(location.href);
    url.searchParams.delete("workspaceInvite");
    history.replaceState({}, "", url.pathname + url.search + "#workspace");
    activeWorkspaceId = result.workspaceId;
    await loadWorkspaceList();
    await loadWorkspaceMembers();
    status("Invitation acceptée. Vous avez rejoint cet espace.", $("workspace-invite-status"));
  } catch (error) {
    status(error instanceof Error ? error.message : "Impossible d’accepter cette invitation.", $("workspace-invite-status"));
  }
}

const oldDocsTitle = read("docs-title");
const oldDocsBody = read("docs-body");
if (oldDocsTitle) $("workspace-doc-title").value = oldDocsTitle;
if (oldDocsBody) $("workspace-doc-editor").innerHTML = safeHtml(oldDocsBody);
const oldMemoryTitle = read("memoire-title");
const oldMemoryBody = read("memoire-body");
if (oldMemoryTitle) $("workspace-memory-title").value = oldMemoryTitle;
if (oldMemoryBody) $("workspace-memory-editor").innerHTML = safeHtml(oldMemoryBody);
document.querySelectorAll("[data-cell]").forEach((cell) => { cell.value = read("sheet-" + cell.dataset.cell); });


function resetWorkspaceSession() {
  activeWorkspaceId = "";
  activeDocument = null;
  workspaces = [];
  documents = [];
  if (workspacePicker) {
    workspacePicker.replaceChildren(new Option("Connexion requise", ""));
    workspacePicker.value = "";
  }
  if (documentPicker) {
    documentPicker.replaceChildren(new Option("Aucun document", ""));
    documentPicker.value = "";
  }
  populateDocument(null);
  const members = $("workspace-members-list");
  const invitations = $("workspace-invitations-list");
  const comments = $("workspace-comments-list");
  const revisions = $("workspace-revisions-list");
  const revisionsStatus = $("workspace-revisions-status");
  if (members) members.innerHTML = '<p class="workspace-empty">Connectez-vous et sélectionnez un espace.</p>';
  if (invitations) invitations.replaceChildren();
  if (comments) comments.innerHTML = '<p class="workspace-empty">Ouvrez un document enregistré pour afficher les commentaires.</p>';
  if (revisions) revisions.innerHTML = '<p class="workspace-empty">Ouvrez un document enregistré pour consulter son historique.</p>';
  if (revisionsStatus) revisionsStatus.textContent = "Chaque sauvegarde crée une nouvelle version.";
  if ($("workspace-invite-form")) $("workspace-invite-form").hidden = true;
  if ($("workspace-comment-form")) $("workspace-comment-form").hidden = true;
  status("Session fermée. Les espaces partagés ne sont plus affichés.");
}

window.addEventListener("estim:auth-changed", (event) => {
  if (event.detail?.user) {
    const inviteToken = new URLSearchParams(location.search).get("workspaceInvite");
    if (inviteToken) void acceptWorkspaceInviteFromUrl();
    else void loadWorkspaceList();
  } else {
    resetWorkspaceSession();
  }
});

document.querySelectorAll('[data-view="workspace"]').forEach((button) => button.addEventListener("click", () => { void loadWorkspaceList(); }));
if (hasSession()) {
  const inviteToken = new URLSearchParams(location.search).get("workspaceInvite");
  if (inviteToken) void acceptWorkspaceInviteFromUrl();
  else void loadWorkspaceList();
}
window.setInterval(() => {
  if (!hasSession() || !activeWorkspaceId || !activeDocument?.id) return;
  void loadDocumentComments();
  void checkForRemoteDocumentChanges();
}, 6000);
})();