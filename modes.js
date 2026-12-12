/* modes.js: the mode drop-down (Manual, DJ off, DJ on, Offline) and the My List buttons in Settings and Effects.
   It drives the original buttons (bMan, bDJ, bOff, bMyList) so every existing behaviour stays exactly as it was. */
(()=>{
  const $=id=>document.getElementById(id);
  const btn=$('bMode'),lab=$('bModeL');if(!btn)return;
  const menu=document.createElement('div');menu.id='modeMenu';menu.setAttribute('role','listbox');
  const MODES=[['manual','Manual'],['djoff','DJ off'],['djon','DJ on'],['offline','Offline']];
  MODES.forEach(([k,t])=>{const b=document.createElement('button');b.type='button';b.dataset.m=k;b.setAttribute('role','option');b.textContent=t;menu.appendChild(b)});
  document.body.appendChild(menu);
  const isOff=()=>{const w=$('vStudio');return !!w&&w.style.display==='block'};
  const cur=()=>document.body.classList.contains('manual-open')?'manual':isOff()?'offline':(typeof djOn!=='undefined'&&!djOn)?'djoff':'djon';
  const sync=()=>{
    const c=cur(),t=(MODES.find(m=>m[0]===c)||[])[1]||'DJ on';
    if(lab.textContent!==t)lab.textContent=t;
    const cat=document.body.classList.contains('catplay');                     // catalog songs have no DJ mixing
    menu.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.m===c);b.setAttribute('aria-selected',b.dataset.m===c);b.hidden=cat&&(b.dataset.m==='djon'||b.dataset.m==='djoff')});
  };
  const close=()=>{menu.classList.remove('open');btn.setAttribute('aria-expanded','false')};
  const open=()=>{
    sync();menu.classList.add('open');btn.setAttribute('aria-expanded','true');
    const r=btn.getBoundingClientRect(),m=menu.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(r.left,innerWidth-m.width-8))+'px';
    menu.style.top=(r.top>m.height+16?r.top-m.height-8:r.bottom+8)+'px';           // opens upward: the dock sits at the bottom
  };
  btn.onclick=e=>{e.stopPropagation();menu.classList.contains('open')?close():open()};
  menu.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;e.stopPropagation();close();
    const k=b.dataset.m,c=cur();if(k===c)return;
    if(c==='offline'&&window.closeStudio)window.closeStudio();
    if(k==='manual'){$('bMan').click()}
    else if(k==='offline'){$('bOff').click()}
    else{const want=k==='djon';if(typeof djOn!=='undefined'&&djOn!==want)$('bDJ').click()}
    setTimeout(sync,50);
  };
  document.addEventListener('click',e=>{if(!menu.contains(e.target)&&e.target!==btn)close()});
  addEventListener('resize',close);addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  /* My List now lives in Settings and Effects */
  ['myListSet','myListFx'].forEach(id=>{const b=$(id);if(b)b.onclick=()=>$('bMyList').click()});
  sync();setInterval(sync,500);
})();
