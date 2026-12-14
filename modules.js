
(() => {
"use strict";
const content=document.querySelector(".content"), side=document.querySelector(".side-nav"), mobile=document.querySelector(".mobile-nav");
if(!content||!side||!mobile)return;
const ico={grades:"<path d='M4 19V5m0 14h16M8 15l3-4 3 2 5-7'/>",attendance:"<rect x='3' y='4' width='18' height='17' rx='2'/><path d='M8 2v4m8-4v4M3 9h18'/>",wallet:"<rect x='3' y='5' width='18' height='15' rx='2'/><path d='M3 8h18m-5 5h2'/>",book:"<path d='M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 1 4 17.5z'/><path d='M4 16a2.5 2.5 0 0 1 2.5-2.5H20'/>",task:"<path d='M9 5h11M9 12h11M9 19h11'/><path d='m3 5 1 1 2-2m-3 8 1 1 2-2m-3 8 1 1 2-2'/>",chat:"<path d='M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8z'/>",users:"<path d='M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2'/><circle cx='10' cy='7' r='4'/><path d='M20 21v-2a4 4 0 0 0-3-3.87'/>",settings:"<circle cx='12' cy='12' r='3'/><path d='M19 13a7 7 0 0 0 0-2l2-1-2-4-2 1a7 7 0 0 0-2-1l-.3-2h-4L10 6a7 7 0 0 0-2 1L6 6 4 10l2 1a7 7 0 0 0 0 2l-2 1 2 4 2-1a7 7 0 0 0 2 1l.7 2h4l.3-2a7 7 0 0 0 2-1l2 1 2-4z'/>"};
const icon=(k)=>'<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ico[k]+'</svg>';
const defs=[
["resultats","Résultats","Notes et résultats","grades",["etudiant"]],
["assiduite","Assiduité","Présences et absences","attendance",["etudiant","enseignant","administration"]],
["finances","Finances","Frais et situation financière","wallet",["etudiant","administration"]],
["cours","Mes cours","Cours en ligne et classes virtuelles","book",["etudiant","enseignant","administration"]],
["travaux","Travaux","Devoirs et projets","task",["etudiant","enseignant"]],
["messages","Communication","Messages académiques","chat",["etudiant","enseignant","administration"]],
["enseignant","Espace enseignant","Outils pédagogiques","book",["enseignant"]],
["administration","Administration","Gestion de l'établissement","users",["administration"]],
["candidat","Espace candidat","Admission et candidature","users",["candidat"]],
["alumni","Espace alumni","Anciens étudiants","users",["alumni"]],
["parametres","Préférences","Paramètres du compte","settings",["etudiant","enseignant","administration","candidat","alumni"]]
];
const titles={accueil:"Tableau de bord",emploi:"Emploi du temps",annonces:"Annonces",documents:"Documents",profil:"Mon profil",parametres:"Paramètres",inscription:"Inscription",connexion:"Connexion"};
defs.forEach(d=>titles[d[0]]=d[1]);
const roles={etudiant:"Étudiant",enseignant:"Enseignant",administration:"Administration",candidat:"Candidat",alumni:"Ancien étudiant"};
defs.forEach(d=>{if(d[0]==="cours"||side.querySelector('[data-view="'+d[0]+'"]'))return;const b=document.createElement("button");b.className="nav-btn module-nav-btn";b.dataset.view=d[0];b.innerHTML=icon(d[3])+" <span>"+d[1]+"</span>";side.appendChild(b);});
const mobileBtn=mobile.querySelector('[data-view="cours"]');
const cards=defs.map(d=>'<button class="module-tile" data-view="'+d[0]+'"><span class="module-tile-icon">'+icon(d[3])+'</span><strong>'+d[1]+'</strong><small>'+d[2]+'</small><span class="module-arrow">→</span></button>').join("");
const quick=document.createElement("section");quick.className="module-quick-access";quick.innerHTML='<div class="section-heading"><div><h2>Services académiques</h2><p>Accédez aux autres rubriques de votre espace.</p></div></div><div class="module-card-grid">'+cards+'</div>';
const dashboard=document.getElementById("accueil"), stats=dashboard&&dashboard.querySelector(".stats-grid");if(stats)stats.insertAdjacentElement("afterend",quick);
const table=(headers,rows)=>'<div class="module-table-wrap"><table class="module-table"><thead><tr>'+headers.map(h=>"<th>"+h+"</th>").join("")+'</tr></thead><tbody>'+rows.map(r=>"<tr>"+r.map(c=>"<td>"+c+"</td>").join("")+"</tr>").join("")+"</tbody></table></div>";
const panel=(title,body,note)=>'<div class="module-panel"><h3>'+title+'</h3>'+body+(note?'<p class="module-note">'+note+'</p>':"")+'</div>';
const empty='<div class="module-empty">Aucune donnée officielle n’est encore disponible.</div>';
const stat=(a,b,c)=>'<div class="module-stat-row"><article><small>'+a+'</small><strong>'+b+'</strong></article><article><small>'+c+'</small><strong>À renseigner</strong></article><article><small>État</small><strong>Non connecté</strong></article></div>';
const pages={
resultats:'<div class="module-heading"><span class="eyebrow">DOSSIER ACADÉMIQUE</span><h2>Notes et résultats</h2><p>Suivez vos évaluations et votre progression.</p></div>'+stat("Année académique","2026–2027","Moyenne générale") +panel("Relevé des évaluations",table(["Matière","Évaluation","Note","Session","Statut"],[["Management","Contrôle continu","—","À venir","Non publié"],["Comptabilité","Examen","—","À venir","Non publié"],["Informatique","Projet","—","À venir","Non publié"]]),"Les notes officielles ne sont pas connectées à une base de données."),
assiduite:'<div class="module-heading"><span class="eyebrow">SUIVI PÉDAGOGIQUE</span><h2>Présences et assiduité</h2><p>Consultez le suivi des cours et des justificatifs.</p></div>'+stat("Présences","—","Absences")+panel("Historique des séances",empty,"Le pointage et la validation des justificatifs nécessitent un accès enseignant ou administratif sécurisé."),
finances:'<div class="module-heading"><span class="eyebrow">DOSSIER ADMINISTRATIF</span><h2>Situation financière</h2><p>Retrouvez les informations relatives à vos frais de scolarité.</p></div>'+stat("Frais prévus","Non renseignés","Montant réglé")+panel("Historique des opérations",empty,"Aucun paiement n’est effectué dans cette démonstration. Les données financières devront être validées par l’administration."),
cours:'<div class="module-heading"><span class="eyebrow">ESTIM LEARNING</span><h2>Mes cours en ligne</h2><p>Retrouvez vos cours attribués, les séances à venir et les accès aux classes virtuelles.</p></div><div class="learning-toolbar"><input class="module-search" id="course-filter" type="search" placeholder="Rechercher un cours…"><button type="button" class="workspace-action" id="learning-refresh">Actualiser</button></div><p id="learning-status" class="module-note" role="status" aria-live="polite">Chargement des cours depuis le serveur…</p><div id="course-list" class="module-list"><div class="module-empty">Chargement…</div></div><section id="learning-course-detail" class="module-panel" hidden></section><section id="learning-teacher-tools" class="module-panel" hidden><h3>Créer un cours</h3><p>Publiez une matière dans votre espace pédagogique.</p><form id="learning-course-form" class="learning-form"><label>Titre du cours<input name="title" required minlength="3" maxlength="160" placeholder="Ex. Gestion des ressources humaines"></label><label>Code du cours<input name="code" maxlength="32" placeholder="Ex. GRH-L3-01"></label><label>Filière<input name="programme" maxlength="120" placeholder="Ex. GRH"></label><label>Niveau<input name="studyLevel" maxlength="80" placeholder="Ex. Licence 3"></label><label>Description<textarea name="description" maxlength="4000" rows="3" placeholder="Objectifs et contenu du cours"></textarea></label><button class="workspace-action" type="submit">Créer le cours</button></form></section>',
travaux:'<div class="module-heading"><span class="eyebrow">ÉVALUATIONS ET PROJETS</span><h2>Devoirs et travaux</h2><p>Suivez les consignes, échéances et remises de vos travaux.</p></div>'+panel("Travaux à effectuer",empty,"La remise de fichiers, les délais et les corrections nécessitent un stockage sécurisé."),
messages:'<div class="module-heading"><span class="eyebrow">ÉCHANGES ACADÉMIQUES</span><h2>Communication</h2><p>Un espace prévu pour les échanges entre étudiants, enseignants et administration.</p></div>'+panel("Boîte de réception",empty,"La messagerie sera activée avec une authentification et des règles de confidentialité côté serveur."),
enseignant:'<div class="module-heading"><span class="eyebrow">ESPACE PROFESSIONNEL</span><h2>Espace enseignant</h2><p>Outils de suivi pédagogique et de gestion des cours.</p></div><div class="module-card-grid"><button class="module-tile" data-view="cours"><strong>Mes cours</strong><small>Supports et matières</small></button><button class="module-tile" data-view="assiduite"><strong>Présences</strong><small>Suivi des séances</small></button><button class="module-tile" data-view="travaux"><strong>Évaluations</strong><small>Devoirs et corrections</small></button></div>'+panel("Outils enseignants","<p>Publication de cours, saisie des notes, suivi des présences et accompagnement des étudiants.</p>","Aucune note ni présence ne peut être modifiée dans cette démonstration."),
administration:'<div class="module-heading"><span class="eyebrow">GESTION DE L’ÉTABLISSEMENT</span><h2>Administration</h2><p>Vue d’ensemble des outils de gestion institutionnelle.</p></div><div class="module-card-grid"><button class="module-tile" data-view="assiduite"><strong>Assiduité</strong><small>Présences</small></button><button class="module-tile" data-view="finances"><strong>Finances</strong><small>Dossiers financiers</small></button><button class="module-tile" data-view="messages"><strong>Communication</strong><small>Annonces et échanges</small></button></div>'+panel("Gestion administrative",'<ul class="module-check-list"><li>Comptes étudiants et enseignants</li><li>Filières, niveaux et années académiques</li><li>Emplois du temps et calendrier</li><li>Résultats, annonces et documents</li><li>Rôles et autorisations</li></ul>',"Les opérations d’administration exigent des permissions vérifiées côté serveur. Aucun accès administratif réel n’est accordé par cette interface."),
candidat:'<div class="module-heading"><span class="eyebrow">ADMISSIONS · ESTIM</span><h2>Préparer ma candidature</h2><p>Retrouvez les conditions d’accès, les pièces à préparer et les grandes étapes de l’admission.</p></div><div class="admission-callout"><div><strong>Admissions 2026–2027</strong><p>Les informations détaillées ci-dessous sont un guide de préparation. Confirmez les dates, modalités et frais directement auprès du secrétariat.</p></div><a href="https://estim-ecole.com/admissions#procedure" target="_blank" rel="noopener noreferrer">Consulter la page officielle ↗</a></div><div class="admission-stat-grid"><article><small>Mon dossier</small><strong>À préparer</strong></article><article><small>Pièces cochées</small><strong id="admission-doc-count">0 / 7</strong></article><article><small>Statut</small><strong>Non soumis</strong></article></div><section class="admission-section"><div class="admission-section-heading"><span class="eyebrow">PARCOURS D’ADMISSION</span><h3>Les 4 étapes à connaître</h3></div><ol class="admission-timeline"><li><span>01</span><div><strong>Constituer le dossier</strong><p>Remplir le formulaire de candidature et rassembler les pièces demandées.</p></div></li><li><span>02</span><div><strong>Déposer la candidature</strong><p>Transmettre le dossier au secrétariat, selon les modalités communiquées par l’établissement.</p></div></li><li><span>03</span><div><strong>Passer l’entretien</strong><p>Participer à l’entretien ou à l’échange de sélection si celui-ci est requis.</p></div></li><li><span>04</span><div><strong>Recevoir la décision et finaliser l’inscription</strong><p>Suivre la réponse de l’établissement et effectuer les formalités indiquées en cas d’admission.</p></div></li></ol></section><section class="admission-section"><div class="admission-section-heading"><span class="eyebrow">PRÉPARATION DU DOSSIER</span><h3>Liste des pièces à prévoir</h3><p>Cochez les éléments déjà réunis sur cet appareil. Cette liste reste indicative et ne transmet aucun document.</p></div><div class="admission-checklist"><label><input type="checkbox" class="admission-doc-check"> Formulaire de candidature rempli et signé</label><label><input type="checkbox" class="admission-doc-check"> Copie certifiée du baccalauréat ou diplôme équivalent</label><label><input type="checkbox" class="admission-doc-check"> Relevés de notes des deux dernières années</label><label><input type="checkbox" class="admission-doc-check"> Acte de naissance</label><label><input type="checkbox" class="admission-doc-check"> Quatre photos d’identité récentes</label><label><input type="checkbox" class="admission-doc-check"> Pièce d’identité ou passeport</label><label><input type="checkbox" class="admission-doc-check"> Certificat médical récent, si demandé</label></div><div class="admission-progress"><div><span id="admission-progress-label">0 pièce sur 7 préparée</span><strong id="admission-progress-value">0 %</strong></div><div class="admission-progress-track"><span id="admission-progress-bar"></span></div></div></section><section class="admission-section"><div class="admission-section-heading"><span class="eyebrow">CONDITIONS D’ACCÈS</span><h3>Quel parcours correspond à ma situation ?</h3></div><div class="admission-conditions-grid"><article><strong>Entrée en Licence 1</strong><p>Baccalauréat ou diplôme équivalent. Le dossier et un entretien peuvent être demandés. Les choix de filière sont à confirmer auprès de l’école.</p></article><article><strong>Admission en Licence 2 ou 3</strong><p>Validation du niveau précédent. En cas de transfert, prévoir les relevés de notes et une attestation de l’établissement d’origine.</p></article><article><strong>Formation continue / admission parallèle</strong><p>Le niveau d’études et l’expérience peuvent être examinés au cas par cas par l’établissement.</p></article></div></section><section class="admission-section admission-status-section"><div class="admission-section-heading"><span class="eyebrow">SUIVI DE CANDIDATURE</span><h3>Où en est mon dossier ?</h3></div><div class="admission-status-steps"><span class="current">Préparation</span><span>Dépôt</span><span>Étude / entretien</span><span>Décision</span><span>Inscription</span></div><p class="module-note">Le suivi affiché ici est un repère de démonstration. Aucun dossier n’est envoyé ni consulté par l’administration depuis cette version.</p></section><div class="admission-footer-link"><span>Une question sur les admissions ?</span><a href="https://estim-ecole.com/admissions#procedure" target="_blank" rel="noopener noreferrer">Vérifier les informations auprès de l’ESTIM ↗</a></div>',
alumni:'<div class="module-heading"><span class="eyebrow">COMMUNAUTÉ ESTIM</span><h2>Espace anciens étudiants</h2><p>Gardez le lien avec votre établissement et votre réseau.</p></div><div class="module-card-grid"><article class="module-tile static-tile"><strong>Réseau alumni</strong><small>Retrouver la communauté</small></article><article class="module-tile static-tile"><strong>Actualités</strong><small>Suivre l’établissement</small></article><article class="module-tile static-tile"><strong>Opportunités</strong><small>Stages et événements</small></article></div>'+panel("Profil ancien étudiant","<p>Les informations de promotion, de diplôme et de parcours professionnel pourront être renseignées dans un profil alumni.</p>"),
parametres:'<div class="module-heading"><span class="eyebrow">COMPTE ET PRÉFÉRENCES</span><h2>Paramètres</h2><p>Configurez votre espace ESTIM CONNECT. Vos préférences sont enregistrées sur votre compte.</p></div><div class="module-card-grid settings-options"><button type="button" class="module-tile" data-view="profil"><span class="module-tile-icon">'+icon("users")+'</span><strong>Mon profil</strong><small>Consulter les informations de mon compte</small><span class="module-arrow">Ouvrir →</span></button><button type="button" class="module-tile" data-settings-scroll="settings-favorites-panel"><span class="module-tile-icon">'+icon("star")+'</span><strong>Mes favoris</strong><small>Retrouver mes annonces et documents enregistrés</small><span class="module-arrow">Consulter →</span></button><article class="module-tile"><span class="module-tile-icon">'+icon("chat")+'</span><strong>Notifications</strong><small>Messages et informations de l’établissement</small><span class="module-status" id="notification-unread-count">Chargement…</span></article></div><section class="module-panel settings-panel"><div class="settings-section-head"><div><h3>Apparence</h3><p>Choisissez le thème et la densité d’affichage.</p></div></div><div class="settings-fields"><label>Thème<select id="settings-theme"><option value="system">Selon l’appareil</option><option value="light">Clair</option><option value="dark">Sombre</option></select></label><label>Disposition<select id="settings-layout"><option value="comfortable">Confortable</option><option value="compact">Compacte</option></select></label></div></section><section class="module-panel settings-panel"><h3>Préférences de notifications</h3><p>Choisissez les catégories que vous souhaitez recevoir dans l’application.</p><div class="settings-checks"><label><input type="checkbox" data-notification-category="academic" checked> Académiques — cours, examens et résultats</label><label><input type="checkbox" data-notification-category="administrative" checked> Administratives — annonces et démarches</label><label><input type="checkbox" data-notification-category="personal" checked> Personnelles — informations liées à mon compte</label><label><input type="checkbox" data-notification-category="urgent" checked> Urgentes — alertes institutionnelles importantes</label></div><div class="settings-channel-list"><div><strong>Application</strong><span class="module-status">Disponible</span></div><div><strong>E-mail</strong><span class="module-status">Canal non connecté</span></div><div><strong>Notifications push</strong><span class="module-status">Canal non connecté</span></div></div><p class="module-note">Les catégories contrôlent l’affichage dans le centre. Les e-mails et notifications push ne sont pas activés tant que leurs services ne sont pas raccordés.</p></section><section class="module-panel settings-panel"><h3>Personnalisation de l’espace</h3><p>Choisissez les raccourcis affichés dans vos préférences. Les droits d’accès habituels restent appliqués.</p><div class="settings-checks" id="settings-shortcuts"><label><input type="checkbox" value="emploi" checked> Emploi du temps</label><label><input type="checkbox" value="annonces" checked> Annonces</label><label><input type="checkbox" value="documents" checked> Documents</label><label><input type="checkbox" value="cours" checked> Cours en ligne</label><label><input type="checkbox" value="resultats"> Résultats</label><label><input type="checkbox" value="assiduite"> Assiduité</label><label><input type="checkbox" value="workspace"> ESTIM Workspace</label></div><div id="settings-shortcut-links" class="settings-shortcut-links" aria-label="Mes raccourcis"></div></section><section class="module-panel settings-panel" id="settings-favorites-panel"><div class="settings-section-head"><div><h3>Mes favoris</h3><p>Retrouvez les annonces et documents que vous avez enregistrés.</p></div><button type="button" class="workspace-action" id="favorites-refresh">Actualiser</button></div><p id="favorites-status" class="module-note" role="status" aria-live="polite">Chargement des favoris…</p><div id="favorites-list" class="module-list"></div></section><section class="module-panel settings-panel"><h3>Recherche, favoris et ressources</h3><div class="settings-info-grid"><article><strong>Recherche</strong><p>La recherche des annonces et des documents est disponible dans leurs rubriques respectives.</p></article><article><strong>Favoris</strong><p>Les annonces et documents peuvent être enregistrés dans vos favoris personnels.</p></article><article><strong>Aide</strong><p>Les rubriques accessibles dépendent de votre rôle. Les canaux d’assistance externes ne sont pas encore connectés.</p></article></div></section><section class="module-panel settings-panel"><div class="settings-section-head"><div><h3>Centre de notifications</h3><p>Historique des messages enregistrés sur le serveur.</p></div><button type="button" class="workspace-action" id="notifications-refresh">Actualiser</button></div><label class="settings-filter-label">Filtrer les notifications<select id="notifications-filter"><option value="all">Toutes les catégories</option><option value="academic">Académiques</option><option value="administrative">Administratives</option><option value="personal">Personnelles</option><option value="urgent">Urgentes</option><option value="unread">Non lues</option></select></label><p class="module-note" id="notifications-status" role="status" aria-live="polite">Chargement des notifications…</p><div id="notifications-list" class="module-list" aria-live="polite"></div><button type="button" class="workspace-action" id="notifications-read-all" hidden>Tout marquer comme lu</button></section><section class="module-panel" id="notification-admin-panel" hidden><h3>Publier une notification officielle</h3><p>Réservé aux comptes administrateurs autorisés.</p><form id="notification-create-form" class="learning-form"><label>Titre<input name="title" required minlength="3" maxlength="160"></label><label>Message<textarea name="body" required maxlength="4000" rows="3"></textarea></label><label>Type<select name="type"><option value="INFO">Information</option><option value="SUCCESS">Information positive</option><option value="WARNING">Avertissement</option><option value="URGENT">Urgent</option></select></label><label>Catégorie<select name="category"><option value="academic">Académique</option><option value="administrative" selected>Administrative</option><option value="personal">Personnelle</option><option value="urgent">Urgente</option></select></label><label>Destinataires<select name="targetRole"><option value="">Tous les comptes actifs</option><option value="STUDENT">Étudiants</option><option value="TEACHER">Enseignants</option><option value="ADMIN">Administrateurs</option><option value="SUPER_ADMIN">Super administrateurs</option></select></label><button class="workspace-action" type="submit">Publier la notification</button></form><p class="module-note" id="notification-admin-status" role="status"></p></section><div class="settings-actions"><button type="button" class="workspace-action" id="settings-save">Enregistrer mes préférences</button><button type="button" class="workspace-action secondary" id="settings-reset">Restaurer les réglages par défaut</button><p id="settings-status" class="module-note" role="status" aria-live="polite">Chargement des préférences…</p></div>
};
defs.forEach(d=>{const sec=document.getElementById(d[0])||document.createElement("section");sec.className="view module-view";sec.id=d[0];sec.setAttribute("aria-label",d[1]);sec.innerHTML=pages[d[0]];if(!sec.isConnected)content.appendChild(sec);});
// Afficher immédiatement les commandes de favoris sur les annonces et documents déjà présents.
installFavoriteControls();
document.addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(b&&titles[b.dataset.view]&&(b.classList.contains("module-nav-btn")||b.classList.contains("module-tile")||b===mobileBtn||b.dataset.view==="profil"||b.dataset.view==="parametres"||Boolean(b.closest("#settings-shortcut-links")))){e.preventDefault();window.navigate(b.dataset.view);}});


