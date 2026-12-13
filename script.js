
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
  resultats: "Résultats", assiduite: "Assiduité", finances: "Finances", cours: "Mes cours", travaux: "Travaux", messages: "Communication", enseignant: "Espace enseignant", administration: "Administration", candidat: "Espace candidat", alumni: "Espace alumni", parametres: "Préférences"
};

let student = null;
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

  const currentView = document.querySelector(".view.active")?.id;
  if (currentView === viewName) return;

  document.querySelectorAll(".view").forEach(view => view.classList.remove("active"));
  target.classList.add("active");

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

// Inscription de démonstration
document.getElementById("register-form").addEventListener("submit", function(event) {
  event.preventDefault();

  const data = new FormData(this);
  const password = data.get("password");
  const confirm = data.get("confirm");

  if (password !== confirm) {
    showToast("Les deux mots de passe ne correspondent pas.");
    return;
  }

  student = {
    nom: data.get("nom"),
    prenom: data.get("prenom"),
    email: data.get("email"),
    matricule: data.get("matricule") || "Non renseigné",
    filiere: data.get("filiere"),
    niveau: data.get("niveau"),
    role: data.get("role") || "etudiant"
  };

  // Aucun mot de passe n'est enregistré.
  updateProfile();
  this.reset();

  showToast("Inscription de démonstration réussie !");
  navigate("profil");
});

// Connexion de démonstration
document.getElementById("login-form").addEventListener("submit", function(event) {
  event.preventDefault();

  const data = new FormData(this);
  const email = data.get("email");

  if (student && (student.email === email || student.matricule === email)) {
    updateProfile();
    showToast("Profil de démonstration retrouvé. Connexion non sécurisée.");
    navigate("accueil");
  } else {
    showToast("Aucun profil temporaire trouvé. Créez d'abord un profil de démonstration.");
  }

  this.reset();
});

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

  const initial = student.prenom.trim().charAt(0).toLocaleUpperCase("fr");
  document.getElementById("profile-avatar").textContent = initial;
  const profileMini = document.getElementById("profile-mini");
  if (profileMini) profileMini.textContent = initial;

  const sessionState = document.getElementById("profile-session-state");
  if (sessionState) {
    sessionState.textContent = "Session de démonstration active";
    sessionState.classList.add("is-active");
  }
}

// Fermer la session de démonstration
document.getElementById("logout-btn").addEventListener("click", () => {
  student = null;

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

  showToast("Session de démonstration fermée.");
  navigate("accueil");
});

// Bouton de notifications
document.getElementById("notification-btn").addEventListener("click", () => {
  showToast("Vous n'avez aucune nouvelle notification.");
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
