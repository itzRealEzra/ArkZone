import {OPERATORS} from './slice-data.js';
import {operatorArtURL} from './lobby-operator.js';
import './operator-roster.css';

const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const asset=(ref,doc)=>html(operatorArtURL(ref,import.meta.env.BASE_URL,doc.baseURI));
export function operatorRosterMarkup(profile,previewID,doc){
 const op=profile.owns(previewID)?OPERATORS[previewID]:profile.operator;
 const rows=profile.ids.map(id=>{
   const a=OPERATORS[id], assigned=profile.id===id;
   return `<button type="button" class="az-crew-pick" data-choice="lobby-operator" data-id="${html(id)}" aria-pressed="${id===op.id}">
    <img src="${asset(a.asset,doc)}" alt="" draggable="false">
    <span><strong>${html(a.name)}</strong><small>${html(a.role)}${assigned?' · On deck':''}</small></span>
   </button>`;
 }).join('');
 const assigned=profile.id===op.id;
 return `<section class="az-flow-setup az-crew" aria-labelledby="az-crew-title">
   <header class="az-flow-head">
    <div><div class="az-flow-steps">Tidewatch / Personnel files</div><h1 id="az-crew-title" tabindex="-1">Operator roster</h1></div>
    <span class="az-flow-context">${profile.ids.length} owned</span>
   </header>
   <div class="az-flow-scroll" data-allow-scroll>
    <div class="az-crew-layout">
      <div class="az-crew-rail" role="group" aria-label="Owned operators">${rows}</div>
      <section class="az-crew-dossier" aria-label="${html(op.name)}" style="--az-crew-color:${html(op.color)}">
        <div class="az-crew-copy">
          <span class="az-flow-kind">${html(op.role)} / ${assigned?'On deck':'Owned'}</span>
          <h2>${html(op.name)}</h2><p>${html(op.description)}</p>
          ${op.skill?`<p class="az-crew-skill"><strong>${html(op.skill.name)}</strong> · ${html(op.skill.description)}</p>`:''}
          <div class="az-flow-metrics"><span>${html(op.cost)} DP</span><span>${html(op.range)} range</span><span>${html(op.hp)} HP</span></div>
        </div>
        <img src="${asset(op.portrait,doc)}" alt="" class="az-crew-portrait" draggable="false">
      </section>
    </div>
   </div>
   <footer class="az-flow-actions">
    <button type="button" class="az-flow-secondary" data-flow="back-operators">Back</button>
    <span class="az-flow-tip">Lobby choice is separate from your battle squad.</span>
    <button type="button" class="az-flow-primary" data-flow="apply-lobby-operator"${assigned?' disabled':''}>${assigned?'Current lobby operator':'Set as lobby operator'}</button>
   </footer>
 </section>`;
}
