'use strict';
/* ---------- nouvelle saison : import CSV (salaires + projections), archive, remise à zéro ---------- */
var CSVCOLS=[['name',['nom','name','joueur','player']],['team',['equipe','team','eq']],['pos',['position','pos']],['sal',['salaire','salary','caphit','cap']],['g',['butsproj','buts','but','goals','g']],['a',['passesproj','passes','passe','assists','a']],['gp',['matchsproj','matchs','mj','gp']],['ppg',['ptsparmatchproj','ptsmatch','ptsmj','ppg']]];
var IMP={res:null,lab:''};
function csvParse(t){
  t=String(t).replace(/^﻿/,'');var first=t.split(/\r?\n/)[0]||'';var sep=first.split(';').length>first.split(',').length?';':',';
  var rows=[],row=[],cur='',q=false;
  function endRow(){row.push(cur);cur='';if(row.some(function(x){return String(x).trim();}))rows.push(row);row=[];}
  for(var i=0;i<t.length;i++){var c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}
    else if(c==='"')q=true;
    else if(c===sep){row.push(cur);cur='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;endRow();}
    else cur+=c;}
  if(cur||row.length)endRow();
  return rows;
}
function csvNum(x){x=String(x==null?'':x).replace(/[\s$]/g,'').replace(',','.');if(!x)return null;var v=parseFloat(x);return isFinite(v)?v:null;}
function csvAnalyse(text){
  var rows=csvParse(text);if(rows.length<2)return {err:L('Fichier vide ou illisible.','Empty or unreadable file.')};
  var hd=rows[0].map(function(x){return String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z]/g,'');});
  var col={};CSVCOLS.forEach(function(c){for(var i=0;i<hd.length;i++){if(c[1].indexOf(hd[i])>=0){col[c[0]]=i;break;}}});
  if(col.name==null)return {err:L('Colonne « nom » introuvable (première ligne = en-têtes).','"nom" column not found (first row = headers).')};
  var by={};S.catalog.forEach(function(p){(by[slug(p.n)]=by[slug(p.n)]||[]).push(p);});
  var sal={},proj={},bad=[],nSal=0,nProj=0,n=0;
  rows.slice(1).forEach(function(r){
    var nm=String(r[col.name]||'').trim();if(!nm)return;n++;
    var c=by[slug(nm)]||[];
    var tm=col.team!=null?nab(String(r[col.team]||'').trim().toUpperCase()):'',ps=col.pos!=null?String(r[col.pos]||'').trim().toUpperCase():'';
    if(c.length>1&&tm){var f=c.filter(function(p){return p.t===tm;});if(f.length)c=f;}
    if(c.length>1&&ps){var f2=c.filter(function(p){return (p.pos==='D')===(ps[0]==='D')&&(p.pos==='G')===(ps[0]==='G');});if(f2.length)c=f2;}
    if(c.length!==1){bad.push(nm+(c.length>1?' (?)':''));return;}
    var p=c[0],sv=col.sal!=null?csvNum(r[col.sal]):null;
    if(sv!=null){if(sv>=1000)sv=sv/1e6;sal[p.id]=Math.round(sv*1e6)/1e6;nSal++;}
    var g=col.g!=null?csvNum(r[col.g]):null,a=col.a!=null?csvNum(r[col.a]):null,gp=col.gp!=null?csvNum(r[col.gp]):null,pp=col.ppg!=null?csvNum(r[col.ppg]):null;
    if(g!=null||a!=null||gp!=null||pp!=null){if(pp==null&&gp>0&&(g!=null||a!=null))pp=((g||0)+(a||0))/gp;proj[p.id]=[g,a,gp,pp==null?null:Math.round(pp*1000)/1000];nProj++;}
  });
  return {sal:sal,proj:proj,nSal:nSal,nProj:nProj,bad:bad,n:n};
}
function projOf(p){var r=S.sd&&S.sd.proj&&S.sd.proj[p.id];if(r)return {g:r[0],a:r[1],gp:r[2],ppg:r[3]};
  var q=projShown()&&S.proj.p[slug(p.n)];if(!q)return null; /* projections ESPN (robot) quand aucun import CSV ne les remplace */
  var pp=projPts(p);return {g:q.pos==='G'?null:q.g,a:q.pos==='G'?null:q.a,gp:q.gp,ppg:q.gp?Math.round(pp/q.gp*1000)/1000:null};}