const defaultEstimPreferences={theme:"system",layout:"comfortable",notificationCategories:{academic:true,administrative:true,personal:true,urgent:true},shortcuts:["emploi","annonces","documents","cours"]};
let estimPreferences={...defaultEstimPreferences};
function applyEstimPreferences(p){
 estimPreferences={...defaultEstimPreferences,...p,notificationCategories:{...defaultEstimPreferences.notificationCategories,...(p.notificationCategories||{})},shortcuts:Array.isArray(p.shortcuts)?p.shortcuts:defaultEstimPreferences.shortcuts};
 const root=document.documentElement;const appliedTheme=estimPreferences.theme==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):estimPreferences.theme;root.dataset.theme=appliedTheme;root.dataset.themePreference=estimPreferences.theme;root.dataset.layout=estimPreferences.layout;
 const shortcutLabels={emploi:"Emploi du temps",annonces:"Annonces",documents:"Documents",cours:"Cours en ligne",resultats:"Résultats",assiduite:"Assiduité",workspace:"ESTIM Workspace"};const shortcutBox=document.getElementById("settings-shortcut-links");if(shortcutBox)shortcutBox.innerHTML=estimPreferences.shortcuts.filter(key=>shortcutLabels[key]&&(!window.estimCanAccessView||window.estimCanAccessView(key))).map(key=>'<button type="button" class="workspace-action" data-view="'+key+'">'+shortcutLabels[key]+'</button>').join("");
 const theme=document.getElementById("settings-theme"),layout=document.getElementById("settings-layout");
 if(theme)theme.value=estimPreferences.theme;if(layout)layout.value=estimPreferences.layout;
 document.querySelectorAll("[data-notification-category]").forEach(input=>input.checked=estimPreferences.notificationCategories[input.dataset.notificationCategory]!==false);
 filterNotificationItems();
 document.querySelectorAll("#settings-shortcuts input").forEach(input=>input.checked=estimPreferences.shortcuts.includes(input.value));
}
async function loadEstimPreferences(){
 const status=document.getElementById("settings-status");if(!status)return;
 if(!window.estimCurrentUser||!window.estimApiRequest){status.textContent="Connectez-vous pour charger et enregistrer vos préférences.";return;}
 status.textContent="Chargement de vos préférences…";
 try{const p=await window.estimApiRequest("/api/preferences");applyEstimPreferences(p);status.textContent="Préférences chargées depuis votre compte.";}
 catch(error){status.textContent="Impossible de charger les préférences : "+error.message;}
}
async function saveEstimPreferences(){
 const status=document.getElementById("settings-status"),button=document.getElementById("settings-save");if(!status)return;
 if(!window.estimCurrentUser||!window.estimApiRequest){status.textContent="Connectez-vous pour enregistrer vos préférences.";return;}
 const theme=document.getElementById("settings-theme")?.value||"system",layout=document.getElementById("settings-layout")?.value||"comfortable";
 const notificationCategories={};document.querySelectorAll("[data-notification-category]").forEach(input=>notificationCategories[input.dataset.notificationCategory]=input.checked);
 const shortcuts=[...document.querySelectorAll("#settings-shortcuts input:checked")].map(input=>input.value);
 if(button){button.disabled=true;button.textContent="Enregistrement…";}
 try{const p=await window.estimApiRequest("/api/preferences",{method:"PATCH",body:JSON.stringify({theme,layout,notificationCategories,shortcuts})});applyEstimPreferences(p);status.textContent="Préférences enregistrées sur votre compte.";}
 catch(error){status.textContent="Enregistrement impossible : "+error.message;}
 finally{if(button){button.disabled=false;button.textContent="Enregistrer mes préférences";}}
}
function filterNotificationItems(){
 const filter=document.getElementById("notifications-filter")?.value||"all";
 document.querySelectorAll("#notifications-list [data-category]").forEach(item=>{const categoryAllowed=estimPreferences.notificationCategories[item.dataset.category]!==false;const filterAllowed=filter==="all"||(filter==="unread"&&item.dataset.unread==="true")||item.dataset.category===filter;item.hidden=!(categoryAllowed&&filterAllowed);});
}

