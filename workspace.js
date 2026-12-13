(() => {
"use strict";
const tabs=[...document.querySelectorAll("[data-workspace-tool]")];
const panels=[...document.querySelectorAll("[data-workspace-panel]")];
if(!tabs.length)return;
function selectTool(name){tabs.forEach(t=>{const active=t.dataset.workspaceTool===name;t.classList.toggle("active",active);t.setAttribute("aria-selected",String(active));});panels.forEach(p=>{const active=p.dataset.workspacePanel===name;p.hidden=!active;p.classList.toggle("active",active);});}
tabs.forEach(t=>t.addEventListener("click",()=>selectTool(t.dataset.workspaceTool)));
const read=(key)=>{try{return localStorage.getItem("estim-workspace-"+key)||"";}catch{return "";}};
const write=(key,value)=>{try{localStorage.setItem("estim-workspace-"+key,value);return true;}catch{return false;}};
const title=document.getElementById("workspace-doc-title"),editor=document.getElementById("workspace-doc-editor");
if(title)title.value=read("docs-title");
if(editor)editor.innerHTML=read("docs-body");
document.querySelector('[data-workspace-save="docs"]')?.addEventListener("click",()=>{const ok=write("docs-title",title.value)&&write("docs-body",editor.innerHTML);document.getElementById("workspace-doc-status").textContent=ok?"Brouillon enregistré sur cet appareil.":"Enregistrement impossible sur cet appareil.";});
document.querySelectorAll("[data-cell]").forEach(cell=>cell.value=read("sheet-"+cell.dataset.cell));
document.querySelector('[data-workspace-save="sheets"]')?.addEventListener("click",()=>{let ok=true;document.querySelectorAll("[data-cell]").forEach(c=>{ok=write("sheet-"+c.dataset.cell,c.value)&&ok;});document.getElementById("workspace-sheets-status").textContent=ok?"Feuille enregistrée sur cet appareil.":"Enregistrement impossible.";});
let slideCount=1;
document.getElementById("workspace-add-slide")?.addEventListener("click",()=>{slideCount++;const card=document.createElement("article");card.className="workspace-slide";card.innerHTML='<span>DIAPOSITIVE '+slideCount+'</span><input aria-label="Titre de la diapositive '+slideCount+'" placeholder="Titre de la diapositive"><textarea aria-label="Contenu de la diapositive '+slideCount+'" placeholder="Points essentiels…"></textarea>';document.getElementById("workspace-slides-list").appendChild(card);});
document.querySelector('[data-workspace-save="memoire"]')?.addEventListener("click",()=>{const ok=write("memoire-title",document.getElementById("workspace-memory-title").value)&&write("memoire-body",document.getElementById("workspace-memory-editor").innerHTML);document.getElementById("workspace-memory-status").textContent=ok?"Brouillon de mémoire enregistré sur cet appareil.":"Enregistrement impossible.";});
document.getElementById("workspace-memory-title").value=read("memoire-title");
document.getElementById("workspace-memory-editor").innerHTML=read("memoire-body");
document.getElementById("workspace-memory-template")?.addEventListener("click",()=>{document.getElementById("workspace-memory-editor").innerHTML='<h2>Page de garde</h2><p>Titre du mémoire · Nom de l’étudiant · Filière · Année académique · Encadreur</p><h2>Dédicace</h2><p>À compléter.</p><h2>Remerciements</h2><p>À compléter.</p><h2>Résumé et mots-clés</h2><p>À compléter.</p><h2>Table des matières</h2><p>À générer après structuration du document.</p><h2>Introduction générale</h2><p>Contexte, problématique, objectifs, hypothèses, méthodologie et annonce du plan.</p><h2>Chapitre 1 — Cadre théorique et conceptuel</h2><p>À compléter.</p><h2>Chapitre 2 — Cadre méthodologique</h2><p>À compléter.</p><h2>Chapitre 3 — Présentation, analyse et discussion des résultats</h2><p>À compléter.</p><h2>Conclusion générale et recommandations</h2><p>À compléter.</p><h2>Bibliographie</h2><p>Références à compléter selon les normes demandées par l’établissement.</p><h2>Annexes</h2><p>À compléter.</p>';});
document.getElementById("workspace-note-form")?.addEventListener("submit",e=>{e.preventDefault();const input=document.getElementById("workspace-note-input"),value=input.value.trim();if(!value)return;const notes=document.getElementById("workspace-notes");notes.querySelector(".workspace-empty")?.remove();const card=document.createElement("article");card.className="workspace-note";card.textContent=value;notes.appendChild(card);input.value="";});
})();