/* les projections ne s'affichent que jusqu'au début de la saison */
function projActive(){
  if(projShown())return true;
  if(!S.sd||!S.sd.proj||!Object.keys(S.sd.proj).length)return false;
  if(S.meta.season!==S.sd.label)return true;
  var gp=0;S.catalog.forEach(function(p){gp+=p.gp||0;});return gp===0;
}
function projTxt(p){var r=projOf(p);if(!r)return '';return L('proj. ','proj. ')+(r.g==null?'–':fmt(r.g))+L(' B ',' G ')+(r.a==null?'–':fmt(r.a))+' A · '+(r.gp==null?'–':fmt(r.gp))+' '+L('MJ','GP');}
function projHead(){return [h('th',{class:'n',title:L('Buts projetés','Projected goals')},L('B proj.','G proj.')),h('th',{class:'n',title:L('Passes projetées','Projected assists')},'A proj.'),h('th',{class:'n',title:L('Matchs projetés','Projected games')},L('MJ proj.','GP proj.')),h('th',{class:'n',title:L('Points par match projetés','Projected points per game')},L('Pts/MJ proj.','PPG proj.'))];}
function projCells(p){var r=projOf(p);function c(v,d){return h('td',{class:'n'},v==null?'—':(d?(+v).toFixed(2):fmt(v)));}return r?[c(r.g),c(r.a),c(r.gp),c(r.ppg,1)]:[c(null),c(null),c(null),c(null)];}
function seasonLabel(){return S.cfg.season||'2026-27';}
function nextSeasonLabel(l){var m=/^(\d{4})-(\d{2})$/.exec(l||seasonLabel());return m?((+m[1]+1)+'-'+String((+m[1]+2)%100).padStart(2,'0')):'';}
function bumpYear(d){return d?String(d).replace(/^(\d{4})/,function(y){return String(+y+1);}):d;}
function csvDownload(name,text){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['﻿'+text],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},500);}
function exportCurrentCsv(){
  var arr=[];S.catalog.forEach(function(p){arr.push(p);});
  arr.sort(function(a,b){return String(a.t).localeCompare(String(b.t))||a.n.localeCompare(b.n);});
  var lines=['nom;equipe;position;salaire;buts_proj;passes_proj;matchs_proj;pts_par_match_proj'];
  arr.forEach(function(p){lines.push([p.n,p.t,p.pos,String(p.s).replace('.',','),'','','',''].join(';'));});
  csvDownload('joueurs-actuels.csv',lines.join('\r\n'));
}
function seasonImportCard(){
  var res=IMP.res,sd=S.sd||{};
  var lab=h('input',{type:'text',value:IMP.lab||nextSeasonLabel(),'data-live':'1',style:'width:100px',oninput:function(e){IMP.lab=e.target.value;}});
  var file=h('input',{type:'file',accept:'.csv,text/csv,text/plain',onchange:function(e){
    var f=e.target.files[0];if(!f)return;var fr=new FileReader();
    fr.onload=function(){IMP.res=csvAnalyse(fr.result);render();};fr.readAsText(f);}});
  var out=null;
  if(res){
    if(res.err)out=h('p',{class:'bad'},res.err);
    else out=h('div',null,
      h('p',null,L(res.n+' lignes lues · '+res.nSal+' salaires et '+res.nProj+' projections reconnus · '+res.bad.length+' joueur(s) non reconnu(s).',res.n+' rows read · '+res.nSal+' salaries and '+res.nProj+' projections matched · '+res.bad.length+' player(s) not recognized.')),
      res.bad.length?h('p',{class:'mute',style:'font-size:12px'},L('Non reconnus (ignorés) : ','Not recognized (ignored): ')+res.bad.slice(0,25).join(', ')+(res.bad.length>25?' …':'')):null,
      h('p',{class:'mute',style:'font-size:12px'},L('Les salaires importés remplacent immédiatement les salaires actuels (sauf ceux ajustés à la main dans « Paramètres »). À faire après la fin de la saison.','Imported salaries immediately replace the current ones (except those you adjusted by hand). Do this after the season is over.')),
      h('button',{class:'btn',disabled:busy||(!res.nSal&&!res.nProj),onclick:function(){
        var lb=lab.value.trim();if(!lb){toast(L('Indique le nom de la saison (ex. 2027-28).','Enter the season name (e.g. 2027-28).'),true);return;}
        act(function(){return db.doc('config/season_data').set({label:lb,at:new Date().toISOString(),sal:res.sal,proj:res.proj}).then(function(){IMP.res=null;return logTx('season','',L('Import CSV de la saison '+lb+' : '+res.nSal+' salaires, '+res.nProj+' projections.','CSV import for '+lb+': '+res.nSal+' salaries, '+res.nProj+' projections.'));});},L('Import enregistré.','Import saved.'));
      }},L('Enregistrer l\'import','Save import')));
  }
  return h('div',{class:'card'},h('h2',null,L('Importer la saison (CSV)','Import the season (CSV)')),
    h('p',{style:'margin:0 0 8px;font-size:14px'},L('Un seul fichier : salaires de la nouvelle saison et, au choix, buts / passes / matchs / pts par match projetés (utiles seulement jusqu\'au début de la saison).','One file: next season\'s salaries and, optionally, projected goals / assists / games / points per game (only shown until the season starts).')),
    h('div',{class:'row',style:'margin-bottom:8px'},
      h('a',{class:'btn sec',href:'gabarit-saison.csv',download:'gabarit-saison.csv'},L('Télécharger le gabarit','Download the template')),
      h('button',{class:'btn sec',onclick:exportCurrentCsv},L('Exporter la liste actuelle','Export the current list')),
      h('button',{class:'btn sec',disabled:busy,onclick:function(){
        fetch('salaires_capwages.csv?'+Date.now(),{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('absent');return r.text();}).then(function(t){
          IMP.res=csvAnalyse(t);return fetch('salaires_capwages.json?'+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});
        }).then(function(m){if(m&&m.saison)IMP.lab=m.saison;if(m)IMP.cw=m;toast(L('Relevé CapWages chargé : vérifie puis clique « Enregistrer l\'import ».','CapWages data loaded: check it, then click “Save import”.'));render();})
        .catch(function(){toast(L('Aucun relevé CapWages disponible pour l\'instant (il est pris le 15 juillet, août et septembre).','No CapWages data available yet (taken on July, August and September 15).'),true);});
      }},L('Charger le dernier relevé CapWages','Load the latest CapWages data'))),
    IMP.cw?h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},L('Relevé CapWages : saison '+IMP.cw.saison+', pris le '+String(IMP.cw.date).slice(0,10)+' · '+IMP.cw.avec_contrat+' joueurs avec contrat, '+IMP.cw.sans_contrat_0+' sans contrat (mis à 0 $, agents libres).','CapWages data: season '+IMP.cw.saison+', taken '+String(IMP.cw.date).slice(0,10)+' · '+IMP.cw.avec_contrat+' players with a contract, '+IMP.cw.sans_contrat_0+' without (set to $0, free agents).')):null,
    h('div',{class:'row',style:'margin-bottom:8px'},h('label',null,L('Nom de la saison','Season name'),lab),h('label',null,L('Fichier CSV','CSV file'),file)),
    out,
    sd.label?h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},L('Dernier import : saison '+sd.label+' ('+Object.keys(sd.sal||{}).length+' salaires, '+Object.keys(sd.proj||{}).length+' projections) le '+new Date(sd.at).toLocaleString(loc())+'.','Last import: season '+sd.label+' ('+Object.keys(sd.sal||{}).length+' salaries, '+Object.keys(sd.proj||{}).length+' projections) on '+new Date(sd.at).toLocaleString(loc())+'.')):null,
    sd.label?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){return db.doc('config/season_data').set({});},L('Import effacé (salaires d\'origine rétablis).','Import cleared (original salaries restored).'));}},L('Effacer l\'import','Clear import')):null);
}
function startSeason(newLabel,dt){
  var cur=seasonLabel(),prev=(S.archive&&S.archive.seasons)||[],rows=[];
  S.teams.forEach(function(t,id){var st=teamStat(id);
    var gp=Math.max(0,st.act.reduce(function(a,i){var p=S.catalog.get(i);return a+(p&&p.gp?p.gp:0);},0)+gpOffOf(id));
    rows.push({n:t.name,m:t.manager||'',pts:Math.round(st.pts*10)/10,F:Math.round(st.grp.F*10)/10,D:Math.round(st.grp.D*10)/10,G:Math.round(st.grp.G*10)/10,gp:gp});});
  rows.sort(function(a,b){return b.pts-a.pts;});
  var tasks=[function(){return db.doc('config/archive').set({seasons:prev.concat([{label:cur,at:new Date().toISOString(),rows:rows}])});}];
  S.teams.forEach(function(t,id){tasks.push(function(){var r=rxd(id),p0={};r.ids.forEach(function(i){p0[i]=0;});
    return db.doc('rosters/'+id).set({ids:r.ids,act:r.act,bank:0,bk:{F:0,D:0,G:0},p0:p0,cw:'',cn:0,dr:0,wk:'',plan:{},fx:1,f2:1});});});
  tasks.push(function(){var ys=pickYears(newLabel),o=Object.assign({},S.picks.o||{}),n=Object.assign({},S.picks.n||{}),prevY=pickYears(cur),R=dRounds(prevY[prevY.length-1])||dRounds(prevY[0]);
    S.teams.forEach(function(t,id){n[id]=t.name;ys.forEach(function(y){for(var r=1;r<=R;r++){var k='y'+y+'_r'+r+'_'+id;if(!(k in o))o[k]=id;}});});
    return db.doc('picks/main').set({o:o,n:n});});
  tasks.push(function(){return db.doc('config/main').set(Object.assign({},S.cfg,{season:newLabel,keeperReleased:null,keeperReleasedAt:null,deadline:dt.deadline+'T15:00:00'+torOff(dt.deadline),keeperDeadline:dt.keeper+'T23:59:00'+torOff(dt.keeper),seasonStart:dt.start,seasonEnd:dt.end}));});
  tasks.push(function(){return logTx('season','','Nouvelle saison '+newLabel+' : points remis à zéro, saison '+cur+' archivée.');});
  return tasks.reduce(function(p,t){return p.then(t);},Promise.resolve());
}