const notificationEscape=(value)=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));

let estimFavorites=[];
function installFavoriteControls(){
 const targets=[...document.querySelectorAll("#announcement-list .announcement"),...document.querySelectorAll("#document-library .document-resource")];
 targets.forEach((item,index)=>{
  if(item.querySelector(".favorite-toggle"))return;
  const isAnnouncement=item.classList.contains("announcement");
  const type=isAnnouncement?"ANNOUNCEMENT":"DOCUMENT";
  const title=item.querySelector("h3")?.textContent?.trim()||"Ressource ESTIM";
  const targetId=item.dataset.favoriteId||(isAnnouncement?"announcement-"+(index+1):"document-"+(index+1));
  item.dataset.favoriteId=targetId;
  const button=document.createElement("button");button.type="button";button.className="favorite-toggle";button.dataset.favoriteType=type;button.dataset.favoriteTarget=targetId;button.dataset.favoriteTitle=title;button.textContent="☆ Ajouter aux favoris";button.setAttribute("aria-pressed","false");
  item.appendChild(button);
 });
}
function renderFavoriteControls(){
 document.querySelectorAll(".favorite-toggle").forEach(button=>{
  const favorite=estimFavorites.find(item=>item.targetType===button.dataset.favoriteType&&item.targetId===button.dataset.favoriteTarget);
  button.textContent=favorite?"★ Retirer des favoris":"☆ Ajouter aux favoris";button.setAttribute("aria-pressed",String(Boolean(favorite)));button.dataset.favoriteRecord=favorite?.id||"";
 });
}
async function loadFavorites(){
 const list=document.getElementById("favorites-list"),status=document.getElementById("favorites-status");if(!list||!status)return;
 installFavoriteControls();
 if(!window.estimCurrentUser||!window.estimApiRequest){status.textContent="Connectez-vous pour enregistrer et retrouver vos favoris.";list.innerHTML="";return;}
 status.textContent="Chargement de vos favoris…";
 try{
  const result=await window.estimApiRequest("/api/favorites");estimFavorites=result.favorites||[];installFavoriteControls();renderFavoriteControls();
  list.innerHTML=estimFavorites.length?estimFavorites.map(item=>'<article class="module-list-item"><div><strong>'+notificationEscape(item.title)+'</strong><small>'+(item.targetType==="ANNOUNCEMENT"?"Annonce":"Document")+' · Enregistré le '+notificationEscape(new Date(item.createdAt).toLocaleDateString("fr-FR"))+'</small></div><button type="button" class="workspace-action" data-favorite-remove="'+notificationEscape(item.id)+'">Retirer</button></article>').join(""):'<div class="module-empty">Aucun favori enregistré.</div>';
  status.textContent=estimFavorites.length+" favori(s) enregistré(s) sur votre compte.";
 }catch(error){status.textContent="Impossible de charger les favoris : "+error.message;list.innerHTML="";}
}
async function toggleFavorite(button){
 if(!window.estimCurrentUser||!window.estimApiRequest){const s=document.getElementById("favorites-status");if(s)s.textContent="Connectez-vous pour gérer vos favoris.";return;}
 button.disabled=true;
 try{
  if(button.dataset.favoriteRecord){await window.estimApiRequest("/api/favorites/"+encodeURIComponent(button.dataset.favoriteRecord),{method:"DELETE"});}
  else{await window.estimApiRequest("/api/favorites",{method:"POST",body:JSON.stringify({targetType:button.dataset.favoriteType,targetId:button.dataset.favoriteTarget,title:button.dataset.favoriteTitle})});}
  await loadFavorites();
 }catch(error){const s=document.getElementById("favorites-status");if(s)s.textContent="Modification impossible : "+error.message;}
 finally{button.disabled=false;}
}

