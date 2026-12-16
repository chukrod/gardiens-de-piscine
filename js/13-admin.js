'use strict';
/* ---------- sauvegarde / restauration (JSON) ---------- */
/* ---------- grille des matchs de la semaine (jour + adversaire) ---------- */
function mondayOf(w){var d=new Date(w+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d);}
function lvToggle(inline){
  function b(v,label){var on=(ui.lv==='g')===(v==='g');return h('button',{class:'btn sm '+(on?'':'sec'),'aria-pressed':on?'true':'false',onclick:function(){if(!on){ui.lv=v;render();}}},label);}
  return h('div',{style:'display:flex;gap:6px;flex-wrap:wrap;margin:'+(inline?'0':'8px 0')},b('s',L('Statistiques','Statistics')),b('g',L('Matchs de la semaine','Games this week')));
}
function gmHead(){var ds=LANG==='en'?['M','T','W','T','F','S','S']:['L','M','M','J','V','S','D'];return h('span',{class:'gmh'},ds.map(function(x){return h('i',null,x);}));}
function gmCells(p,mon){
  var wk=S.sched&&S.sched[mon];if(!p||!wk)return h('span',{class:'mute'},'');
  var gl=wk[p.t]||[],today=ymd(new Date()),n=0;
  var cells=[0,1,2,3,4,5,6].map(function(i){var d=addDays(mon,i),g=gl.filter(function(x){return x[0]===d;})[0];if(g)n++;
    return h('i',{class:(g?'on':'')+(d<today?' past':''),title:g?d+' · vs '+g[1]:d},g?g[1]:'·');});
  return h('span',{class:'gm',title:L(n+' match(s) cette semaine',n+' game(s) this week')},cells,h('b',null,n));
}
/* ---------- état du robot de mise à jour ---------- */
function botState(){
  var keys=Object.keys(S.hist||{}).sort(),last=keys.length?keys[keys.length-1]:'';
  var today=ymd(new Date());
  var ref=addDays(today,-1); /* le robot ajoute une entrée par jour : s'il n'en a pas ajouté hier ou aujourd'hui, il est arrêté */
  var late=!!S.catalog.size&&(!last||last<ref);
  var inSeason=!S.cfg.seasonStart||!S.cfg.seasonEnd||(today>=addDays(S.cfg.seasonStart,-14)&&today<=addDays(S.cfg.seasonEnd,14));
  return {last:last,late:late&&inSeason,lateAny:late,upd:S.meta.updated};
}
function botCard(){
  var b=botState();
  var days=b.last?Math.round((new Date(ymd(new Date())+'T12:00:00')-new Date(b.last+'T12:00:00'))/864e5):null;
  return h('div',{class:'card',style:b.late?'border-color:#c0392b;border-width:2px':''},h('h2',null,L('Robot de mise à jour','Update bot')),
    b.late?h('p',{class:'bad',style:'font-weight:700;margin:0 0 6px'},'⚠ '+L('Le robot semble arrêté : dernière mise à jour des points le '+(b.last||'?')+(days!=null?' (il y a '+days+' jours)':'')+'. Les points ne sont plus à jour.','The bot seems stopped: last points update on '+(b.last||'?')+(days!=null?' ('+days+' days ago)':'')+'. Points are out of date.')):
      h('p',{class:'ok',style:'margin:0 0 6px'},'✓ '+L('Le robot fonctionne : dernière mise à jour des points le '+(b.last||'?')+'.','The bot is running: last points update on '+(b.last||'?')+'.')),
    b.late?h('div',{style:'font-size:13px'},
      h('p',{style:'margin:0 0 4px'},L('À faire :','To do:')),
      h('ol',{style:'margin:0 0 6px 18px;padding:0'},
        h('li',null,L('Ouvre l\'onglet « Actions » du dépôt GitHub (chukrod/gardiens-de-piscine).','Open the "Actions" tab of the GitHub repo (chukrod/gardiens-de-piscine).')),
        h('li',null,L('Si un message dit que le workflow est désactivé (inactivité), clique « Enable workflow ».','If a message says the workflow is disabled (inactivity), click "Enable workflow".')),
        h('li',null,L('Sinon, ouvre la dernière exécution en rouge pour lire l\'erreur, puis clique « Run workflow » pour relancer.','Otherwise open the latest red run to read the error, then click "Run workflow" to retry.'))),
      h('a',{class:'btn sec sm',href:'https://github.com/chukrod/gardiens-de-piscine/actions',target:'_blank',rel:'noopener'},L('Ouvrir GitHub Actions','Open GitHub Actions'))):
      h('p',{class:'mute',style:'font-size:12px;margin:0'},L('Dernier fichier publié : '+(b.upd?new Date(b.upd).toLocaleString(loc()):'—')+'. Une alerte rouge apparaît ici (et un « ! » sur l\'onglet Bettman) si le robot manque une journée pendant la saison.','Last file published: '+(b.upd?new Date(b.upd).toLocaleString(loc()):'—')+'. A red alert shows here (and a "!" on the Bettman tab) if the bot misses a day during the season.')));
}
var BK_COLS=['config','overrides','teams','rosters','picks','trades','draft','log'];
var BK={file:null,info:null,err:'',step:0};
function exportBackup(){
  return Promise.all(BK_COLS.map(function(c){return db.collection(c).get();})).then(function(snaps){
    var docs={},n=0;
    snaps.forEach(function(sn,i){sn.docs.forEach(function(d){docs[BK_COLS[i]+'/'+d.id]=d.data();n++;});});
    var out={format:'gardiens-de-piscine-backup',v:1,at:new Date().toISOString(),season:seasonLabel(),count:n,docs:docs};
    var blob=new Blob([JSON.stringify(out)],{type:'application/json'});
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sauvegarde-pool-'+ymd(new Date())+'.json';
    document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},800);
    return n;
  });
}
function backupCheck(txt){
  var j;try{j=JSON.parse(txt);}catch(e){return {err:L('Ce fichier n\'est pas un JSON valide.','This file is not valid JSON.')};}
  if(!j||j.format!=='gardiens-de-piscine-backup'||!j.docs||typeof j.docs!=='object')return {err:L('Ce n\'est pas une sauvegarde de ce site.','This is not a backup of this site.')};
  var keys=Object.keys(j.docs),bad=keys.filter(function(k){var m=/^([a-z]+)\/([^\/]+)$/.exec(k);return !m||BK_COLS.indexOf(m[1])<0||!j.docs[k]||typeof j.docs[k]!=='object';});
  if(bad.length)return {err:L('Sauvegarde invalide (chemins inattendus : '+bad.slice(0,3).join(', ')+').','Invalid backup (unexpected paths: '+bad.slice(0,3).join(', ')+').')};
  if(!keys.length||!j.docs['config/main']||!j.docs['teams/'+(Object.keys(j.docs).filter(function(k){return k.indexOf('teams/')===0;})[0]||'').slice(6)])return {err:L('Sauvegarde incomplète (réglages ou équipes manquants).','Incomplete backup (settings or teams missing).')};
  return {j:j,n:keys.length};
}
function restoreBackup(j){
  var keys=Object.keys(j.docs).filter(function(k){return k.indexOf('log/')!==0&&k!=='config/commissaires';}),i=0; /* le journal est en ajout seulement (règles Firebase) : conservé tel quel */
  function chunk(){
    var part=keys.slice(i,i+20);if(!part.length)return Promise.resolve();i+=20;
    return Promise.all(part.map(function(k){return db.doc(k).set(j.docs[k]);})).then(chunk);
  }
  return chunk().then(function(){return logTx('restore','',L('Restauration de la sauvegarde du '+j.at+' ('+keys.length+' documents).','Restored backup from '+j.at+' ('+keys.length+' documents).'));});
}
function backupCard(){
  var step=BK.step;
  var file=h('input',{type:'file',accept:'.json,application/json',onchange:function(e){
    var f=e.target.files[0];BK.step=0;armed=null;if(!f){BK.info=null;BK.err='';render();return;}
    var fr=new FileReader();fr.onload=function(){var r=backupCheck(fr.result);BK.err=r.err||'';BK.info=r.err?null:r;render();};fr.readAsText(f);}});
  var inf=BK.info;
  return h('div',{class:'card'},h('h2',null,L('Sauvegarde et restauration','Backup and restore')),
    h('p',{style:'margin:0 0 8px;font-size:14px'},L('Télécharge un fichier avec toutes les données du pool (équipes, alignements, échanges, repêchage, réglages, journal). Une sauvegarde est aussi téléchargée automatiquement avant « Nouvelle saison ». Garde ces fichiers dans un endroit sûr (courriel, nuage).','Download a file with all pool data (teams, lineups, trades, draft, settings, log). A backup is also downloaded automatically before "New season". Keep these files somewhere safe.')),
    h('div',{class:'row',style:'margin-bottom:10px'},h('button',{class:'btn',disabled:busy,onclick:function(){act(function(){return exportBackup().then(function(n){return logTx('backup','',L('Sauvegarde téléchargée ('+n+' documents).','Backup downloaded ('+n+' documents).'));});},L('Sauvegarde téléchargée.','Backup downloaded.'));}},L('Télécharger une sauvegarde','Download a backup'))),
    h('p',{style:'margin:0 0 6px;font-size:14px'},h('b',null,L('Restaurer','Restore')),L(' : remplace les données actuelles par celles du fichier (les documents créés après la sauvegarde ne sont pas supprimés ; le journal est conservé tel quel).',': replaces current data with the file (documents created after the backup are not deleted; the log is kept as is).')),
    h('div',{class:'row'},h('label',null,L('Fichier de sauvegarde','Backup file'),file)),
    BK.err?h('p',{class:'bad'},BK.err):null,
    inf?h('div',null,
      h('p',{style:'font-size:14px'},L('Sauvegarde du '+new Date(inf.j.at).toLocaleString(loc())+' · saison '+inf.j.season+' · '+inf.n+' documents.','Backup from '+new Date(inf.j.at).toLocaleString(loc())+' · season '+inf.j.season+' · '+inf.n+' documents.')),
      h('div',{class:'row'},
        h('button',{class:'btn '+(step?'red':'sec'),disabled:busy,onclick:function(){
          if(step===0){BK.step=1;toast(L('Confirmation 1/2 : clique encore pour continuer.','Confirmation 1/2: click again to continue.'));render();return;}
          if(step===1){BK.step=2;toast(L('Confirmation 2/2 : ça écrase les données actuelles.','Confirmation 2/2: this overwrites current data.'));render();return;}
          act(function(){return exportBackup().then(function(){return restoreBackup(inf.j);}).then(function(){BK.step=0;BK.info=null;});},L('Sauvegarde restaurée (une copie des données d\'avant a été téléchargée).','Backup restored (a copy of the previous data was downloaded).'));
        }},step===0?L('Restaurer cette sauvegarde','Restore this backup'):step===1?L('Confirmer (1/2)','Confirm (1/2)'):L('Confirmer définitivement (2/2)','Confirm for good (2/2)')),
        step?h('button',{class:'btn sec',onclick:function(){BK.step=0;render();}},L('Annuler','Cancel')):null)):null);
}
var NSD={};
function addDays(d,n){var x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return ymd(x);}
function nsDefaults(){
  var c=S.cfg;return {start:NSD.start||addDays(c.seasonStart||DEF.seasonStart,364),end:NSD.end||bumpYear(c.seasonEnd||DEF.seasonEnd),
    deadline:NSD.deadline||bumpYear((c.deadline||DEF.deadline).slice(0,10)),keeper:NSD.keeper||bumpYear((c.keeperDeadline||DEF.keeperDeadline).slice(0,10))};
}
function nsValid(d){var ok=/^\d{4}-\d{2}-\d{2}$/;return ok.test(d.start)&&ok.test(d.end)&&ok.test(d.deadline)&&ok.test(d.keeper)&&d.start<d.end;}
function newSeasonCard(){
  var cur=seasonLabel(),ready=!!S.meta.season&&S.meta.season!==cur,nl=nextSeasonLabel(cur);
  var step=armed==='ns1'?1:armed==='ns2'?2:0;
  return h('div',{class:'card'},h('h2',null,L('Nouvelle saison','New season')),
    h('p',{style:'margin:0 0 6px;font-size:14px'},L('Saison actuelle du pool : ','Current pool season: ')+cur+'. '+L('Le bouton :','The button:')),
    h('ul',{style:'margin:0 0 8px 18px;padding:0;font-size:14px'},
      h('li',null,L('archive le classement final (consultable dans le sélecteur de saison);','archives the final standings (viewable in the season selector);')),
      h('li',null,L('remet à zéro les points et les libérations de chaque équipe (les joueurs gardés restent);','resets every team\'s points and drops (kept players stay);')),
      h('li',null,L('applique les dates ci-dessous (calendrier des semaines, date limite des échanges et des keepers).','applies the dates below (week calendar, trade and keeper deadlines).'))),
    (function(){var d=nsDefaults();function dt(k,label){return h('label',null,label,h('input',{type:'date',value:d[k],'data-live':'1',style:'width:160px',oninput:function(e){NSD[k]=e.target.value;}}));}
      return h('div',{class:'row',style:'margin-bottom:8px'},dt('start',L('Début de la saison','Season start')),dt('end',L('Fin de la saison régulière','Regular season end')),dt('deadline',L('Date limite des échanges','Trade deadline')),dt('keeper',L('Date limite des keepers','Keeper deadline')));})(),
    ready?null:h('p',{class:'mute',style:'font-size:12px'},L('Disponible quand les données de la nouvelle saison de la LNH seront chargées sur le site (données actuelles : '+(S.meta.season||'?')+').','Available once the new NHL season data is loaded on the site (current data: '+(S.meta.season||'?')+').')),
    h('div',{class:'row'},
      h('button',{class:'btn '+(step?'red':'sec'),disabled:busy||!ready,onclick:function(){
        if(step===0){armed='ns1';toast(L('Confirmation 1/2 : clique encore pour continuer.','Confirmation 1/2: click again to continue.'));render();return;}
        if(step===1){armed='ns2';toast(L('Confirmation 2/2 : dernière chance, ça remet tous les points à zéro.','Confirmation 2/2: last chance, this resets all points to zero.'));render();return;}
        var dt=nsDefaults();if(!nsValid(dt)){toast(L('Vérifie les dates (la fin doit être après le début).','Check the dates (end must be after start).'),true);armed=null;render();return;}
        act(function(){return exportBackup().then(function(){return startSeason(nl,dt);}).then(function(){NSD={};});},L('Nouvelle saison '+nl+' démarrée.','New season '+nl+' started.'));
      }},step===0?L('Démarrer la saison '+nl,'Start season '+nl):step===1?L('Confirmer (1/2)','Confirm (1/2)'):L('Confirmer définitivement (2/2)','Confirm for good (2/2)')),
      step?h('button',{class:'btn sec',onclick:function(){armed=null;render();}},L('Annuler','Cancel')):null));
}
function vArchive(i){
  var se=(S.archive.seasons||[])[i];if(!se)return h('div',{class:'empty'},'Saison introuvable.');
  var lead=se.rows.length?se.rows[0].pts:0;
  return h('div',{class:'card'},h('h2',null,L('Saison ','Season ')+se.label+L(' · Classement final',' · Final standings')),
    h('div',{class:'scroll'},h('table',null,
      h('thead',null,h('tr',null,h('th',{class:'n'},'#'),h('th',null,L('Équipe','Team')),h('th',{class:'ctr'},L('Pts total','Total PTS')),h('th',{class:'n'},L('Pts A','F PTS')),h('th',{class:'n'},L('Pts D','D PTS')),h('th',{class:'n'},L('Pts G','G PTS')),h('th',{class:'n'},L('MJ','GP')))),
      h('tbody',null,se.rows.map(function(r,k){var d=lead-r.pts;
        return h('tr',null,h('td',{class:'n'},k+1),h('td',null,h('strong',null,r.n),r.m?h('span',{class:'mute',style:'margin-left:8px;font-size:12px'},r.m):null),
          h('td',{class:'ctr'},h('strong',null,r1(r.pts)),d>=0.05?h('span',{class:'bad',style:'margin-left:6px;font-size:12px'},'(−'+r1(d)+')'):null),
          h('td',{class:'n'},r1(r.F)),h('td',{class:'n'},r1(r.D)),h('td',{class:'n'},r1(r.G)),h('td',{class:'n'},inf.format(r.gp)));})))),
    h('p',null,h('button',{type:'button',onclick:function(){ui.season='cur';render();}},L('← Retour à la saison actuelle','← Back to the current season'))));
}
var ADJSAL=[['seth-jones',7],['tomas-hertl',6.75],['erik-karlsson',10]];
function adjSalCard(){
  var y=seasonLabel(),ret=[];
  S.teams.forEach(function(_,tid){rtOf(tid).o.forEach(function(e){if(e.y===y)ret.push({tid:tid,e:e});});});
  var rows=ADJSAL.map(function(a){var p=S.catalog.get(a[0]);return p?{p:p,cw:a[1]}:null;}).filter(Boolean);
  rows.sort(function(x,y2){return x.p.n.localeCompare(y2.p.n);});
  ret.sort(function(x,y2){return tname(x.tid).localeCompare(tname(y2.tid))||pname(x.e.p).localeCompare(pname(y2.e.p));});
  return h('div',{class:'card'},h('h2',null,L('Salaires retenus et salaires ajustés','Retained salaries and adjusted salaries')),
    h('h3',null,L('Salaires retenus (cette saison)','Retained salaries (this season)')),
    ret.length?h('div',{class:'scroll'},h('table',null,
      h('thead',null,h('tr',null,h('th',null,L('Joueur','Player')),h('th',null,L('Équipe qui retient','Retaining team')),h('th',null,L('Équipe actuelle','Current team')),h('th',{class:'n'},L('Salaire retenu','Retained')),h('th',{class:'n'},L('Salaire du pool','Pool salary')))),
      h('tbody',null,ret.map(function(r){var p=S.catalog.get(r.e.p),o=OWN.get(r.e.p);
        return h('tr',null,h('td',null,pname(r.e.p),p?h('span',{class:'mute',style:'margin-left:6px;font-size:12px'},p.t):null),h('td',null,tname(r.tid)),h('td',null,o?tname(o):'—'),h('td',{class:'n'},money(r.e.a)),h('td',{class:'n'},p?money(p.s):'—'));}))))
      :h('div',{class:'mute'},L('Aucune retenue cette saison.','No retained salary this season.')),
    h('h3',{style:'margin-top:14px'},L('Salaires ajustés (échanges salariaux)','Adjusted salaries (salary swaps)')),
    rows.length?h('div',{class:'scroll'},h('table',null,
      h('thead',null,h('tr',null,h('th',null,L('Joueur','Player')),h('th',null,L('Équipe du pool','Pool team')),h('th',{class:'n'},L('Salaire du pool','Pool salary')),h('th',{class:'n'},L('Cap hit LNH','NHL cap hit')),h('th',{class:'n'},L('Écart','Diff.')))),
      h('tbody',null,rows.map(function(r){var o=OWN.get(r.p.id),d=r.p.s-r.cw;
        return h('tr',null,h('td',null,r.p.n,h('span',{class:'mute',style:'margin-left:6px;font-size:12px'},r.p.t)),h('td',null,o?tname(o):'—'),h('td',{class:'n'},money(r.p.s)),h('td',{class:'n'},money(r.cw)),h('td',{class:'n '+(d<0?'bad':'')},(d>0?'+':d<0?'−':'')+money(Math.abs(d))));}))))
      :h('div',{class:'mute'},L('Aucun salaire ajusté.','No adjusted salary.')));
}
function releaseCard(){
  var gaps=keeperGaps(),done=S.cfg.keeperReleased===S.cfg.keeperDeadline,past=Date.now()>Date.parse(S.cfg.keeperDeadline);
  var d=(S.cfg.keeperDeadline||'').slice(0,10),inp=h('input',{type:'date',value:d,style:'width:160px'});
  return h('div',{class:'card'},h('h2',null,'Keepers : date limite et libération'),
    h('div',{class:'row'},h('label',null,'Date limite des keepers',inp),
      h('button',{class:'btn',disabled:busy,onclick:function(){
        if(!/^\d{4}-\d{2}-\d{2}$/.test(inp.value)){toast('Date invalide.',true);return;}
        act(function(){return db.doc('config/main').set(Object.assign({},S.cfg,{keeperDeadline:inp.value+'T23:59:00'+torOff(inp.value),keeperReleased:null}));},'Date limite enregistrée.');
      }},'Enregistrer')),
    h('p',{class:'mute',style:'font-size:13px'},'Après cette date (à 23 h 59, heure de Toronto), les joueurs non gardés sont libérés automatiquement la prochaine fois que tu ouvres le site connecté. La libération attend que chaque équipe ait ses '+keepN()+' keepers : complète-les au besoin.'),
    gaps.length?h('p',{class:'bad',style:'font-size:13px'},'Keepers incomplets : '+gaps.map(function(g){return tname(g.id)+' ('+g.n+'/'+keepN()+')';}).join(', ')+'.'):h('p',{class:'ok',style:'font-size:13px'},'Toutes les équipes ont leurs '+keepN()+' keepers.'),
    done?h('p',{class:'ok',style:'font-size:13px'},'Libération effectuée'+(S.cfg.keeperReleasedAt?' le '+new Date(S.cfg.keeperReleasedAt).toLocaleString(loc()):'')+'.'):h('p',{class:'mute',style:'font-size:13px'},past?'La date est passée : libération en attente.':'Libération prévue le '+keeperDeadlineLabel()+'.'),
    h('button',{class:'btn sec sm',disabled:busy||relBusy,onclick:function(){
      var n=0;S.teams.forEach(function(_,id){if(!S.rx.has(id))return;var r=rxd(id),k=keepersOf(id).filter(function(i){return r.ids.indexOf(i)>=0;});n+=r.ids.length-k.length;});
      if(!window.confirm('Confirmation 1 sur 2\n\nLibérer maintenant '+n+' joueur'+(n>1?'s':'')+' non gardé'+(n>1?'s':'')+' (toutes équipes)'+(gaps.length?', même pour les équipes aux keepers incomplets ('+gaps.map(function(g){return tname(g.id);}).join(', ')+')':'')+' ?'))return;
      if(!window.confirm('Confirmation 2 sur 2 — DERNIÈRE ÉTAPE\n\nTous les joueurs non gardés ('+n+') seront retirés des équipes et redeviendront libres. Cette action ne se défait pas.\n\nLibérer vraiment ?'))return;
      relBusy=true;act(function(){return releaseNonKeepers();},'Joueurs non gardés libérés.');setTimeout(function(){relBusy=false;},30000);
    }},'Libérer les non-gardés maintenant'));
}
function keeperLocked(){return !me.admin&&S.cfg.keeperDeadline&&Date.now()>Date.parse(S.cfg.keeperDeadline);}
function keeperDeadlineLabel(){return new Date(S.cfg.keeperDeadline).toLocaleDateString(loc(),{dateStyle:'long'});}
function toggleKeeper(tid,id,on){
  act(function(){
    if(keeperLocked())throw new Error(tr('La date limite des keepers est passée.'));
    var cur=keepersOf(tid);
    if(on&&cur.indexOf(id)<0&&cur.length>=keepN())throw new Error(tr('Maximum de keepers atteint : ')+keepN()+tr('. Décoche un joueur d\'abord.'));
    var nl=on?cur.filter(function(i){return i!==id;}).concat([id]):cur.filter(function(i){return i!==id;});
    return db.doc('teams/'+tid).update({keepers:nl});
  },on?'Keeper ajouté.':'Keeper retiré.');
}
/* verrouillage : l'alignement de la semaine est verrouillé dès le premier match de la semaine (heure donnée par le calendrier LNH, mise à jour par le robot) */
function lockAt(w){
  if(S.locks&&S.locks[w]){var t=Date.parse(S.locks[w]);if(!isNaN(t))return t;}
  var d=new Date(w+'T12:00:00Z'),z='-05:00';
  try{var n=new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',timeZoneName:'short'}).format(d);if(/EDT/.test(n))z='-04:00';}catch(e){}
  return Date.parse(w+'T19:00:00'+z);
}
function lineupLocked(){return !me.admin&&Date.now()>=lockAt(wkNow());}
function lockLabel(){return new Date(lockAt(wkNow())).toLocaleString(loc(),{weekday:'long',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});}
var lastLoad=0;
function loadCatalog(){
  lastLoad=Date.now();
  if(!HIST)loadHist();
  if(!WKS)loadWeeks();
  fetchData('players.json').then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(d){
    var m=new Map();S.hist=d.hist||{};S.sched=d.sched||{};S.upd=String(d.updated||'').slice(0,10);
    var dates=Object.keys(S.hist).sort();
    function dminus(n){var t=new Date(S.upd+'T12:00:00Z');t.setUTCDate(t.getUTCDate()-n);return t.toISOString().slice(0,10);}
    (d.players||[]).forEach(function(p,i){
      m.set(p.id,p);
      [7,14,30].forEach(function(n){
        p['w'+n]=null;p['wd'+n]=null;if(!S.upd||!dates.length)return;
        var tg=dminus(n),use=null;dates.forEach(function(x){if(x<=tg)use=x;});if(!use)use=dates[0];
        var arr=S.hist[use],v=arr?arr[i]:null;if(v==null||use>=S.upd)return;
        p['w'+n]=Math.max(0,Math.round((p.pts-v)*10)/10);
        p['wd'+n]=Math.round((Date.parse(S.upd)-Date.parse(use))/86400000);
      });
      p.pw=null;
      (function(){var ws=wkNow(),u2=null;dates.forEach(function(x){if(x<=ws)u2=x;});
        if(!u2||(Date.parse(ws)-Date.parse(u2))/86400000>1)return;
        var a2=S.hist[u2],v2=a2?a2[i]:null;if(v2!=null)p.pw=Math.max(0,Math.round((p.pts-v2)*10)/10);})();
    });
    S.locks=d.locks||{};S.games=d.games||[];S.catalog=m;S.meta={updated:d.updated||'',season:d.season||'',sc:d.scoring||(d.otWin!=null?{otWin:+d.otWin}:null)};applyOv();sched();
  }).catch(function(){loadErr='Impossible de charger la liste des joueurs.';sched();});
}
var WKS=null;
function loadBases(){
  var now=ymd(new Date()),ws=WEEKS.filter(function(w){return w>='2026-11-30'&&w<=now;});
  return Promise.all(ws.map(function(w){return db.doc('picks/wk_'+w).get().then(function(d){if(d.exists){var x=d.data()||{};if(x.pts)WB[w]=x.pts;}}).catch(function(){throw 0;});}))
    .then(function(){WBok=true;sched();}).catch(function(){});
}
function torOff(w){var d=new Date(w+'T12:00:00Z'),z='-05:00';try{var n=new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',timeZoneName:'short'}).format(d);if(/EDT/.test(n))z='-04:00';}catch(e){}return z;}
var wbBusy=false;
/* enregistre automatiquement les points de départ de chaque nouvelle semaine (lundi 6 h, heure de Toronto) : sert à calculer l'historique par semaine */
function captureBase(){
  if(wbBusy||!WBok||!me.canWrite||!S.catalog.size||!S.rx.size||!S.teams.size||!S.meta.updated)return;
  var cur=wkNow();if(cur<'2026-12-07'||WB[cur])return;
  var t0=Date.parse(cur+'T06:00:00'+torOff(cur));
  if(Date.now()<t0||Date.parse(S.meta.updated)<t0)return;
  var pts={};S.teams.forEach(function(_,id){if(S.rx.has(id))pts[id]=Math.round(teamStat(id).pts*10)/10;});
  if(!Object.keys(pts).length)return;
  wbBusy=true;
  db.doc('picks/wk_'+cur).get().then(function(d){
    if(d.exists){var x=d.data()||{};if(x.pts)WB[cur]=x.pts;return;}
    return db.doc('picks/wk_'+cur).set({w:cur,pts:pts,at:new Date().toISOString()}).then(function(){WB[cur]=pts;});
  }).catch(function(){}).then(function(){wbBusy=false;sched();});
}
function loadWeeks(){loadBases();fetch('weeks.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){WKS=d;sched();}).catch(function(){});}
function loadHist(){fetch('history.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){HIST=d;sched();}).catch(function(){});}
function logTx(kind,tid,text,extra){if(kind==='lineup')return Promise.resolve();return db.collection('log').add(Object.assign({kind:kind,tid:tid,text:text,at:new Date().toISOString()},extra||{})).catch(function(){});}
function sub(ref,fn){
  var timer=setTimeout(function(){loadErr='Connexion lente : les données peuvent ne pas être à jour.';sched();},10000);
  ref.onSnapshot(function(s){clearTimeout(timer);if(loadErr.indexOf('Connexion')===0)loadErr='';fn(s);sched();},function(e){clearTimeout(timer);loadErr='Impossible de lire les données ('+errMsg(e)+').';sched();});
}
async function init(){
  var t=location.hash.slice(1);if(TABS.some(function(x){return x[0]===t;}))ui.tab=t;
  if(!window.claude||!window.claude.use){document.getElementById('view').textContent='Configuration Firebase manquante : remplis le fichier firebase-config.js (voir LISEZMOI.md).';return;}
  await window.POOL_AUTH.ready;
  var ab=document.getElementById('auth');ab.textContent=window.POOL_AUTH.signedIn?(window.POOL_AUTH.name||'Déconnexion')+' ✕':(LANG==='en'?'Sign in':'Connexion');ab.title=window.POOL_AUTH.signedIn?(LANG==='en'?'Sign out':'Se déconnecter'):(LANG==='en'?'Sign in':'Se connecter');ab.onclick=function(){if(window.POOL_AUTH.signedIn)window.POOL_AUTH.signOut();else window.POOL_AUTH.signIn();};
  db=await window.claude.use('db');
  var user=await window.claude.use('user');
  if(!db||!user){document.getElementById('view').replaceChildren(h('div',{class:'card empty'},'Connecte-toi à Claude avec le compte invité au pool pour voir cette page.'));return;}
  me.id=await user.id();
  if(!me.id){document.getElementById('view').replaceChildren(h('div',{class:'card empty'},'Impossible d\'identifier ton compte.'));return;}
  me.tid=safeId(me.id);
  me.admin=!!((await user.canEdit())||(await user.isOwner()));
  var w=await user.can('data.write'); me.canWrite=w!==false;
  sub(db.doc('config/main'),function(s){S.cfg=Object.assign({},DEF,s.exists?s.data():{});if(S.cfg.deadline==='2027-03-01T23:59:00-05:00')S.cfg.deadline=DEF.deadline;if(!buildWeeks(S.cfg.seasonStart,S.cfg.seasonEnd))buildWeeks(DEF.seasonStart,DEF.seasonEnd);});
  sub(db.doc('config/commissaires'),function(s2){S.commis=s2.exists&&Array.isArray(s2.data().emails)?s2.data().emails.map(function(x){return String(x).toLowerCase();}):[];});
  loadCatalog();
  /* rafraîchissement automatique : points et blessures toutes les 3 minutes (onglet visible) et au retour sur l'onglet */
  setInterval(function(){if(!document.hidden)loadCatalog();},3*60*1000);
  setInterval(liveTick,15000);
  pollLiveFlag();setInterval(pollLiveFlag,90000);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-lastLoad>60*1000)loadCatalog();});
  /* tous les échanges, sans limite de 80 lignes : sert à l'historique des fiches joueurs */
  sub(db.collection('log').where('kind','in',['trade','tradeundo']),function(s){S.txlog=s.docs.map(function(d){var x=d.data();x.id=d.id;return x;});});
  sub(db.collection('log').orderBy('at','desc').limit(80),function(s){S.log=s.docs.map(function(d){var x=d.data();x.id=d.id;return x;}).filter(function(e){return e.kind!=='lineup'&&e.kind!=='test';});});
  sub(db.collection('teams'),function(s){TEAMS_LOADED=true;S.teams=new Map();s.docs.forEach(function(d){S.teams.set(d.id,d.data());});});
  sub(db.collection('rosters'),function(s){S.rosters=new Map();S.rx=new Map();s.docs.forEach(function(d){var x=d.data()||{};S.rosters.set(d.id,x.ids||[]);S.rx.set(d.id,x);});});
  sub(db.collection('draft'),function(s){S.draft={};s.docs.forEach(function(d){S.draft[d.id]=d.data();});});
  var seeded=false;
  sub(db.doc('picks/main'),function(s){
    S.picks=Object.assign({o:{},n:{}},s.exists?s.data():{});
    if(!s.exists&&me.admin&&!seeded){seeded=true;fetch('teams_import.json',{cache:'no-cache'}).then(function(r){return r.json();}).then(function(d){return db.doc('picks/main').set({o:d.picks,n:d.names});}).catch(function(){seeded=false;});}
  });
  sub(db.doc('config/season_data'),function(s){S.sd=s.exists?s.data():{};applyOv();});
  sub(db.doc('config/archive'),function(s){var d=s.exists?s.data():{};S.archive={seasons:d.seasons||[]};});
  sub(db.doc('overrides/main'),function(s){var d=s.exists?s.data():{};S.ov={cap:d.cap||{},sal:d.sal||{},col:d.col||{}};applyOv();});
  sub(db.collection('trades'),function(s){TRADES_LOADED=true;S.trades=s.docs.map(function(d){return Object.assign({id:d.id},d.data());}).sort(function(a,b){return String(b.created).localeCompare(String(a.created));});});
  render();
}
init().catch(function(e){document.getElementById('view').textContent='Erreur de démarrage : '+errMsg(e);});
