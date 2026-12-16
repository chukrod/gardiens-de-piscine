'use strict';
/* ---------- affichage ---------- */
function go(tab){ui.tab=tab;if(location.hash!=='#'+tab)location.hash=tab;render();window.scrollTo(0,0);}
var TRADES_LOADED=false,TR_SEEN={};
function tradePopup(){
  if(!TRADES_LOADED||!me.canWrite||!S.teams.has(me.tid))return;
  var seen={};try{seen=JSON.parse(sessionStorage.getItem('trSeen')||'{}');}catch(e){}
  var fresh=S.trades.filter(function(t){return t.status==='pending'&&t.to===me.tid&&!seen[t.id]&&!TR_SEEN[t.id];});
  if(!fresh.length)return;
  fresh.forEach(function(t){TR_SEEN[t.id]=1;seen[t.id]=1;});
  try{sessionStorage.setItem('trSeen',JSON.stringify(seen));}catch(e){}
  if(ui.tab==='echanges'||document.getElementById('popup'))return;
  var t=fresh[0],n=fresh.length;
  var ov=h('div',{id:'popup',class:'popup',role:'alertdialog'},h('div',{class:'popbox'},
    h('h3',null,'🔔 '+L('Proposition d\'échange','Trade proposal')),
    h('p',null,n>1?L('Tu as '+n+' propositions d\'échange en attente de ta réponse.','You have '+n+' trade proposals waiting for your answer.'):tname(t.from)+L(' te propose un échange.',' proposes a trade to you.')),
    h('div',{style:'text-align:right;display:flex;gap:8px;justify-content:flex-end'},
      h('button',{class:'btn sec',onclick:function(){ov.remove();}},L('Plus tard','Later')),
      h('button',{class:'btn',onclick:function(){ov.remove();go('echanges');}},L('Voir l\'échange','View trade')))));
  ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
  document.body.append(ov);
}
function render(){
  var a=document.activeElement;
  if(a&&a.closest&&a.closest('#view')&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&a.type!=='checkbox'))){deferred=true;return;}
  deferred=false;
  derive();
  try{drawBoard();}catch(e){}
  document.getElementById('hTitle').textContent=S.cfg.name;
  document.title=S.cfg.name;
  var incoming=S.trades.filter(function(t){return t.status==='pending'&&t.to===me.tid;}).length+(me.admin?S.trades.filter(function(t){return t.status==='review';}).length:0);
  var ss=document.getElementById('season');ss.textContent='';
  var cur=(S.meta.season||'2026-27');
  ss.append(h('option',{value:'cur'},cur+(LANG==='en'?' (current)':' (actuelle)')));
  (S.archive.seasons||[]).forEach(function(x,i){ss.append(h('option',{value:'a'+i},x.label));});
  if(HIST)HIST.seasons.forEach(function(x){ss.append(h('option',{value:String(x.y)},slabel(x.y)));});
  ss.value=ui.season;ss.style.display=(HIST||(S.archive.seasons||[]).length)?'':'none';
  var nav=document.getElementById('nav');nav.textContent='';nav.style.display=ui.season==='cur'?'':'none';
  var lwarn='';try{lwarn=lineupWarn(me.tid);}catch(e){}
  TABS.filter(function(t){return t[0]!=='bettman'||me.admin;}).forEach(function(t){
    nav.append(h('button',{'aria-current':ui.tab===t[0],'data-tab':t[0],onclick:function(){go(t[0]);}},t[0]==='direct'&&LV.flag?h('span',{class:'livedot',title:L('Des matchs sont en cours','Games in progress')}):null,t[1],t[0]==='equipes'&&me.tid&&lwarn?h('span',{class:'warn',title:lwarn},' ⚠'):null,t[0]==='echanges'&&incoming?h('span',{class:'badge'},incoming):null,t[0]==='bettman'&&me.admin&&botState().late?h('span',{class:'badge',title:'Le robot de mise à jour semble arrêté'},'!'):null));
  });
  var my=S.teams.get(me.tid);
  var lb=document.getElementById('lang');lb.textContent=LANG==='en'?'FR':'EN';lb.title=LANG==='en'?'Passer en français':'Switch to English';document.documentElement.lang=loc();
  document.getElementById('hSub').textContent='';
  var v=document.getElementById('view');v.textContent='';
  if(loadErr){v.append(h('div',{class:'banner'},loadErr));}
  if(!me.canWrite)v.append(h('div',{class:'banner'},window.POOL_AUTH&&window.POOL_AUTH.signedIn?'Tu as un accès en lecture seule.':'Mode lecture : connecte-toi (bouton en haut) pour participer.'));
  if(me.admin&&DUPS.length)v.append(h('div',{class:'banner'},'⚠ Joueur(s) présent(s) dans deux équipes : '+DUPS.map(pname).join(', ')+'. Libère-les dans une des deux équipes (onglet Alignement).'));
  if(/^a\d+$/.test(ui.season)){v.append(vArchive(+ui.season.slice(1)));return;}
  if(ui.season!=='cur'&&HIST){v.append(vSeason(+ui.season));return;}
  if(!TEAMS_LOADED&&!loadErr&&db){v.append(h('div',{class:'empty'},L('Chargement…','Loading…')));return;} /* pas d'écran « aucune équipe » avant la 1re lecture des équipes */
  var fn={classement:vStand,direct:vLive,equipes:vTeam,joueurs:vPlayers,echanges:vTrades,repechage:vDraft,commissaire:vAdmin,bettman:vBettman}[ui.tab]||vStand;
  v.append(fn());
  rollover();
  captureBase();
  autoRelease();
  tradePopup();
}
var rq=0;function sched(){cancelAnimationFrame(rq);rq=requestAnimationFrame(render);}
document.addEventListener('pointerdown',function(){pointerDown=true;});
document.addEventListener('pointerup',function(){pointerDown=false;});
document.addEventListener('focusout',function(){if(deferred)setTimeout(function(){if(deferred&&!pointerDown)render();},350);});
document.getElementById('season').addEventListener('change',function(){ui.season=this.value;render();window.scrollTo(0,0);});
document.getElementById('lang').addEventListener('click',function(){LANG=LANG==='en'?'fr':'en';try{localStorage.setItem('poolLang',LANG);}catch(e){}TC={};render();});
window.addEventListener('hashchange',function(){var t=location.hash.slice(1);if(TABS.some(function(x){return x[0]===t;})&&t!==ui.tab){ui.tab=t;render();}});