async function loadNotifications(){
 const list=document.getElementById("notifications-list"),status=document.getElementById("notifications-status"),count=document.getElementById("notification-unread-count"),readAll=document.getElementById("notifications-read-all"),admin=document.getElementById("notification-admin-panel");
 if(!list||!status)return;
 if(!window.estimCurrentUser||!window.estimApiRequest){status.textContent="Connectez-vous pour consulter les notifications de votre compte.";list.innerHTML="";if(count)count.textContent="Session requise";if(admin)admin.hidden=true;return;}
 if(admin)admin.hidden=!["ADMIN","SUPER_ADMIN"].includes(window.estimCurrentUser.role);
 status.textContent="Récupération depuis le serveur…";
 try{
  const result=await window.estimApiRequest("/api/notifications"),items=result.notifications||[];
  if(count)count.textContent=(result.unreadCount||0)+" non lue(s)";
  if(readAll)readAll.hidden=!(result.unreadCount>0);
  list.innerHTML=items.length?items.map(item=>'<article class="module-list-item notification-item '+(item.readAt?'is-read':'is-unread')+'" data-category="'+notificationEscape(item.category||"administrative")+'" data-unread="'+(!item.readAt)+'"><div><strong>'+notificationEscape(item.title)+'</strong><small>'+notificationEscape(item.body)+'</small><small>'+notificationEscape(new Date(item.createdAt).toLocaleString("fr-FR"))+' · '+notificationEscape(item.category||"administrative")+' · '+notificationEscape(item.type)+'</small></div>'+(item.readAt?'<span class="module-status">Lue</span>':'<button type="button" class="workspace-action" data-notification-read="'+notificationEscape(item.id)+'">Marquer comme lue</button>')+'</article>').join(""):'<div class="module-empty">Aucune notification pour le moment.</div>';
  status.textContent=items.length+" notification(s) chargée(s) depuis le serveur.";filterNotificationItems();
 }catch(error){status.textContent="Impossible de charger les notifications : "+error.message;list.innerHTML="";if(count)count.textContent="Indisponible";}
}
document.addEventListener("change",e=>{if(e.target.id==="notifications-filter")filterNotificationItems();});
document.addEventListener("click",async e=>{
 if(e.target.closest("#notifications-refresh")){loadNotifications();return;}
 if(e.target.closest("#favorites-refresh")){loadFavorites();return;}
 const settingsJump=e.target.closest("[data-settings-scroll]");if(settingsJump){document.getElementById(settingsJump.dataset.settingsScroll)?.scrollIntoView({behavior:"smooth",block:"start"});return;}
 const favoriteToggle=e.target.closest(".favorite-toggle");if(favoriteToggle){toggleFavorite(favoriteToggle);return;}
 const favoriteRemove=e.target.closest("[data-favorite-remove]");if(favoriteRemove){try{await window.estimApiRequest("/api/favorites/"+encodeURIComponent(favoriteRemove.dataset.favoriteRemove),{method:"DELETE"});await loadFavorites();}catch(error){const s=document.getElementById("favorites-status");if(s)s.textContent="Suppression impossible : "+error.message;}return;}
 if(e.target.id==="notifications-filter"){filterNotificationItems();return;}
 if(e.target.closest("#settings-save")){saveEstimPreferences();return;}
 if(e.target.closest("#settings-reset")){applyEstimPreferences(defaultEstimPreferences);saveEstimPreferences();return;}
 const readButton=e.target.closest("[data-notification-read]");
 if(readButton){readButton.disabled=true;try{await window.estimApiRequest("/api/notifications/"+encodeURIComponent(readButton.dataset.notificationRead)+"/read",{method:"PATCH",body:JSON.stringify({})});await loadNotifications();}catch(error){const status=document.getElementById("notifications-status");if(status)status.textContent="Lecture non enregistrée : "+error.message;readButton.disabled=false;}return;}
 if(e.target.closest("#notifications-read-all")){try{await window.estimApiRequest("/api/notifications/read-all",{method:"PATCH",body:JSON.stringify({})});await loadNotifications();}catch(error){const status=document.getElementById("notifications-status");if(status)status.textContent="Action impossible : "+error.message;}return;}
 if(e.target.closest('[data-view="parametres"]'))setTimeout(()=>{loadNotifications();loadEstimPreferences();loadFavorites();},0);
});
document.addEventListener("submit",async e=>{
 if(e.target.id!=="notification-create-form")return;
 e.preventDefault();const form=e.target,button=form.querySelector('button[type="submit"]'),status=document.getElementById("notification-admin-status");
 if(button){button.disabled=true;button.textContent="Publication…";}
 try{const data=new FormData(form),payload={title:String(data.get("title")||""),body:String(data.get("body")||""),type:String(data.get("type")||"INFO"),category:String(data.get("category")||"administrative"),targetRole:String(data.get("targetRole")||"")||undefined};const result=await window.estimApiRequest("/api/notifications",{method:"POST",body:JSON.stringify(payload)});form.reset();if(status)status.textContent=result.createdCount+" compte(s) destinataire(s) : notification publiée.";await loadNotifications();}
 catch(error){if(status)status.textContent="Publication impossible : "+error.message;}
 finally{if(button){button.disabled=false;button.textContent="Publier la notification";}}
});
window.addEventListener("estim:auth-changed",()=>{if(document.getElementById("parametres")?.classList.contains("active")){loadNotifications();loadEstimPreferences();loadFavorites();}});
window.addEventListener("estim:view-changed",event=>{if(event.detail?.view==="parametres"){loadNotifications();loadEstimPreferences();loadFavorites();}});
installFavoriteControls();

