
const views = document.querySelectorAll(".view");
const navButtons = document.querySelectorAll("[data-view]");
const pageTitle = document.getElementById("page-title");
const toast = document.getElementById("toast");

const titles = {
  accueil: "Tableau de bord",
  inscription: "Inscription",
  connexion: "Connexion",
  emploi: "Emploi du temps",
  annonces: "Annonces",
  documents: "Documents",
  profil: "Mon profil",
  resultats: "Résultats", assiduite: "Assiduité", finances: "Finances", cours: "Mes cours", travaux: "Travaux", messages: "Communication", enseignant: "Espace enseignant", administration: "Administration", candidat: "Espace candidat", alumni: "Espace alumni", parametres: "Préférences", workspace: "ESTIM Workspace"
};

let student = null;
window.estimCurrentUser = null;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

function navigate(viewName, options = {}) {
  const target = document.getElementById(viewName);
  if (!target || !titles[viewName]) return;
  if (typeof window.estimCanAccessView === "function" && !window.estimCanAccessView(viewName)) {
    showToast("Ce service est réservé aux comptes autorisés.");
    return;
  }

  const currentView = document.querySelector(".view.active")?.id;
  if (currentView === viewName) return;

  document.querySelectorAll(".view").forEach(view => view.classList.remove("active"));
  target.classList.add("active");
  window.dispatchEvent(new CustomEvent("estim:view-changed", { detail: { view: viewName } }));

  document.querySelectorAll("[data-view].nav-btn").forEach(button => {
    const isCurrent = button.dataset.view === viewName;
    button.classList.toggle("active", isCurrent);
    if (isCurrent) {
      button.setAttribute("aria-current", "page");
    } else {
      button.removeAttribute("aria-current");
    }
  });

  pageTitle.textContent = titles[viewName];
  if (options.updateHistory !== false) {
    window.history.pushState({ view: viewName }, "", "#" + viewName);
  }

  window.scrollTo({
    top: 0,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
  });
}

navButtons.forEach(button => {
  button.addEventListener("click", () => {
    navigate(button.dataset.view);
  });
});
 
// Accès prioritaire aux Paramètres, même si le menu est reconstruit dynamiquement.
document.addEventListener("click", event => {
  const settingsButton = event.target.closest('[data-view="parametres"]');
  if (!settingsButton) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  navigate("parametres");
}, true);

// Navigation robuste vers Cours en ligne, y compris les boutons statiques du menu.
window.navigate = navigate;
document.addEventListener("click", event => {
  const courseButton = event.target.closest('[data-view="cours"]');
  if (courseButton) {
    event.preventDefault();
    navigate("cours");
  }
});

// Le bouton Retour du navigateur ou d'Android retrouve l'écran précédent.
window.addEventListener("popstate", () => {
  const requestedView = window.location.hash.replace("#", "");
  navigate(titles[requestedView] ? requestedView : "accueil", { updateHistory: false });
});

// Ouvrir directement l'écran indiqué dans l'adresse, si celui-ci existe.
const initialView = window.location.hash.replace("#", "");
if (titles[initialView]) {
  navigate(initialView, { updateHistory: false });
} else {
  document.querySelectorAll(".nav-btn").forEach(button => {
    if (button.dataset.view === "accueil") {
      button.setAttribute("aria-current", "page");
    }
  });
}

// Authentification réelle via l'API ESTIM CONNECT.
const API_BASE_URL = (document.querySelector('meta[name="estim-api-base-url"]')?.content || "").trim().replace(/\/$/, "");
const SESSION_KEY = "estim_connect_session_token";

function getSessionToken() {
  try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
}
function setSessionToken(token) {
  try { if (token) sessionStorage.setItem(SESSION_KEY, token); else sessionStorage.removeItem(SESSION_KEY); }
  catch { showToast("Le stockage sécurisé de session est indisponible dans ce navigateur."); }
}
window.estimApiRequest = null;
async function apiRequest(path, options = {}) {
  if (!API_BASE_URL) throw new Error("Le serveur ESTIM CONNECT n'est pas encore configuré. L'accès sera activé après le déploiement de l'API.");
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");
  if (options.body) headers.set("Content-Type", "application/json");
  const token = getSessionToken();
  if (token) headers.set("Authorization", "Bearer " + token);
  let response;
  try {
    response = await fetch(API_BASE_URL + path, { ...options, headers });
  } catch {
    throw new Error("Impossible de joindre le serveur. Vérifiez votre connexion ou réessayez plus tard.");
  }
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((payload.message || payload.error || "Une erreur est survenue pendant la requête.") + " (HTTP " + response.status + ").");
  return payload;
}
window.estimApiRequest = apiRequest;

