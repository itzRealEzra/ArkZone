import {operatorArtURL} from './lobby-operator.js';

export function createOperatorLobbyDisplay(app) {
  const stage=app.querySelector('[data-operator-portrait]');
  const title=app.querySelector('[data-lobby-name]');
  const role=app.querySelector('[data-lobby-role]');
  const doc=app.ownerDocument, win=doc.defaultView;
  let generation=0, handle, selected;
  win.addEventListener('pagehide',e=>{
    if(e.persisted)return;
    ++generation;
    handle?.dispose();
  });
  return function showOperator(op) {
    if(!stage||!op||selected===op.id)return;
    selected=op.id;
    const token=++generation;
    handle?.dispose();handle=undefined;
    stage.replaceChildren();
    stage.dataset.lobbyOperator=op.id;
    app.dataset.lobbyOperator=op.id;
    title.textContent=op.name;role.textContent=op.role;
    app.style.setProperty('--az-lobby-accent',op.color);
    stage.dataset.operatorPortraitRender='loading';
    const portraitURL=operatorArtURL(op.portrait,import.meta.env.BASE_URL,doc.baseURI);
    const chibiURL=operatorArtURL(op.asset,import.meta.env.BASE_URL,doc.baseURI);
    void import('./operator-portrait.js').then(({mountOperatorPortrait})=>{
      if(token!==generation)return;
      handle=mountOperatorPortrait(stage,{portraitURL,chibiURL});
    }).catch(async()=>{
      if(token!==generation)return;
      const img=doc.createElement('img');
      img.alt='';img.draggable=false;img.className='az-operator-lobby-image';img.src=portraitURL;
      try{await img.decode();}catch{
        try {img.src=chibiURL;await img.decode();}
        catch{if(token===generation)stage.dataset.operatorPortraitRender='failed';return;}
      }
      if(token!==generation)return;
      stage.replaceChildren(img);stage.dataset.operatorPortraitRender='static';
      stage.dataset.operatorPortraitBackend='image';
    });
  };
}