document.addEventListener("input",e=>{if(e.target.id==="course-filter"){const q=e.target.value.toLocaleLowerCase("fr");document.querySelectorAll("#course-list .module-list-item").forEach(x=>x.hidden=!x.textContent.toLocaleLowerCase("fr").includes(q));}});

const learningEscape=(value)=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
let learningCourses=[];
async function loadLearningCourses(){
 const list=document.getElementById("course-list"),status=document.getElementById("learning-status"),tools=document.getElementById("learning-teacher-tools");
 if(!list)return;
 const user=window.estimCurrentUser;
 if(!user){list.innerHTML='<div class="module-empty">Connectez-vous avec votre compte ESTIM pour consulter les cours qui vous sont attribués.</div>';status.textContent="Session requise.";tools.hidden=true;return;}
 tools.hidden=!["TEACHER","ADMIN","SUPER_ADMIN"].includes(user.role);
 try{
  const data=await window.estimApiRequest("/api/learning/courses");
  learningCourses=data.courses||[];
  status.textContent=learningCourses.length+" cours disponible(s) dans votre espace.";
  renderLearningCourses();
 }catch(error){status.textContent=error.message;list.innerHTML='<div class="module-empty">Impossible de charger les cours. Le service peut être indisponible.</div>';}
}
function renderLearningCourses(){
 const list=document.getElementById("course-list");if(!list)return;
 const q=(document.getElementById("course-filter")?.value||"").toLocaleLowerCase("fr");
 const rows=learningCourses.filter(course=>(course.title+" "+(course.code||"")+" "+(course.programme||"")).toLocaleLowerCase("fr").includes(q));
 list.innerHTML=rows.length?rows.map(course=>'<button type="button" class="module-list-item learning-course-item" data-learning-course="'+learningEscape(course.id)+'"><span class="module-list-icon">'+icon("book")+'</span><span><strong>'+learningEscape(course.title)+'</strong><small>'+learningEscape(course.code||"Cours")+" · "+learningEscape(course.programme||"Filière non précisée")+'</small></span><span class="module-status">'+Number(course._count?.sessions||0)+' séance(s)</span></button>').join(""):'<div class="module-empty">Aucun cours ne correspond à votre recherche.</div>';
}
async function openLearningQuiz(id){
 const panel=document.getElementById("learning-course-detail");if(!panel)return;
 try{const data=await window.estimApiRequest("/api/learning/quizzes/"+encodeURIComponent(id));const quiz=data.quiz;
 panel.insertAdjacentHTML("beforeend",'<section class="learning-session"><h4>'+learningEscape(quiz.title)+'</h4><form id="learning-quiz-attempt" data-quiz-id="'+learningEscape(id)+'">'+quiz.questions.map((q,i)=>'<fieldset><legend>'+learningEscape(q.prompt)+'</legend>'+q.options.map((o,j)=>'<label class="learning-option"><input type="radio" name="answer-'+i+'" value="'+j+'" required>'+learningEscape(o)+'</label>').join("")+'</fieldset>').join("")+'<button class="workspace-action" type="submit">Soumettre mes réponses</button></form><p id="learning-quiz-result" role="status"></p></section>');}catch(error){panel.insertAdjacentHTML("beforeend",'<p class="module-note">'+learningEscape(error.message)+'</p>');}
}
async function openLearningCourse(id){
 const panel=document.getElementById("learning-course-detail");if(!panel)return;
 panel.hidden=false;panel.innerHTML="<h3>Chargement du cours…</h3>";
 try{
  const data=await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(id));
  const course=data.course;
  const sessions=course.sessions||[];
  panel.innerHTML='<h3>'+learningEscape(course.title)+'</h3><p>'+learningEscape(course.description||"Aucune description publiée.")+'</p><p class="module-note">Enseignant : '+learningEscape(course.teacher?[course.teacher.firstName,course.teacher.lastName].filter(Boolean).join(" "):"À désigner")+'</p><h4>Séances et classes virtuelles</h4>'+(sessions.length?sessions.map(s=>'<article class="learning-session"><strong>'+new Date(s.startsAt).toLocaleString("fr-FR")+'</strong><p>Fin : '+new Date(s.endsAt).toLocaleString("fr-FR")+'</p><p>'+learningEscape(s.notes||"")+'</p>'+(s.room&&/^https:\/\//i.test(s.room)?'<a href="'+learningEscape(s.room)+'" target="_blank" rel="noopener noreferrer">Rejoindre la classe virtuelle ↗</a>':'<span>'+learningEscape(s.room||"Lien ou salle non communiqué")+'</span>')+'</article>').join(""):'<div class="module-empty">Aucune séance publiée pour ce cours.</div>');
  const lessons=course.lessons||[],resources=course.resources||[],quizzes=course.quizzes||[];
  let completedLessonIds=[];
  if(window.estimCurrentUser?.role==="STUDENT"){
   try{const progress=await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(id)+"/progress");completedLessonIds=progress.completed.map(item=>item.lessonId);}catch(error){console.warn("Progression indisponible",error);}
  }
  const lessonPercent=lessons.length?Math.round(completedLessonIds.filter(id=>lessons.some(l=>l.id===id)).length/lessons.length*100):0;
  panel.insertAdjacentHTML("beforeend",'<h4>Leçons en ligne</h4>'+(window.estimCurrentUser?.role==="STUDENT"&&lessons.length?'<p class="module-note">Progression : '+lessonPercent+' % ('+completedLessonIds.length+' / '+lessons.length+' leçons terminées)</p>':"")+(lessons.length?lessons.map(l=>'<article class="learning-session"><strong>'+learningEscape(l.title)+'</strong><p>'+learningEscape(l.description||"")+'</p>'+(l.videoUrl?'<a href="'+learningEscape(l.videoUrl)+'" target="_blank" rel="noopener noreferrer">Ouvrir la vidéo ↗</a>':"")+(l.content?'<details><summary>Lire le contenu</summary><p>'+learningEscape(l.content)+'</p></details>':"")+(window.estimCurrentUser?.role==="STUDENT"?(completedLessonIds.includes(l.id)?'<p class="module-note">✓ Leçon terminée</p>':'<button type="button" class="workspace-action" data-learning-complete="'+learningEscape(l.id)+'" data-course-id="'+learningEscape(id)+'">Marquer comme terminée</button>'):"")+'</article>').join(""):'<div class="module-empty">Aucune leçon publiée.</div>')+'<h4>Ressources pédagogiques</h4>'+(resources.length?resources.map(r=>'<article class="learning-session"><strong>'+learningEscape(r.title)+'</strong><p>'+learningEscape(r.description||"")+'</p><a href="'+learningEscape(r.resourceUrl)+'" target="_blank" rel="noopener noreferrer">Consulter la ressource ↗</a></article>').join(""):'<div class="module-empty">Aucune ressource publiée.</div>')+'<h4>Quiz et évaluations</h4>'+(quizzes.length?quizzes.map(q=>'<article class="learning-session"><strong>'+learningEscape(q.title)+'</strong><button type="button" class="workspace-action" data-learning-quiz="'+learningEscape(q.id)+'">Commencer le quiz</button></article>').join(""):'<div class="module-empty">Aucun quiz publié.</div>'));
  if(["TEACHER","ADMIN","SUPER_ADMIN"].includes(window.estimCurrentUser?.role)){
   panel.insertAdjacentHTML("beforeend",'<h4>Programmer une séance</h4><form id="learning-session-form" class="learning-form" data-course-id="'+learningEscape(id)+'"><label>Début<input name="startsAt" type="datetime-local" required></label><label>Fin<input name="endsAt" type="datetime-local" required></label><label>Lien de classe virtuelle ou salle<input name="room" maxlength="500" placeholder="https://… ou salle"></label><label>Consignes<textarea name="notes" rows="2" maxlength="2000"></textarea></label><button class="workspace-action" type="submit">Publier la séance</button></form>
   <h4>Ajouter une leçon vidéo</h4><form id="learning-lesson-form" class="learning-form" data-course-id="'+learningEscape(id)+'"><label>Titre<input name="title" required maxlength="160"></label><label>URL vidéo (HTTPS)<input name="videoUrl" type="url" placeholder="https://…" ></label><label>Description<input name="description" maxlength="2000"></label><label>Contenu texte<textarea name="content" rows="3" maxlength="20000"></textarea></label><label class="learning-check"><input name="published" type="checkbox" checked> Publier immédiatement</label><button class="workspace-action" type="submit">Enregistrer la leçon</button></form>
   <h4>Ajouter une ressource</h4><form id="learning-resource-form" class="learning-form" data-course-id="'+learningEscape(id)+'"><label>Titre<input name="title" required maxlength="160"></label><label>Lien HTTPS<input name="resourceUrl" type="url" required placeholder="https://…"></label><label>Description<input name="description" maxlength="2000"></label><button class="workspace-action" type="submit">Ajouter la ressource</button></form>
   <h4>Créer un quiz</h4><form id="learning-quiz-form" class="learning-form" data-course-id="'+learningEscape(id)+'"><label>Titre du quiz<input name="title" required maxlength="160"></label><label>Question<input name="prompt" required maxlength="1000"></label><label>Choix A<input name="option0" required maxlength="300"></label><label>Choix B<input name="option1" required maxlength="300"></label><label>Choix C<input name="option2" maxlength="300"></label><label>Bonne réponse<select name="correctIndex"><option value="0">A</option><option value="1">B</option><option value="2">C</option></select></label><label class="learning-check"><input name="published" type="checkbox" checked> Publier immédiatement</label><button class="workspace-action" type="submit">Créer le quiz</button></form>
   <h4>Inscriptions au cours</h4>
   <form id="learning-enrolment-form" class="learning-form" data-course-id="'+learningEscape(id)+'"><label>Matricule de l’étudiant<input name="studentNumber" required maxlength="64" placeholder="Saisir le matricule officiel"></label><button class="workspace-action" type="submit">Inscrire l’étudiant</button></form>
   <div id="learning-enrolment-list" class="module-list"><p class="module-note">Chargement des inscriptions…</p></div>');
   try {
    const roster = await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(id)+"/enrolments");
    const list = document.getElementById("learning-enrolment-list");
    if (list) list.innerHTML = roster.enrolments.length ? roster.enrolments.map(item => '<article class="learning-session"><strong>'+learningEscape([item.firstName,item.lastName].filter(Boolean).join(" ")||"Étudiant")+'</strong><p>Matricule : '+learningEscape(item.studentNumber||"Non renseigné")+'</p><p>'+learningEscape([item.programme,item.studyLevel].filter(Boolean).join(" · "))+'</p><button type="button" class="workspace-action" data-learning-unenrol="'+learningEscape(item.id)+'" data-course-id="'+learningEscape(id)+'">Retirer du cours</button></article>').join("") : '<div class="module-empty">Aucun étudiant inscrit à ce cours.</div>';
   }
   } catch(error) { const list=document.getElementById("learning-enrolment-list"); if(list) list.textContent=error.message; }
  }
 }catch(error){panel.innerHTML='<p class="module-note">'+learningEscape(error.message)+'</p>';}
}
document.addEventListener("click",e=>{
 const courseButton=e.target.closest("[data-learning-course]");
 if(courseButton)openLearningCourse(courseButton.dataset.learningCourse);
 if(e.target.closest("#learning-refresh"))loadLearningCourses();
 const unenrolButton=e.target.closest("[data-learning-unenrol]");
 if(unenrolButton){const courseId=unenrolButton.dataset.courseId;const enrolmentId=unenrolButton.dataset.learningUnenrol;if(confirm("Retirer cet étudiant de ce cours ?")){window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/enrolments/"+encodeURIComponent(enrolmentId),{method:"DELETE"}).then(()=>openLearningCourse(courseId)).catch(error=>{const s=document.getElementById("learning-status");if(s)s.textContent=error.message;});}}
 const completeButton=e.target.closest("[data-learning-complete]");
 if(completeButton){const courseId=completeButton.dataset.courseId,lessonId=completeButton.dataset.learningComplete;completeButton.disabled=true;completeButton.textContent="Enregistrement…";window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/lessons/"+encodeURIComponent(lessonId)+"/complete",{method:"POST",body:JSON.stringify({})}).then(()=>openLearningCourse(courseId)).catch(error=>{completeButton.disabled=false;completeButton.textContent="Marquer comme terminée";const s=document.getElementById("learning-status");if(s)s.textContent=error.message;});}
 const quizButton=e.target.closest("[data-learning-quiz]");
 if(quizButton)openLearningQuiz(quizButton.dataset.learningQuiz);
});
document.addEventListener("input",e=>{if(e.target.id==="course-filter")renderLearningCourses();});
document.addEventListener("submit",async e=>{
 if(e.target.id==="learning-course-form"){
  e.preventDefault();const form=e.target;const payload=Object.fromEntries(new FormData(form).entries());
  try{await window.estimApiRequest("/api/learning/courses",{method:"POST",body:JSON.stringify(payload)});form.reset();await loadLearningCourses();const s=document.getElementById("learning-status");if(s)s.textContent="Cours créé et enregistré."; }catch(error){const s=document.getElementById("learning-status");if(s)s.textContent=error.message;}
 }
 if(e.target.id==="learning-lesson-form"||e.target.id==="learning-resource-form"||e.target.id==="learning-quiz-form"){
  e.preventDefault();const form=e.target;const values=Object.fromEntries(new FormData(form).entries());const courseId=form.dataset.courseId;
  try{
   if(form.id==="learning-lesson-form"){const payload={title:values.title,videoUrl:values.videoUrl||undefined,description:values.description||undefined,content:values.content||undefined,published:form.elements.published.checked};await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/lessons",{method:"POST",body:JSON.stringify(payload)});}
   if(form.id==="learning-resource-form"){await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/resources",{method:"POST",body:JSON.stringify(values)});}
   if(form.id==="learning-quiz-form"){const options=[values.option0,values.option1,values.option2].filter(Boolean);const correctIndex=Number(values.correctIndex);if(correctIndex>=options.length)throw new Error("La bonne réponse doit correspondre à un choix renseigné.");await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/quizzes",{method:"POST",body:JSON.stringify({title:values.title,published:form.elements.published.checked,questions:[{prompt:values.prompt,options,correctIndex}]})});}
   await openLearningCourse(courseId);
  }catch(error){const s=document.getElementById("learning-status");if(s)s.textContent=error.message;}
 }
 if(e.target.id==="learning-enrolment-form"){
  e.preventDefault();const form=e.target;const courseId=form.dataset.courseId;const studentNumber=new FormData(form).get("studentNumber");
  try{await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(courseId)+"/enrolments",{method:"POST",body:JSON.stringify({studentNumber})});await openLearningCourse(courseId);}
  catch(error){const s=document.getElementById("learning-status");if(s)s.textContent=error.message;}
 }
 if(e.target.id==="learning-quiz-attempt"){
  e.preventDefault();const form=e.target;const count=form.querySelectorAll("fieldset").length;const answers=[];for(let i=0;i<count;i++){const selected=form.querySelector('input[name="answer-'+i+'"]:checked');if(!selected){const out=document.getElementById("learning-quiz-result");if(out)out.textContent="Réponds à toutes les questions.";return;}answers.push(Number(selected.value));}
  try{const result=await window.estimApiRequest("/api/learning/quizzes/"+encodeURIComponent(form.dataset.quizId)+"/attempts",{method:"POST",body:JSON.stringify({answers})});const out=document.getElementById("learning-quiz-result");if(out)out.textContent="Résultat : "+result.attempt.score+" / "+result.attempt.total+" — tentative enregistrée.";}catch(error){const out=document.getElementById("learning-quiz-result");if(out)out.textContent=error.message;}
 }
 if(e.target.id==="learning-session-form"){
  e.preventDefault();const form=e.target;const values=Object.fromEntries(new FormData(form).entries());
  const payload={...values,startsAt:new Date(values.startsAt).toISOString(),endsAt:new Date(values.endsAt).toISOString()};
  try{await window.estimApiRequest("/api/learning/courses/"+encodeURIComponent(form.dataset.courseId)+"/sessions",{method:"POST",body:JSON.stringify(payload)});await openLearningCourse(form.dataset.courseId);}catch(error){const p=document.getElementById("learning-course-detail");if(p)p.insertAdjacentHTML("beforeend",'<p class="module-note">'+learningEscape(error.message)+'</p>');}
 }
});
window.addEventListener("estim:auth-changed",()=>{if(document.getElementById("cours")?.classList.contains("active"))loadLearningCourses();});
document.addEventListener("click",e=>{const b=e.target.closest('[data-view="cours"]');if(b)setTimeout(loadLearningCourses,0);});

document.addEventListener("change",e=>{if(e.target.matches(".admission-doc-check")){const checks=[...document.querySelectorAll(".admission-doc-check")],done=checks.filter(x=>x.checked).length,total=checks.length,pct=total?Math.round(done/total*100):0;const count=document.getElementById("admission-doc-count"),label=document.getElementById("admission-progress-label"),value=document.getElementById("admission-progress-value"),bar=document.getElementById("admission-progress-bar");if(count)count.textContent=done+" / "+total;if(label)label.textContent=done+" pièce"+(done>1?"s":"")+" sur "+total+" préparée"+(done>1?"s":"");if(value)value.textContent=pct+" %";if(bar)bar.style.width=pct+"%";}});

const overview=document.createElement("section");overview.className="academic-overview";overview.innerHTML='<div class="academic-overview-head"><div><span class="eyebrow">MON DOSSIER</span><h2>Repères académiques</h2></div><span class="academic-year">Année académique : à confirmer</span></div><div class="academic-overview-grid"><article><small>Filière</small><strong id="dash-filiere">Non renseignée</strong></article><article><small>Niveau</small><strong id="dash-niveau">Non renseigné</strong></article><article><small>Matricule</small><strong id="dash-matricule">Non renseigné</strong></article></div><div class="academic-overview-links"><button data-view="resultats">Résultats</button><button data-view="assiduite">Assiduité</button><button data-view="finances">Finances</button><button data-view="documents">Documents</button></div>';dashboard?.querySelector(".welcome")?.insertAdjacentElement("afterend",overview);
document.getElementById("register-form")?.addEventListener("submit",()=>{document.getElementById("dash-filiere").textContent=document.getElementById("profile-filiere").textContent;document.getElementById("dash-niveau").textContent=document.getElementById("profile-niveau").textContent;document.getElementById("dash-matricule").textContent=document.getElementById("profile-matricule").textContent;});
const roleMap={STUDENT:"etudiant",TEACHER:"enseignant",ADMIN:"administration",SUPER_ADMIN:"administration"};
 let activeRole=null;
 function syncRole(user){
   activeRole=user&&roleMap[user.role]?roleMap[user.role]:null;
   const allowed=new Set(defs.filter(d=>activeRole&&d[4].includes(activeRole)).map(d=>d[0]));
   document.querySelectorAll(".module-nav-btn:not([data-view=\"cours\"]),.module-quick-access [data-view]").forEach(b=>{b.hidden=b.dataset.view==="parametres"?false:!allowed.has(b.dataset.view);});
   document.querySelectorAll('[data-view="cours"]').forEach(b=>{b.hidden=false; b.setAttribute("aria-label", activeRole&&allowed.has("cours") ? "Cours en ligne" : "Cours en ligne — accès réservé");});
   if(!activeRole&&document.querySelector(".view.module-view.active"))window.navigate("accueil");
 }
 window.estimCanAccessView=(viewName)=>{if(viewName==="parametres")return true;const definition=defs.find(d=>d[0]===viewName);return !definition||Boolean(activeRole&&definition[4].includes(activeRole));};
 window.addEventListener("estim:auth-changed",event=>syncRole(event.detail?.user||null));
 syncRole(window.estimCurrentUser||null);
 const hash=location.hash.slice(1);if(titles[hash])window.navigate(hash,{updateHistory:false});
})();