function applyAuthenticatedUser(user) {
  window.estimCurrentUser = user;
  window.dispatchEvent(new CustomEvent("estim:auth-changed", { detail: { user } }));
  student = {
    nom: user.lastName || "",
    prenom: user.firstName || "",
    email: user.email || "",
    matricule: user.studentNumber || "Non renseigné",
    filiere: user.programme || "Non renseignée",
    niveau: user.studyLevel || "Non renseigné",
    role: user.role || "STUDENT"
  };
  updateProfile();
  const state = document.getElementById("profile-session-state");
  if (state) state.textContent = "Session sécurisée active";
}

document.getElementById("register-form")?.addEventListener("submit", function(event) {
  event.preventDefault();
  showToast("L'inscription en ligne n'est pas encore activée. Aucun faux compte n'a été créé.");
});

document.getElementById("login-form")?.addEventListener("submit", async function(event) {
  event.preventDefault();
  const form = this;
  const submitButton = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const identifier = String(data.get("email") || "").trim();
  const password = String(data.get("password") || "");
  if (!identifier || !password) {
    showToast("Saisissez votre adresse e-mail ou votre matricule et votre mot de passe.");
    return;
  }
  if (submitButton) { submitButton.disabled = true; submitButton.textContent = "Connexion…"; }
  try {
    const result = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password })
    });
    if (!result?.token || !result?.user) throw new Error("Réponse de connexion invalide.");
    setSessionToken(result.token);
    applyAuthenticatedUser(result.user);
    form.reset();
    showToast("Connexion réussie.");
    navigate("accueil");
  } catch (error) {
    showToast(error instanceof Error ? error.message : "Connexion impossible.");
  } finally {
    if (submitButton) { submitButton.disabled = false; submitButton.textContent = "Accéder à mon espace"; }
  }
});

async function restoreAuthenticatedSession() {
  if (!getSessionToken()) return;
  try {
    const result = await apiRequest("/api/auth/me");
    if (!result?.user) throw new Error("Session invalide.");
    applyAuthenticatedUser(result.user);
  } catch {
    setSessionToken(null);
  }
}
void restoreAuthenticatedSession();

// Actualiser les informations du profil
function updateProfile() {
  if (!student) return;

  document.getElementById("profile-name").textContent =
    student.prenom + " " + student.nom;

  document.getElementById("profile-email").textContent =
    student.email;

  document.getElementById("profile-filiere").textContent =
    student.filiere;

  document.getElementById("profile-niveau").textContent =
    student.niveau;

  document.getElementById("profile-matricule").textContent =
    student.matricule;

  const initial = (student.prenom || student.nom || "É").trim().charAt(0).toLocaleUpperCase("fr");
  document.getElementById("profile-avatar").textContent = initial;
  const profileMini = document.getElementById("profile-mini");
  if (profileMini) profileMini.textContent = initial;

  const sessionState = document.getElementById("profile-session-state");
  if (sessionState) {
    sessionState.textContent = "Session sécurisée active";
    sessionState.classList.add("is-active");
  }
}

// Fermer la session authentifiée.
document.getElementById("logout-btn")?.addEventListener("click", async () => {
  try { if (getSessionToken()) await apiRequest("/api/auth/logout", { method: "POST" }); }
  catch { /* La session locale est supprimée même si le serveur est momentanément inaccessible. */ }
  setSessionToken(null);
  student = null;
  window.estimCurrentUser = null;
  window.dispatchEvent(new CustomEvent("estim:auth-changed", { detail: { user: null } }));
  document.getElementById("profile-name").textContent = "Étudiant ESTIM";
  document.getElementById("profile-email").textContent = "Aucune session ouverte";
  document.getElementById("profile-filiere").textContent = "Non renseignée";
  document.getElementById("profile-niveau").textContent = "Non renseigné";
  document.getElementById("profile-matricule").textContent = "Non renseigné";
  document.getElementById("profile-avatar").textContent = "É";
  const profileMini = document.getElementById("profile-mini");
  if (profileMini) profileMini.textContent = "É";
  const sessionState = document.getElementById("profile-session-state");
  if (sessionState) {
    sessionState.textContent = "Aucune session active";
    sessionState.classList.remove("is-active");
  }
  showToast("Session fermée.");
  navigate("connexion");
});

// Navigation de l'emploi du temps par jour
(() => {
  const dayNames = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const tabs = Array.from(document.querySelectorAll(".day-tab"));
  const cards = Array.from(document.querySelectorAll(".course-card"));
  const label = document.getElementById("selected-day-label");
  const list = document.getElementById("timetable-list");
  const previous = document.getElementById("previous-day");
  const next = document.getElementById("next-day");
  if (!tabs.length || !label || !list || !previous || !next) return;

  let selectedDay = 0;
  const emptyMessage = document.createElement("p");
  emptyMessage.className = "timetable-empty";
  emptyMessage.textContent = "Aucun cours d’exemple n’est renseigné pour cette journée.";

  function selectDay(day) {
    selectedDay = (day + dayNames.length) % dayNames.length;
    label.textContent = dayNames[selectedDay];
    tabs.forEach((tab, index) => {
      const active = index === selectedDay;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-pressed", String(active));
    });
    let visibleCount = 0;
    cards.forEach(card => {
      const visible = Number(card.dataset.day) === selectedDay;
      card.hidden = !visible;
      if (visible) visibleCount++;
    });
    if (!visibleCount && !emptyMessage.isConnected) list.appendChild(emptyMessage);
    if (visibleCount && emptyMessage.isConnected) emptyMessage.remove();
  }

  tabs.forEach((tab, index) => tab.addEventListener("click", () => selectDay(index)));
  previous.addEventListener("click", () => selectDay(selectedDay - 1));
  next.addEventListener("click", () => selectDay(selectedDay + 1));
  selectDay(0);
})();


// Recherche et filtres des annonces
(() => {
  const list = document.getElementById("announcement-list");
  const search = document.getElementById("announcement-search");
  const count = document.getElementById("announcement-count");
  const empty = document.getElementById("announcement-empty");
  const filters = Array.from(document.querySelectorAll(".announcement-filter"));
  if (!list || !search || !count || !empty || !filters.length) return;

  const cards = Array.from(list.querySelectorAll(".announcement"));
  let activeFilter = "all";

  function updateAnnouncements() {
    const query = search.value.trim().toLocaleLowerCase("fr");
    let visible = 0;
    cards.forEach(card => {
      const matchesCategory = activeFilter === "all" || card.dataset.category === activeFilter;
      const matchesText = card.textContent.toLocaleLowerCase("fr").includes(query);
      const show = matchesCategory && matchesText;
      card.hidden = !show;
      if (show) visible++;
    });
    count.textContent = visible + (visible > 1 ? " annonces affichées" : " annonce affichée");
    empty.hidden = visible !== 0;
  }

  filters.forEach(button => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    filters.forEach(item => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    updateAnnouncements();
  }));
  search.addEventListener("input", updateAnnouncements);
  updateAnnouncements();
})();


// Recherche et filtres de la bibliothèque documentaire
(() => {
  const library = document.getElementById("document-library");
  const search = document.getElementById("document-search");
  const count = document.getElementById("document-count");
  const empty = document.getElementById("document-empty");
  const filters = Array.from(document.querySelectorAll(".document-filter"));
  if (!library || !search || !count || !empty || !filters.length) return;

  const resources = Array.from(library.querySelectorAll(".document-resource"));
  let activeCategory = "all";

  function updateDocuments() {
    const query = search.value.trim().toLocaleLowerCase("fr");
    let visible = 0;
    resources.forEach(resource => {
      const categoryMatches = activeCategory === "all" || resource.dataset.documentCategory === activeCategory;
      const textMatches = resource.textContent.toLocaleLowerCase("fr").includes(query);
      const show = categoryMatches && textMatches;
      resource.hidden = !show;
      if (show) visible++;
    });
    count.textContent = visible + (visible > 1 ? " ressources" : " ressource");
    empty.hidden = visible !== 0;
  }

  filters.forEach(button => button.addEventListener("click", () => {
    activeCategory = button.dataset.documentFilter;
    filters.forEach(item => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    updateDocuments();
  }));
  search.addEventListener("input", updateDocuments);
  updateDocuments();
})();
