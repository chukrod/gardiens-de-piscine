'use strict';
/* ---------- fiche joueur : statistiques de la saison, matchs de la semaine, 5 derniers matchs ---------- */
var GLD=null,GLL=false,CTD=null,CTL=false;
function loadCt(cb){if(CTD){cb();return;}if(CTL)return;CTL=true;fetch('contrats.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(d){CTD=d;CTL=false;cb();}).catch(function(){CTD={c:{}};CTL=false;cb();});}
function ctTxt(id){var c=CTD&&CTD.c&&CTD.c[id];if(!c)return null;return c[0];}
function mmss(sec){sec=Math.round(+sec||0);return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function loadGl(cb){
  if(GLD){cb();return;}if(GLL)return;GLL=true;
  fetchData('gamelog.json').then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(d){GLD=d;GLL=false;cb();}).catch(function(){GLD={p:{}};GLL=false;cb();});
}
/* pointage du pool : valeurs en vigueur cette saison (fixées par le robot au début de la saison, voir Bettman > Ligue > Pointage) */
var SCD={goal:1,assist:1,gGoal:1,gAssist:1,win:1.5,otWin:1,so:3,hat:0};
function SC(){var s=S.meta&&S.meta.sc;return s?Object.assign({},SCD,s):SCD;}
function otW(){return SC().otWin;} /* victoire en prolongation / tirs de barrage */
function skPts(g,a,hat){var c=SC();return (+g||0)*c.goal+(+a||0)*c.assist+(hat?c.hat:0);}
function gkPts(w,wo,so,g,a){var c=SC();return Math.max(0,(+w||0)-(+wo||0))*c.win+(+wo||0)*c.otWin+(+so||0)*c.so+(+g||0)*c.gGoal+(+a||0)*c.gAssist;}
function r2(x){return Math.round(x*100)/100;}
function pFPts(p,r){ /* points du pool pour un match */
  if(p.pos==='G')return r2(gkPts(r[3]==='W'||r[3]==='WO'?1:0,r[3]==='WO'?1:0,r[7],r[9],r[10]));
  return r2(skPts(r[3],r[4],r[3]>=3));
}
/* statistiques par mois (octobre, novembre, ...) : totaux calculés par le robot dans gamelog.json (clé « m ») */
function monthTable(p,isG,nid){
  var mo=GLD&&GLD.m&&GLD.m[String(nid)];
  if(!GLD)return h('p',{class:'mute'},L('Chargement…','Loading…'));
  if(!mo||!mo.length)return h('p',{class:'mute'},L('Aucun match cette saison.','No games this season.'));
  var lab=function(k){var t=new Date(k+'-15T12:00:00').toLocaleDateString(loc(),{month:'long'});return t.charAt(0).toUpperCase()+t.slice(1);};
  var pct=function(sa,ga){return sa?((sa-ga)/sa).toFixed(3).replace(/^0/,''):'—';};
  var pg=function(v,gp){return gp?(v/gp).toFixed(2):'—';};
  var hd,cells,tot;
  if(isG){
    hd=[L('Mois','Month'),L('MJ','GP'),L('V','W'),L('D','L'),L('DP','OTL'),L('TA','SA'),L('BC','GA'),'%',L('BL','SO'),L('Pts pool','Pool pts')];
    cells=function(r){return [r[1],r[2],r[3],r[4],r[5],r[6],pct(r[5],r[6]),r[7],r2(gkPts(r[2],r[9],r[7],r[10],r[11]))];};
    var T=mo.reduce(function(a,r){for(var i=1;i<12;i++)a[i]+=(r[i]||0);return a;},['',0,0,0,0,0,0,0,0,0,0,0]);
    tot=cells(T);
  }else{
    hd=[L('Mois','Month'),L('MJ','GP'),L('B','G'),'A','Pts','+/-',L('Tirs','SOG'),L('TOI moy.','Avg TOI'),L('TOI PP moy.','Avg PP TOI')];
    cells=function(r){var pp=r2(skPts(r[2],r[3],0)+(r[10]||0)*SC().hat);var av=function(v){return r[1]&&v!=null&&v>0?mmss(Math.round(v/r[1])):'—';};return [r[1],r[2],r[3],pp,(r[5]>0?'+':'')+r[5],r[6],av(r[9]),av(r[11])];};
    var U=mo.reduce(function(a,r){for(var i=1;i<12;i++)a[i]+=(r[i]||0);return a;},['',0,0,0,0,0,0,0,0,0,0,0]);
    tot=cells(U);
  }
  var ptsIdx=isG?8:3;
  var body=mo.map(function(r){var c=cells(r);return h('tr',null,h('td',null,lab(r[0])),c.map(function(x,i){return h('td',{class:'n'+(i===ptsIdx?' ptsc':'')},x);}));});
  var foot=h('tr',{class:'grp'},h('td',null,L('Saison','Season')),tot.map(function(x,i){return h('td',{class:'n'+(i===ptsIdx?' ptsc':'')},x);}));
  return h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,hd.map(function(x,i){return h('th',{class:i>0?'n':null},x);}))),h('tbody',null,body,foot)));
}
/* historique d'un joueur dans le pool : repêchage et échanges (tirés du repêchage et du journal, qui ne sont jamais effacés) */
function pHistory(id){
  var p=S.catalog.get(id),out=[],undone={};
  var TX=S.txlog||S.log;
  TX.forEach(function(e){if(e.undo)undone[e.undo]=1;});
  Object.keys(S.draft||{}).forEach(function(dk){
    var y=+dk.slice(1),sel=(S.draft[dk]||{}).sel||{};
    Object.keys(sel).forEach(function(k){
      var x=sel[k];if(!x||x.pid!==id)return;
      var m=/^y(\d+)_r(\d+)_(.+)$/.exec(k),n=null;
      try{dSlots(y).forEach(function(row){row.forEach(function(sl){if(sl.key===k)n=sl.n;});});}catch(e){}
      out.push({at:x.at||'',ico:'📝',main:L('Repêché en ','Drafted in ')+y+' · '+L('ronde ','round ')+(m?m[2]:'?')+(n?' · '+L('choix #','pick #')+n:'')+' — '+tname(x.tid),sub:m&&m[3]!==x.tid?L('Choix de ','Pick from ')+onm(m[3]):''});
    });
  });
  TX.forEach(function(e){
    if(e.kind!=='trade')return;
    var x=e.tr,from=null,to=null,txt=String(e.text||'').replace(/^Échange : /,'');
    if(x){
      if((x.give||[]).indexOf(id)>=0){from=tname(x.from);to=tname(x.to);}
      else if((x.get||[]).indexOf(id)>=0){from=tname(x.to);to=tname(x.from);}
    }else if(p){
      var m=/^(.+?) donne (.*) ⇄ (.+?) donne (.*)$/.exec(txt);
      if(m){if(m[2].indexOf(p.n)>=0){from=m[1];to=m[3];}else if(m[4].indexOf(p.n)>=0){from=m[3];to=m[1];}}
    }
    if(!from)return;
    var pc=x&&x.ret&&+x.ret[id]>0?' · '+L('salaire retenu ','salary retained ')+x.ret[id]+' %':'';
    out.push({at:e.at||'',ico:'🔁',main:L('Échangé : ','Traded: ')+from+' → '+to+pc+(undone[e.id]?' ('+L('annulé','cancelled')+')':''),sub:txt,dim:!!undone[e.id]});
  });
  return out.sort(function(a,b){return String(b.at).localeCompare(String(a.at));});
}
function historyBlock(id){
  var list=pHistory(id);
  if(!list.length)return h('p',{class:'mute'},L('Aucun repêchage ni échange pour ce joueur dans le pool.','No draft or trade for this player in the pool.'));
  var fd=function(d){return d?new Date(d).toLocaleDateString(loc(),{day:'numeric',month:'short',year:'numeric',timeZone:'America/Toronto'}):'';};
  return h('div',null,list.map(function(x){
    return h('div',{style:'padding:6px 0;border-top:1px solid var(--line);font-size:13px'+(x.dim?';opacity:.6':'')},
      h('div',null,x.ico+' ',h('span',{class:'mute'},fd(x.at)+' · '),h('b',null,x.main)),
      x.sub?h('div',{class:'mute',style:'font-size:11px;margin:2px 0 0 22px'},x.sub):null);}));
}
function openPlayer(id){
  var p=S.catalog.get(id);if(!p)return;
  var old=document.getElementById('pcard');if(old)old.remove();
  var isG=p.pos==='G',own=OWN.get(id),nid=p.nhl||NHLID[p.id];
  var ov=h('div',{id:'pcard',class:'popup',role:'dialog'});
  var prevOv=document.body.style.overflow;document.body.style.overflow='hidden';
  var close=function(){ov.remove();document.body.style.overflow=prevOv;document.removeEventListener('keydown',esc);};
  function esc(e){if(e.key==='Escape')close();}
  document.addEventListener('keydown',esc);
  ov.addEventListener('click',function(e){if(e.target===ov)close();});
  var box=h('div',{class:'popbox',style:'max-width:620px;max-height:90vh;overflow:auto;border-color:var(--line)'});
  ov.append(box);document.body.append(ov);
  function draw(){
    box.textContent='';
    var kp=[[L('MJ','GP'),fmt(p.gp)],[L('Buts','Goals'),fmt(p.g)],[L('Passes','Assists'),fmt(p.a)],[L('Pts pool','Pool pts'),inf.format(p.pts)],[L('Pts/MJ','Pts/GP'),ppg(p)],[L('Salaire','Salary'),money(p.s)+(p.est?' ~':'')]];
    var ct=ctTxt(p.id);if(CTD&&CTD.c&&Object.keys(CTD.c).length)kp.push(ct?[L('Signé jusqu\'en','Signed until'),ct+' '+String(CTD.c[p.id][1]).replace(/\s*\(.*$/,'')]:[L('Contrat','Contract'),L('Agent libre (FA)','Free agent (FA)')]);
    var ss=GLD&&GLD.s&&GLD.s[String(nid)];
    if(isG&&ss&&ss.w!=null){kp[1]=[L('Victoires','Wins'),ss.w];kp[2]=[L('Blanchissages','Shutouts'),ss.so];}
    if(!isG&&ss){kp.splice(4,0,[L('Tirs (par MJ)','SOG (per GP)'),ss.sog+' ('+(ss.gp?(ss.sog/ss.gp).toFixed(1):'—')+')'],[L('TOI PP / MJ','PP TOI / GP'),ss.ppt!=null?mmss(ss.ppt):'—'],[L('Pts PP','PP pts'),ss.ppp]);}
    if(window.matchMedia('(max-width:700px)').matches||window.matchMedia('(display-mode:standalone)').matches){
      var hide=[L('Tirs (par MJ)','SOG (per GP)'),L('Pts PP','PP pts')];
      kp=kp.filter(function(k){return hide.indexOf(k[0])<0;});
      var pgI=kp.map(function(k){return k[0];}).indexOf(L('Pts/MJ','Pts/GP')),plI=kp.map(function(k){return k[0];}).indexOf(L('Pts pool','Pool pts'));
      if(pgI>=0&&plI>=0&&pgI!==plI+1){var mv=kp.splice(pgI,1)[0];kp.splice(plI+1,0,mv);}
    }
    var rows=GLD&&GLD.p&&GLD.p[String(nid)];
    var tbl;
    if(!GLD)tbl=h('p',{class:'mute'},L('Chargement…','Loading…'));
    else if(!rows||!rows.length)tbl=h('p',{class:'mute'},L('Aucun match récent.','No recent games.'));
    else{
      var n=rows.length,sum=function(i){return rows.reduce(function(a,r){return a+(+r[i]||0);},0);};
      var fp=rows.reduce(function(a,r){return a+pFPts(p,r);},0);
      var hd=isG?[L('Date','Date'),L('Adv.','Opp.'),L('Déc.','Dec.'),L('TA','SA'),L('BC','GA'),'%',L('BL','SO'),'TOI',L('Pts','Pts')]:[L('Date','Date'),L('Adv.','Opp.'),L('B','G'),'A','Pts','+/-',L('Tirs','SOG'),'TOI',L('TOI PP','PP TOI')];
      var fmtD=function(d){return new Date(d+'T12:00:00').toLocaleDateString(loc(),{day:'numeric',month:'short'});};
      var opp=function(r){return (r[2]==='R'?'@ ':'vs ')+r[1];};
      var body=rows.map(function(r){return h('tr',null,h('td',null,fmtD(r[0])),h('td',null,opp(r)),
        isG?[h('td',null,r[3]==='WO'?L('V (prol.)','W (OT)'):(r[3]||'—')),h('td',{class:'n'},r[4]),h('td',{class:'n'},r[5]),h('td',{class:'n'},r[4]?(r[6]*1).toFixed(3).replace(/^0/,''):'—'),h('td',{class:'n'},r[7]),h('td',{class:'n'},r[8]),h('td',{class:'n ptsc'},pFPts(p,r))]
          :[h('td',{class:'n'},r[3]),h('td',{class:'n'},r[4]),h('td',{class:'n ptsc'},r[5]),h('td',{class:'n'},(r[6]>0?'+':'')+r[6]),h('td',{class:'n'},r[7]),h('td',{class:'n'},r[8]),h('td',{class:'n'},r[10]!=null?mmss(r[10]):'—')]);});
      var tot=isG?h('tr',{class:'grp'},h('td',{colspan:3},L(n+' derniers matchs',n+' last games')),h('td',{class:'n'},sum(4)),h('td',{class:'n'},sum(5)),h('td',{class:'n'},sum(4)?((sum(4)-sum(5))/sum(4)).toFixed(3).replace(/^0/,''):'—'),h('td',{class:'n'},sum(7)),h('td'),h('td',{class:'n ptsc'},Math.round(fp*10)/10))
        :h('tr',{class:'grp'},h('td',{colspan:2},L(n+' derniers matchs',n+' last games')),h('td',{class:'n'},sum(3)),h('td',{class:'n'},sum(4)),h('td',{class:'n ptsc'},sum(5)),h('td',{class:'n'},(sum(6)>0?'+':'')+sum(6)),h('td',{class:'n'},sum(7)),h('td'),h('td',{class:'n'},rows.some(function(r){return r[10]!=null;})?mmss(sum(10)):'—'));
      tbl=h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,hd.map(function(x,i){return h('th',{class:i>1?'n':null},x);}))),h('tbody',null,body,tot)));
    }
    var wkMon=mondayOf(wkNow());
    box.append(
      h('div',{style:'display:flex;justify-content:space-between;align-items:flex-start;gap:10px'},
        h('div',null,h('h3',{style:'margin:0 0 4px;font-size:20px'},p.n),
          h('div',{class:'mute',style:'font-size:13px'},posBadge(p.pos),' ',p.t,' ',stBadge(p),p.si?h('span',{class:'mute',style:'margin-left:6px'},p.si):null)),
        h('button',{class:'btn sec sm',onclick:close,'aria-label':L('Fermer','Close')},'✕')),
      h('div',{style:'margin:8px 0 10px;font-size:14px'},own?h('span',null,L('Équipe du pool : ','Pool team: '),dot(own),tnl(own)):h('span',{class:'ok'},L('Joueur libre','Free agent'))),
      h('div',{class:'kpis',style:'margin-bottom:10px'},kp.map(function(k){return h('div',null,h('b',null,k[1]),h('span',null,k[0]));})),
      h('h4',{style:'margin:10px 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.4px'},L('Matchs de la semaine','Games this week')),
      h('div',null,gmHead(),h('br'),gmCells(p,wkMon)),
      h('h4',{style:'margin:12px 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.4px'},L('5 derniers matchs','Last 5 games')),
      tbl,
      h('h4',{style:'margin:12px 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.4px'},L('Par mois','By month')),
      monthTable(p,isG,nid),
      h('h4',{style:'margin:12px 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.4px'},L('Historique dans le pool','Pool history')),
      historyBlock(id),
      h('p',{class:'mute',style:'font-size:11px;margin:10px 0 0;text-align:right'},nid?h('a',{href:'https://www.nhl.com/player/'+nid,target:'_blank',rel:'noopener noreferrer',style:'color:inherit'},L('Profil complet sur NHL.com ↗','Full profile on NHL.com ↗')):null));
  }
  draw();
  if(!GLD)loadGl(function(){if(document.getElementById('pcard')===ov)draw();});
  if(!CTD)loadCt(function(){if(document.getElementById('pcard')===ov)draw();});
}
function shortName(n){var i=String(n||'').indexOf(' ');return i>0&&n.slice(0,i).indexOf('.')<0?n.charAt(0)+'. '+n.slice(i+1):n;}
function nameCell(p,id,short){return h('span',null,p?h('a',{href:'#',class:'plink',role:'button',title:short?p.n:tr('Fiche du joueur'),onclick:function(e){e.preventDefault();openPlayer(id);}},short?shortName(p.n):p.n):'Joueur retiré ('+id+')',stBadge(p),rkBadge(p));}
function vTeam(){
  if(perOn()&&!GLD)loadGl(render);
  var ids=[];S.teams.forEach(function(_,id){ids.push(id);});
  var tid=ui.team&&S.teams.has(ui.team)?ui.team:(S.teams.has(me.tid)?me.tid:ids[0]);
  if(!tid)return h('div',null,noTeamBanner(),h('div',{class:'card empty'},'Aucune équipe pour l\'instant.'));
  var t=S.teams.get(tid),st=teamStat(tid),canE0=canEditRoster(tid)&&rosterOpen();
  var cur=wkNow(),LHW=st.r.lh||{},wsel=(ui.week&&WEEKS.indexOf(ui.week)>=0&&(ui.week>=cur||LHW[ui.week]))?ui.week:defWeek(),past=wsel<cur,planMode=wsel!==cur&&!past;
  var lk=!planMode&&lineupLocked(),canE=canE0&&!lk;var lkAdm=!planMode&&me.admin&&Date.now()>=lockAt(wkNow());
  var A=planMode?effPlan(st.r,wsel):st.act;
  var cnt={F:0,D:0,G:0};A.forEach(function(i){cnt[grpOf(S.catalog.get(i))]++;});
  var salA=salOf(tid,A);
  var sel=h('select',{style:'font-weight:700;color:var(--ink)',onchange:function(e){ui.team=e.target.value;render();}},
    ids.map(function(id){return h('option',{value:id,selected:id===tid},S.teams.get(id).name+(id===me.tid?(LANG==='en'?' (me)':' (moi)'):''));}));
  var wsl=h('select',{style:'font-weight:700;color:var(--ink)',onchange:function(e){ui.week=e.target.value;render();}},
    WEEKS.filter(function(w){return w>=cur||LHW[w];}).map(function(w){return h('option',{value:w,selected:w===wsel},wkLabel(w)+(w===cur?(LANG==='en'?' (current)':' (en cours)'):(w<cur?(LANG==='en'?' (final)':' (terminée)'):'')));}));
  function setAct(id,on){
    if(on){var e0=listCheck(A,id,tid);if(e0){var pp=S.catalog.get(id);popup('Alignement illégal',e0+(/plafond/.test(e0)&&pp?' '+pp.n+' ('+money(pp.s)+') porterait ton salaire actif de '+money(salOf(tid,A))+' à '+money(salOf(tid,A.concat([id])))+'. Retire d\'abord un joueur actif ou choisis un joueur moins cher.':''));return;}}
    act(function(){
      var e=on?listCheck(A,id,tid):'';if(e)throw new Error(e);
      var nl=on?A.concat([id]):A.filter(function(i){return i!==id;});
      if(planMode){var plan=Object.assign({},st.r.plan);plan[wsel]=nl;return db.doc('rosters/'+tid).set(Object.assign({},S.rx.get(tid),{plan:plan}));}
      return db.doc('rosters/'+tid).set(pack(tid,st.ids,nl)).then(function(){return logTx('lineup',tid,tname(tid)+(on?' active ':' met au banc ')+pname(id));});
    },planMode?'Alignement de la semaine enregistré.':(on?'Joueur activé.':'Joueur au banc.'));
  }
  var RY=seasonLabel(),RIN=rtOf(tid).i.filter(function(x){return x.y===RY;}),ROUT=rtOf(tid).o.filter(function(x){return x.y===RY;});
  function retBy(id){var f=null;S.rx.forEach(function(r,k){((r.rt&&r.rt.o)||[]).forEach(function(e){if(e.p===id&&e.y===RY)f=k;});});return f;}
  function salRet(p,id){
    var e=RIN.filter(function(x){return x.p===id;})[0];
    if(!e||!p)return salCell(p);
    var pc=p.s>0?Math.round(e.a/p.s*100):0,by=retBy(id);
    return h('span',null,h('span',{class:'mute',style:'text-decoration:line-through;font-size:11px;margin-right:4px;white-space:nowrap'},money(p.s)),h('b',null,money(p.s-e.a)),
      h('div',{style:'font-size:10px;white-space:nowrap;color:var(--ac,var(--text-accent))',title:pc+' % '+L('retenu par ','retained by ')+(by?tname(by):'—')},pc+' % '+L('ret. ','ret. ')+(by?(logoOf(by)||tname(by)):'—')));
  }
  function sumNet(arr){var s=sumSal(arr);RIN.forEach(function(e){if(arr.indexOf(e.p)>=0)s-=e.a;});return s;}
  function retRows(){
    if(!ROUT.length)return [];
    var before=ui.lv==='g'?5:9;
    return [h('tr',{class:'grp'},h('td',{colspan:ui.lv==='g'?6:10},L('Salaires retenus (échanges)','Retained salaries (trades)')),h('td',{class:'n'},money(ROUT.reduce(function(s,e){return s+e.a;},0))),h('td'),h('td'))].concat(ROUT.map(function(e){
      return h('tr',{style:'opacity:.7;font-style:italic'},h('td',null,'🔒'),h('td',{colspan:before},L('Salaire retenu : ','Retained salary: ')+pname(e.p)+' ('+(e.t?tname(e.t):'—')+')'),h('td',{class:'n'},money(e.a)),h('td',{colspan:2}));}));
  }
  function rowFor(id,isAct){
    var p=S.catalog.get(id);
    return h('tr',null,h('td',null,posBadge(p&&p.pos)),h('td',null,nameCell(p,id,window.matchMedia&&window.matchMedia('(max-width:700px)').matches)),h('td',{class:'ctr'},canE0&&canE?h('button',{class:'btn xs '+(isAct?'yel':'grn'),disabled:busy,title:isAct?'':listCheck(A,id,tid),onclick:function(){setAct(id,!isAct);}},isAct?L('BANC','Bench'):L('JOUE','DRESS')):null),h('td',{class:'mute'},p?p.t:''),ui.lv==='g'?h('td',null,gmCells(p,mondayOf(wsel))):null,h('td',{class:'n ptsc',title:wdTitle(p)},p?inf.format(ptsOf(p)):'—'),
      ui.lv==='g'?null:[h('td',{class:'n'},ppgP(p)),h('td',{class:'n'},p?pStat(p).gp:''),h('td',{class:'n'},p?fmt(pStat(p).g):''),h('td',{class:'n'},p?fmt(pStat(p).a):''),ageTd(p)],h('td',{class:'n'},salRet(p,id)),
      h('td',{class:'ctr'},h('input',{type:'checkbox',class:'kp',checked:keepersOf(tid).indexOf(id)>=0,disabled:busy||!(canEditRoster(tid)&&!keeperLocked()),title:tr('Keeper : joueur gardé pour la saison prochaine'),onchange:function(e){toggleKeeper(tid,id,e.target.checked);}})),
      h('td',{class:'n'},canE0?[
        (!planMode&&(!lk||!isAct))?h('button',{class:'btn red sm',disabled:busy||deadlinePassed()||dropBlocked(tid),title:deadlinePassed()?tr('La date limite des transactions est passée.'):dropBlocked(tid)?'Plus de libérations ('+S.cfg.maxDrops+' max par saison).':'',onclick:function(){
          act(function(){if(deadlinePassed())throw new Error('La date limite des transactions est passée.');var cnt=(tid===me.tid&&!me.admin);if(dropBlocked(tid))throw new Error('Plus de libérations ('+S.cfg.maxDrops+' max par saison).');
            return db.doc('rosters/'+tid).set(pack(tid,st.ids.filter(function(i){return i!==id;}),st.act,false,undefined,cnt)).then(function(){return logTx('drop',tid,tname(tid)+' libère '+pname(id));});},'Joueur libéré.');
        }},'Libérer'):null]:''));
  }
  function byPts(a,b){var pa=S.catalog.get(a),pb=S.catalog.get(b);return (pb?ptsOf(pb):0)-(pa?ptsOf(pa):0);}
  function grp(label,arr,isAct,lim){
    if(!arr.length&&!lim)return [];
    var lb=lim?h('span',{class:arr.length!==lim?'bad':'',title:arr.length!==lim?L('Alignement incomplet','Incomplete lineup'):null},label+' ('+arr.length+'/'+lim+')',arr.length<lim?h('span',null,' ⚠'):null):label;
    return [h('tr',{class:'grp'},h('td',{colspan:ui.lv==='g'?5:4},lb),h('td',{class:'n ptsc'},inf.format(sumPts(arr))),ui.lv==='g'?null:[h('td',{colspan:5})],h('td',{class:'n'},money(sumNet(arr))),h('td'),h('td'))].concat(arr.slice().sort(byPts).map(function(i){return rowFor(i,isAct);}));
  }
  function ofG(arr,g){return arr.filter(function(i){return grpOf(S.catalog.get(i))===g;});}
  var bench=st.ids.filter(function(i){return A.indexOf(i)<0;});
  function head(){return h('thead',null,h('tr',null,h('th',{style:'width:56px'},'Pos'),h('th',null,'Joueur'),h('th',{style:'width:92px'}),h('th',{style:'width:56px'},'LNH'),ui.lv==='g'?h('th',{title:L('Matchs de la semaine (jour et adversaire)','Games this week (day and opponent)')},gmHead()):null,h('th',{class:'n ptsc',style:'width:64px'},ptsHead()),ui.lv==='g'?null:[h('th',{class:'n',style:'width:68px'},'Pts/MJ'),h('th',{class:'n',style:'width:52px'},'MJ'),h('th',{class:'n',style:'width:52px'},'B'),h('th',{class:'n',style:'width:52px'},'A'),ageTh()],h('th',{class:'n',style:'width:150px'},'Salaire'),h('th',{class:'ctr',style:'width:64px',title:tr('Joueur gardé pour la saison prochaine')},'Keeper'),h('th',{style:'width:84px'})));}
  var picks=pkOwned(tid);
  function pkCard(){
    var rows=pickYears().map(function(y){
      var mine=picks.filter(function(k){return k.indexOf('y'+y+'_')===0;});
      return h('div',{class:'pkgrp'},h('div',{class:'pkyr'},'Repêchage '+y+' ('+mine.length+')'),h('div',null,mine.length?mine.map(function(k){
        var m=/_r(\d+)_(.+)$/.exec(k);return h('span',{class:'pk'+(m[2]!==tid?' acq':''),title:pkLabel(k,true)},pkChip(k,tid));
      }):h('span',{class:'mute'},'Aucun choix')));
    });
    return h('div',{class:'card'},h('h2',null,'Choix de repêchage'),rows,h('p',{class:'mute',style:'font-size:12px;margin:0'},'Les choix reçus en échange sont surlignés. Ils s\'échangent dans l\'onglet Transactions.'));
  }
  function pastCard(){
    var H=LHW[wsel]||{a:[],p:{},x:{}},act=H.a||[],pp=H.p||{},xx=H.x||{};
    function row(id,v,note){var q=S.catalog.get(id);return h('tr',null,h('td',null,posBadge(q&&q.pos)),h('td',null,q?nameCell(q,id):pname(id),note?h('span',{class:'mute',style:'margin-left:6px;font-size:12px'},note):null),h('td',{class:'mute'},q?q.t:''),h('td',{class:'n'},fmt(v)));}
    function sec(label,arr,val){if(!arr.length)return [];var tot=arr.reduce(function(s,i){return s+(+val(i)||0);},0);
      return [h('tr',{class:'grp'},h('td',{colspan:3},label),h('td',{class:'n ptsc'},inf.format(Math.round(tot*10)/10)))].concat(arr.slice().sort(function(a,b){return (val(b)||0)-(val(a)||0);}).map(function(i){return row(i,val(i),val===xv?L('(échangé)','(traded)'):'');}));}
    function pv(i){return pp[i]==null?0:pp[i];}
    function xv(i){return xx[i];}
    var ben=Object.keys(pp).filter(function(i){return act.indexOf(i)<0;}),xs=Object.keys(xx);
    var total=act.reduce(function(s,i){return s+pv(i);},0)+xs.reduce(function(s,i){return s+(+xx[i]||0);},0);
    function g(arr,k){return arr.filter(function(i){return grpOf(S.catalog.get(i))===k;});}
    return h('div',{class:'card'},h('h2',null,L('Alignement — ','Lineup — ')+wkLabel(wsel)+' ('+L('terminée','final')+')'),
      h('div',{class:'row',style:'margin-bottom:8px'},h('label',{style:'font-size:12px;font-weight:700;color:var(--ink)'},'Semaine ',wsl),h('span',{class:'mute'},L('Lecture seule · points de l\'équipe cette semaine : ','Read-only · team points this week: ')+inf.format(Math.round(total*10)/10))),
      h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Pos'),h('th',null,'Joueur'),h('th',null,'LNH'),h('th',{class:'n'},'Pts'))),
        h('tbody',null,sec(L('Attaquants','Forwards'),g(act,'F'),pv),sec(L('Défenseurs','Defensemen'),g(act,'D'),pv),sec(L('Gardien','Goalie'),g(act,'G'),pv),sec(L('Joueurs échangés (points comptés cette semaine)','Traded players (points counted this week)'),xs,xv),sec(L('Banc','Bench'),ben,pv)))));
  }
  return h('div',null,noTeamBanner(),deadlineBanner(),
    h('div',{class:'card',style:'border-top:5px solid '+tcol(tid)},h('h2',{style:'display:flex;align-items:center;font-size:26px;text-transform:none;letter-spacing:.3px;color:var(--ink)'},dot(tid,true),h('select',{'aria-label':L('Voir une équipe','View a team'),style:'font-size:inherit;font-weight:inherit;letter-spacing:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:2px 8px;margin:0;min-width:0;max-width:100%;flex:1;cursor:pointer;text-overflow:ellipsis',onchange:function(e){ui.team=e.target.value;render();}},ids.map(function(id){return h('option',{value:id,selected:id===tid},S.teams.get(id).name+(id===me.tid?(LANG==='en'?' (me)':' (moi)'):''));}))),
      h('div',{class:'row',style:'justify-content:space-between'},
        h('div',{class:'kpis'},
          h('div',null,h('b',null,r1(st.pts)),h('span',null,'FPts')),
          h('div',null,h('b',null,money(st.sal)),h('span',null,'Salaire actif')),
          h('div',null,h('b',{class:capOf(tid)-st.sal<0?'bad':''},money(capOf(tid)-st.sal)),h('span',null,'Marge')),h('div',null,h('b',null,money(capOf(tid))+((S.ov.cap&&S.ov.cap[tid]!=null)?' ✎':'')),h('span',null,'Plafond')),
          h('div',null,h('b',{class:keepersOf(tid).length>keepN()?'bad':''},keepersOf(tid).length+'/'+keepN()),h('span',null,'Keepers')),
          h('div',null,h('b',null,Math.max(0,dropsLeft(tid))+'/'+S.cfg.maxDrops),h('span',null,'Libérations (saison)'))),
        null),
      bar(st.sal,capOf(tid)),
      h('div',{class:'mute'},'Gérant : '+(t.manager||(t.ownerId?'—':'équipe non réclamée')))),
    past?pastCard():h('div',{class:'card'},h('h2',null,planMode?'Alignement prévu — '+wkLabel(wsel):'Alignement actif'),
      h('div',{class:'row',style:'margin-bottom:8px'},h('label',{style:'font-size:12px;font-weight:700;color:var(--ink)'},'Semaine ',wsl),h('label',{style:'font-size:12px;font-weight:700;color:var(--ink)'},'Période ',perSel(true)),
        planMode?h('span',{class:'mute'},'Cet alignement s\'appliquera au début de la semaine (et aux suivantes sans plan). Actifs : '+A.length+'/15 · '+money(salA)+' / '+money(capOf(tid))):lkAdm?h('span',{class:'bad'},'🔒 '+L('Alignement verrouillé pour les gérants depuis ','Lineup locked for managers since ')+lockLabel()+L(' — tu peux quand même le modifier en tant que commissaire.',' — you can still edit it as commissioner.')):(lk&&canEditRoster(tid))?h('span',{class:'bad'},'🔒 '+tr('Alignement verrouillé depuis le début des matchs de la semaine')+' ('+lockLabel()+'). '+tr('Tu peux préparer les semaines suivantes.')):h('span',{class:'mute'},(!planMode&&canEditRoster(tid)?tr('Verrouillage : ')+lockLabel()+tr(' (premier match de la semaine). '):'')+tr('Modifications immédiates. Choisis une semaine à venir pour préparer ton alignement d\'avance.'))),
      lvToggle(),
      A.length?h('div',{class:'scroll'},h('table',{class:'lu'+(ui.lv==='g'?'':' lus')},head(),
        h('tbody',null,grp('Attaquants',ofG(A,'F'),true,LIM.F),grp('Défenseurs',ofG(A,'D'),true,LIM.D),grp('Gardien',ofG(A,'G'),true,LIM.G),retRows()))):h('div',{class:'empty'},'Aucun joueur actif.'),
      h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},'⭐ '+tr('Keepers : coche jusqu\'à ')+keepN()+tr(' joueurs à garder (actifs ou au banc). Date limite : ')+keeperDeadlineLabel()+'. '+tr('Les autres joueurs seront libérés avant le prochain repêchage.'))),
    past?null:h('div',{class:'card'},h('h2',null,'Banc'),
      bench.length?h('div',{class:'scroll'},h('table',{class:'lu'+(ui.lv==='g'?'':' lus')},head(),h('tbody',null,bench.sort(byPts).map(function(i){return rowFor(i,false);})))):h('div',{class:'empty'},'Banc vide.')),
    pkCard());
}
function filteredPlayers(){
  var q=slug(ui.q).replace(/-/g,''),arr=[];
  S.catalog.forEach(function(p){
    if(ui.pos&&grpOf(p)!==ui.pos)return;
    if(ui.nhl&&p.t!==ui.nhl)return;
    if(ui.rk==='1'&&!p.rk)return;
    if(ui.inj==='sain'&&p.st)return;
    if(ui.inj==='bless'&&!(p.st&&p.st!=='MIN'))return;
    if(ui.inj==='min'&&p.st!=='MIN')return;
    var own=OWN.has(p.id);
    if(ui.status==='libres'&&own)return;
    if(ui.status==='pris'&&!own)return;
    if(q&&slug(p.n).replace(/-/g,'').indexOf(q)<0)return;
    arr.push(p);
  });
  var k=ui.sort,dir=ui.sd==='asc'?-1:1;
  function pv(p){if(k==='gp')return pStat(p).gp;if(k==='g')return pStat(p).g;if(k==='a')return pStat(p).a;if(k==='ppg'){var pp=ppgP(p);return pp==='—'?0:+pp;}if(k==='sal')return p.s;if(k==='sal-asc')return -p.s;return ptsOf(p);}
  arr.sort(function(a,b){
    if(k==='nom')return dir*-1*a.n.localeCompare(b.n,'fr');
    return dir*(pv(b)-pv(a))||(b.pts-a.pts);
  });
  return arr;
}
function sth(label,key,cls){
  var on=ui.sort===key,arrow=on?(ui.sd==='asc'?' ▲':' ▼'):'';
  return h('th',{class:cls+' srt',title:tr('Cliquer pour trier (croissant / décroissant)')+((ui.per!=='all'&&!perStatsOn()&&['ppg','gp','g','a'].indexOf(key)>=0)?' · '+L('Statistique de toute la saison (seule la colonne Pts suit la période choisie)','Whole-season stat (only the Pts column follows the chosen period)'):''),onclick:function(){if(ui.sort===key)ui.sd=ui.sd==='asc'?'desc':'asc';else{ui.sort=key;ui.sd='desc';}ui.page=1;render();}},tr(label)+arrow,(ui.per!=='all'&&!perStatsOn()&&['ppg','gp','g','a'].indexOf(key)>=0)?[h('br'),h('small',{style:'font-weight:400;opacity:.7;font-size:10px'},L('saison','season'))]:null);
}
function addDialog(p){
  var st=teamStat(me.tid),lk=lineupLocked();
  var c=st.ids.filter(function(i){return !(lk&&st.act.indexOf(i)>=0);}).map(function(i){return S.catalog.get(i);}).filter(Boolean);
  c.sort(function(a,b){var x=st.act.indexOf(a.id)>=0?1:0,y=st.act.indexOf(b.id)>=0?1:0;return x-y||a.n.localeCompare(b.n);});
  var e0=addCheck(me.tid,p.id,true);if(e0){toast(e0,true);return;}
  if(!c.length){toast(L('Aucun joueur de ton alignement ne peut être libéré en ce moment.','None of your players can be released right now.'),true);return;}
  var sel=h('select',{style:'width:100%;margin:8px 0'},c.map(function(q){return h('option',{value:q.id},q.n+' ('+q.pos+', '+q.t+') — '+(st.act.indexOf(q.id)>=0?L('actif','active'):L('banc','bench')));}));
  var ov=h('div',{style:'position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px'});
  function close(){if(ov.parentNode)ov.parentNode.removeChild(ov);}
  var box=h('div',{class:'card',style:'max-width:420px;width:100%;padding:16px;overflow:visible'},
    h('h3',{style:'margin:0 0 6px'},L('Ajouter ','Add ')+p.n),
    h('p',{style:'margin:0;font-size:14px'},L('Un ajout se fait en échange d\'un joueur de ton alignement, qui sera libéré. Cela utilise une libération/réclamation ('+Math.max(0,dropsLeft(me.tid))+'/'+S.cfg.maxDrops+' restantes).','An add is a swap: one of your players is released in return. This uses one drop/claim ('+Math.max(0,dropsLeft(me.tid))+'/'+S.cfg.maxDrops+' left).')),
    h('label',{style:'font-size:13px;font-weight:700'},L('Joueur à libérer','Player to release')),sel,
    h('div',{class:'row',style:'justify-content:flex-end;gap:8px'},
      h('button',{class:'btn sec',onclick:close},L('Annuler','Cancel')),
      h('button',{class:'btn grn',onclick:function(){
        var did=sel.value;close();
        act(function(){
          var st2=teamStat(me.tid),e=addCheck(me.tid,p.id,true);if(e)throw new Error(e);
          if(st2.ids.indexOf(did)<0)throw new Error(L('Joueur introuvable dans ton alignement.','Player not found on your roster.'));
          if(lineupLocked()&&st2.act.indexOf(did)>=0)throw new Error(L('Alignement verrouillé : ce joueur actif ne peut pas être libéré.','Lineup locked: this active player cannot be released.'));
          var ids=st2.ids.filter(function(i){return i!==did;}).concat([p.id]),act2=st2.act.filter(function(i){return i!==did;});
          return db.doc('rosters/'+me.tid).set(pack(me.tid,ids,act2,true,undefined,true)).then(function(){return logTx('add',me.tid,tname(me.tid)+L(' ajoute ',' adds ')+p.n+L(' (au banc) et libère ',' (bench) and releases ')+pname(did),{ad:{add:p.id,drop:did}});});
        },p.n+L(' ajouté au banc, ',' added to the bench, ')+pname(did)+L(' libéré.',' released.'));
      }},L('Confirmer','Confirm'))));
  ov.append(box);document.body.append(ov);
}
function playersBody(host){
  host.textContent='';var pa=projActive();
  var PER=30,arr=filteredPlayers(),pages=Math.max(1,Math.ceil(arr.length/PER));if(!(ui.page>=1))ui.page=1;if(ui.page>pages)ui.page=pages;var shown=arr.slice((ui.page-1)*PER,ui.page*PER);
  var mine=S.teams.has(me.tid)&&me.canWrite;
  if(!S.catalog.size){host.append(h('div',{class:'empty'},'La liste des joueurs n\'est pas chargée.'));return;}
  var tb=shown.map(function(p){
    var own=OWN.get(p.id),why=mine&&!own?addCheck(me.tid,p.id,true):'';
    var btn='';
    if(!own&&mine)btn=h('button',{class:'btn sm grn',disabled:busy||!!why||!rosterOpen(),title:!rosterOpen()?'Les ajouts sont fermés.':why,onclick:function(){addDialog(p);}},'Ajouter');
    return h('tr',null,h('td',null,posBadge(p.pos)),h('td',null,nameCell(p,p.id)),h('td',{class:'mute'},p.t),ui.lv==='g'?h('td',null,gmCells(p,mondayOf(ui.sw||wkNow()))):null,h('td',{class:'n ptsc',title:wdTitle(p)},inf.format(ptsOf(p))),ui.lv==='g'?null:[h('td',{class:'n'},ppgP(p)),h('td',{class:'n'},pStat(p).gp),h('td',{class:'n'},fmt(pStat(p).g)),h('td',{class:'n'},fmt(pStat(p).a)),ageTd(p),pa?projCells(p):null],h('td',{class:'n'},salCell(p)),
      h('td',null,own?h('span',{class:own===me.tid?'ok':'mute'},dot(own),tnl(own,1)):h('span',{class:'ok'},'Libre')),h('td',null,btn));
  });
  function go2(n){ui.page=Math.min(pages,Math.max(1,n));playersBody(host);var c=host.getBoundingClientRect();window.scrollTo({top:window.scrollY+c.top-70,behavior:'smooth'});}
  var pager=pages>1?h('div',{style:'display:flex;align-items:center;justify-content:center;gap:10px;margin:12px 0 4px;flex-wrap:wrap'},
    h('button',{class:'btn sec sm',disabled:ui.page<=1,onclick:function(){go2(ui.page-1);}},'‹ '+L('Précédent','Previous')),
    h('span',{style:'font-size:13px;font-weight:700'},L('Page ','Page ')+ui.page+' / '+pages),
    h('button',{class:'btn sec sm',disabled:ui.page>=pages,onclick:function(){go2(ui.page+1);}},L('Suivant','Next')+' ›')):'';
  host.append(h('div',{style:'display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:6px'},h('span',{class:'mute',style:'font-size:13px'},arr.length+' joueur(s)'),lvToggle(true)),
    h('div',{class:'scroll'},h('table',null,
      h('thead',null,h('tr',null,h('th',null,'Pos'),h('th',null,'Joueur'),h('th',null,'LNH'),ui.lv==='g'?h('th',{title:L('Matchs de la semaine (jour et adversaire)','Games this week (day and opponent)')},gmHead()):null,sth(ptsHead(),'pts','n ptsc'),ui.lv==='g'?null:[sth('Pts/MJ','ppg','n'),sth('MJ','gp','n'),sth('B','g','n'),sth('A','a','n'),ageTh(),pa?projHead():null],h('th',{class:'n'},'Salaire'),h('th',null,'Pool'),h('th'))),
      h('tbody',null,tb))),
    pager);
}
function vPlayers(){
  if(perOn()&&!GLD)loadGl(render);
  var poss={},nhls={};
  S.catalog.forEach(function(p){if(p.pos)poss[p.pos]=1;if(p.t)nhls[p.t]=1;});
  var host=h('div');
  function opt(v,l,cur){return h('option',{value:v,selected:v===cur},l);}
  var search=h('input',{type:'search',placeholder:'Nom du joueur…',value:ui.q,'data-live':'1',oninput:function(e){ui.q=e.target.value;ui.page=1;playersBody(host);}});
  function sel(label,key,opts){
    return h('label',null,label,h('select',{onchange:function(e){ui[key]=e.target.value;if(key==='sort')ui.sd='desc';ui.page=1;render();}},opts));
  }
  playersBody(host);
  return h('div',null,noTeamBanner(),
    h('div',{class:'card'},h('h2',null,'Joueurs de la LNH'),
      !S.cfg.rosterOpen?h('div',{class:'banner'},'Les ajouts et libérations sont fermés par le commissaire.'):null,
      h('div',{class:'row',style:'margin-bottom:12px'},
        h('label',null,'Recherche',search),
        sel(L('Recrue','Rookie'),'rk',[opt('',L('Tous','All'),ui.rk||''),opt('1',L('Recrues seulement','Rookies only'),ui.rk||'')]),
        sel('Pool','status',[opt('libres','Libres',ui.status),opt('pris','Pris',ui.status),opt('tous','Tous',ui.status)]),
        sel('Position','pos',[opt('','Toutes',ui.pos),opt('F','F',ui.pos),opt('D','D',ui.pos),opt('G','G',ui.pos)]),
        sel('Équipe LNH','nhl',[opt('','Toutes',ui.nhl)].concat(Object.keys(nhls).sort().map(function(p){return opt(p,p,ui.nhl);}))),
        sel('Période','per',[opt('all','Saison',ui.per),opt('7','7 derniers jours',ui.per),opt('14','14 derniers jours',ui.per),opt('30','30 derniers jours',ui.per)].concat(projShown()?[opt('proj',L('Projection','Projection')+' '+S.proj.season,ui.per)]:[])),
        ui.lv==='g'&&Object.keys(S.sched||{}).length?sel(L('Matchs de la semaine du','Games for week of'),'sw',Object.keys(S.sched).sort().map(function(m){return opt(m,new Date(m+'T12:00:00').toLocaleDateString(loc(),{day:'numeric',month:'short'}),ui.sw||mondayOf(wkNow()));})):null
      ),
      host));
}
function ordFr(n){return LANG==='en'?n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th')):n+(n===1?'er':'e');}
function txPlayer(id,pc){var p=S.catalog.get(id);return h('div',{class:'txp'},p?h('a',{href:'#',class:'plink',role:'button',title:p.n,onclick:function(e){e.preventDefault();openPlayer(id);}},shortName(p.n)):pname(id),pc?h('span',{class:'mute',style:'font-size:12px'},' ('+pc+'%)'):null);}
function txPick(k){var m=/^y(\d+)_r(\d+)_(.+)$/.exec(k);if(!m)return h('div',{class:'txp'},k);return h('div',{class:'txp'},ordFr(+m[2])+' '+(logoOf(m[3])||onm(m[3]))+' '+m[1]);}
function txSide(tid,ids,pk,ret){return h('div',{class:'txside'},h('div',{class:'txh'},dot(tid),h('strong',null,tname(tid)),h('span',{style:'margin-left:6px'},L('donne :','gives:'))),ids.map(function(i){return txPlayer(i,ret&&+ret[i]>0?+ret[i]:0);}),(pk||[]).map(txPick));}
/* anciens échanges (sans données structurées) : on relit le texte « X donne … ⇄ Y donne … » */
function txParse(e){
  if(e.tr&&e.tr.from)return e.tr;if(e.kind!=='trade'||!e.text)return null;
  var halves=String(e.text).split(' ⇄ ');if(halves.length!==2)return null;
  var byName={};S.teams.forEach(function(t,id){byName[t.name]=id;});
  var byPlayer={};S.catalog.forEach(function(p,id){byPlayer[p.n]=id;});var RET={};
  function side(h0,first){
    var m=/^(?:Trade: |Échange : )?(.+?) (?:gives|donne) (.*)$/.exec(first?h0:h0);if(!m)return null;
    var tid=byName[m[1].trim()];if(!tid)return null;
    var toks=m[2].split(' · '),pl=[],pk=[];
    for(var i=0;i<toks.length;i++){var t=toks[i];
      if(/^(pick|choix) \d{4}$/.test(t)){var y=t.split(' ')[1],r=/^(?:round|ronde) (\d+) \((.+)\)$/.exec(toks[i+1]||'');i++;if(!r||!byName[r[2]])return null;pk.push('y'+y+'_r'+r[1]+'_'+byName[r[2]]);}
      else{var nm=t.replace(/ \(.*$/,'').trim(),id=byPlayer[nm];if(!id)return null;pl.push(id);var rm=/(?:retenue|retained) (\d+(?:[.,]\d+)?) ?%/.exec(t);if(rm)RET[id]=parseFloat(rm[1].replace(',','.'));}
    }
    return {tid:tid,pl:pl,pk:pk};
  }
  var a=side(halves[0],true),b=side(halves[1],true);if(!a||!b)return null;
  return {from:a.tid,to:b.tid,give:a.pl,get:b.pl,gpk:a.pk,tpk:b.pk,ret:RET};
}
function txBody(e){
  var T=e.kind==='trade'?txParse(e):null;
  if(T)return h('div',{class:'txbody'},txSide(T.from,T.give||[],T.gpk,T.ret),h('div',{class:'txvs'},'⇄'),txSide(T.to,T.get||[],T.tpk,T.ret));
  if(e.kind==='trade'&&e.tr&&e.tr.from)return h('div',{class:'txbody'},txSide(e.tr.from,e.tr.give||[],e.tr.gpk,e.tr.ret),h('div',{class:'txvs'},'⇄'),txSide(e.tr.to,e.tr.get||[],e.tr.tpk,e.tr.ret));
  if(e.kind==='add'&&e.ad&&e.ad.add){function hd(t){return h('div',{class:'txh'},dot(e.tid),h('strong',null,tname(e.tid)),h('span',{style:'margin-left:6px'},t));}
    return h('div',{class:'txbody'},h('div',{class:'txside'},hd('drop :'),txPlayer(e.ad.drop)),h('div',{class:'txvs'},'⇄'),h('div',{class:'txside'},hd('claim :'),txPlayer(e.ad.add)));}
  return h('span',null,e.text);
}
function tradeLine(ids,pk,ret){var a=ids.map(function(id){var p=S.catalog.get(id),pc=ret&&+ret[id]>0?+ret[id]:0;return pname(id)+(p?' ('+money(p.s)+', '+p.pts+' pts'+(pc?', '+L('retenue ','retained ')+pc+' % = '+money(Math.round(p.s*pc*10)/1000):'')+')':'');}).concat((pk||[]).map(function(k){return (LANG==='en'?'pick ':'choix ')+pkLabel(k,true);}));return a.join(' · ')||'—';}
var STATUS={pending:'En attente de réponse',done:'Conclu',declined:'Refusé',cancelled:'Annulé',rejected:'Rejeté par le commissaire'};
function retInput(id,set){
  if(!set.has(id))return null;
  var ex=retained(id);
  if(ex)return h('span',{class:'mute',style:'font-size:12px;margin-left:6px',title:tr('Salaire déjà retenu cette année : aucune autre retenue possible.')},'🔒 '+L('déjà retenu','already retained'));
  return h('span',{style:'margin-left:6px;white-space:nowrap',onclick:function(e){e.stopPropagation();}},
    h('input',{type:'number',min:0,max:50,step:1,value:ui.ret[id]||'',placeholder:'0',style:'width:56px;padding:2px 4px',title:tr('Salaire retenu (maximum 50 %, valable pour cette année seulement)'),
      oninput:function(e){var v=+e.target.value;if(v>0)ui.ret[id]=Math.min(100,v);else delete ui.ret[id];},onchange:function(){render();}}),h('span',{class:'mute',style:'font-size:12px'},' % '+L('retenu','retained')));
}
function retMap(ids){var o={};ids.forEach(function(i){if(+ui.ret[i]>0&&!retained(i))o[i]=+ui.ret[i];});return o;}
function retainCard(){
  var y=seasonLabel(),ids=[],rows=[];S.teams.forEach(function(_,id){ids.push(id);});
  ids.forEach(function(tid){rtOf(tid).o.forEach(function(e){if(e.y===y)rows.push({tid:tid,e:e});});});
  var A=h('select',null,ids.map(function(t){return h('option',{value:t},tname(t));})),
      B=h('select',null,ids.map(function(t){return h('option',{value:t},tname(t));})),
      P=h('select',null),pc=h('input',{type:'number',min:1,max:50,step:1,value:50,style:'width:70px'});
  function fillP(){P.textContent='';(S.rosters.get(B.value)||[]).slice().sort(function(a,b){return pname(a).localeCompare(pname(b));}).forEach(function(i){var p=S.catalog.get(i);P.append(h('option',{value:i},pname(i)+(p?' ('+money(p.s)+')':'')));});}
  B.onchange=fillP;fillP();
  return h('div',{class:'card'},h('h2',null,tr('Retenue de salaire (saisie manuelle)')),
    h('p',{class:'mute'},tr('Pour inscrire une retenue d\'un échange déjà fait : l\'équipe qui retient, l\'équipe qui a le joueur maintenant, le joueur et le pourcentage (max 50 %).')),
    h('div',{class:'row',style:'gap:6px;flex-wrap:wrap;margin-bottom:8px'},h('span',null,tr('Retient')),A,h('span',null,tr('Joueur chez')),B,P,pc,h('span',null,'%'),
      h('button',{class:'btn sm',disabled:busy,onclick:function(){
        var pid=P.value,pct=+pc.value,p=S.catalog.get(pid);
        if(!pid||!(pct>0)||pct>50){toast(tr('Pourcentage entre 1 et 50.'),true);return;}
        if(A.value===B.value){toast(tr('Choisis deux équipes différentes.'),true);return;}
        if(retained(pid)){toast(tr('Salaire déjà retenu cette année pour ce joueur.'),true);return;}
        var amt=Math.round((p?p.s:0)*pct*10)/1000,ra=rtOf(A.value),rb=rtOf(B.value);
        ra.o=ra.o.filter(function(e){return e.y===y;}).concat([{p:pid,a:amt,y:y,t:B.value}]);ra.i=ra.i.filter(function(e){return e.y===y;});
        rb.i=rb.i.filter(function(e){return e.y===y;}).concat([{p:pid,a:amt,y:y}]);rb.o=rb.o.filter(function(e){return e.y===y;});
        act(function(){return db.doc('rosters/'+A.value).update({rt:ra}).then(function(){return db.doc('rosters/'+B.value).update({rt:rb});});},tr('Retenue enregistrée.'));
      }},tr('Enregistrer'))),
    rows.length?h('div',null,rows.map(function(r){return h('div',{class:'row',style:'margin-bottom:4px'},
      h('span',null,tname(r.tid)+' · '+pname(r.e.p)+' · '+money(r.e.a)+' → '+tname(r.e.t)),
      h('button',{class:'btn red sm',disabled:busy,onclick:function(){
        var ra=rtOf(r.tid),rb=rtOf(r.e.t);ra.o=ra.o.filter(function(e){return e.p!==r.e.p;});rb.i=rb.i.filter(function(e){return e.p!==r.e.p;});
        act(function(){return db.doc('rosters/'+r.tid).update({rt:ra}).then(function(){return db.doc('rosters/'+r.e.t).update({rt:rb});});},tr('Retenue retirée.'));
      }},tr('Retirer')));})):h('div',{class:'mute'},tr('Aucune retenue cette année.')));
}

/* ---------- commissaire : libérer un joueur d'une équipe et en réclamer un libre pour elle ---------- */
function dropClaimCard(){
  if(!(me.admin&&me.canWrite))return null;
  var tids=[];S.teams.forEach(function(_,id){tids.push(id);});tids.sort(function(a,b){return tname(a).localeCompare(tname(b));});
  if(!tids.length)return null;
  if(!S.teams.has(ui.dct))ui.dct=tids[0];
  var tid=ui.dct,st=teamStat(tid);
  if(st.ids.indexOf(ui.dcd)<0)ui.dcd='';
  var drops=st.ids.slice().sort(function(a,b){return (S.catalog.get(a)?S.catalog.get(a).pts:0)-(S.catalog.get(b)?S.catalog.get(b).pts:0);});
  var tsel=h('select',{onchange:function(e){ui.dct=e.target.value;ui.dcd='';ui.dcq='';render();}},tids.map(function(id){return h('option',{value:id,selected:id===tid},tname(id));}));
  var dsel=h('select',{onchange:function(e){ui.dcd=e.target.value;render();}},[h('option',{value:''},L('— choisir le joueur à libérer —','— choose the player to release —'))].concat(drops.map(function(id){var q=S.catalog.get(id);return h('option',{value:id,selected:id===ui.dcd},(q?q.n+' · '+q.pos+' · '+q.t+' · '+q.pts+' pts':pname(id))+(st.act.indexOf(id)>=0?' ('+L('actif','active')+')':''));})));
  var host=h('div');
  function results(){
    host.textContent='';
    var raw=(ui.dcq||'').trim();
    if(raw.length<2){host.append(h('div',{class:'mute'},L('Tape au moins 2 lettres du nom du joueur à réclamer.','Type at least 2 letters of the player to claim.')));return;}
    var q=slug(raw).replace(/-/g,''),res=[];
    S.catalog.forEach(function(p){if(OWN.has(p.id))return;if(slug(p.n).replace(/-/g,'').indexOf(q)<0)return;res.push(p);});
    res=res.sort(function(a,b){return b.pts-a.pts;}).slice(0,8);
    if(!res.length){host.append(h('div',{class:'mute'},L('Aucun joueur libre trouvé.','No free player found.')));return;}
    res.forEach(function(p){
      var arm=armed==='dc'+p.id;
      host.append(h('div',{class:'pick'},h('span',{class:'g'},p.n+' · '+p.pos+' · '+p.t),h('span',{class:'mute'},money(p.s)+' · '+p.pts+' pts'),
        h('button',{class:'btn sm'+(arm?' red':' grn'),disabled:busy||!ui.dcd,title:ui.dcd?'':L('Choisis d\'abord le joueur à libérer.','Choose the player to release first.'),onclick:function(){
          if(!arm){armed='dc'+p.id;render();return;}
          var did=ui.dcd;armed=null;
          act(function(){
            var s2=teamStat(tid);
            if(OWN.has(p.id))throw new Error(L('Ce joueur appartient déjà à '+tname(OWN.get(p.id))+'.','This player already belongs to '+tname(OWN.get(p.id))+'.'));
            if(s2.ids.indexOf(did)<0)throw new Error(L('Le joueur à libérer n\'est plus dans cette équipe.','The player to release is no longer on this team.'));
            var ids=s2.ids.filter(function(i){return i!==did;}).concat([p.id]),act2=s2.act.filter(function(i){return i!==did;});
            return db.doc('rosters/'+tid).set(pack(tid,ids,act2,true,undefined,true)).then(function(){
              return logTx('add',tid,tname(tid)+L(' ajoute ',' adds ')+p.n+L(' (au banc) et libère ',' (bench) and releases ')+pname(did),{ad:{add:p.id,drop:did}});});
          },p.n+L(' ajouté au banc de ',' added to the bench of ')+tname(tid)+', '+pname(did)+L(' libéré.',' released.'));
          ui.dcd='';ui.dcq='';
        }},arm?L('Confirmer','Confirm'):L('Réclamer','Claim'))));
    });
  }
  var inp=h('input',{type:'search',placeholder:L('Nom du joueur libre…','Free player name…'),value:ui.dcq||'','data-live':'1',oninput:function(e){ui.dcq=e.target.value;results();}});
  results();
  return h('div',{class:'card'},h('h2',null,L('Libérer et réclamer pour une équipe','Drop and claim for a team')),
    h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},L('Libère un joueur de l\'équipe choisie et ajoute un joueur libre à son banc, à sa place. Réservé aux commissaires : compte dans les libérations/réclamations de l\'équipe (sans les bloquer) et ne tient pas compte de la date limite. Apparaît dans le journal des transactions.','Releases a player from the chosen team and adds a free player to its bench in return. Commissioners only: counts against the team\'s drops/claims (without blocking) and ignores the deadline. Shown in the transaction log.')),
    h('label',null,L('Équipe','Team'),tsel),h('label',null,L('Joueur à libérer','Player to release'),dsel),h('label',null,L('Joueur libre à réclamer','Free player to claim'),inp),host);
}
function tradeAdminCard(){
  var adminForm=null;
  if(me.admin&&me.canWrite){
    var tids=[];S.teams.forEach(function(_,id){tids.push(id);});tids.sort(function(a,b){return tname(a).localeCompare(tname(b));});
    if(tids.length>1){
      if(!S.teams.has(ui.ca))ui.ca=tids[0];
      if(!S.teams.has(ui.cb)||ui.cb===ui.ca)ui.cb=tids.filter(function(x){return x!==ui.ca;})[0];
      var rA=S.rosters.get(ui.ca)||[],rB=S.rosters.get(ui.cb)||[];
      var cg=Array.from(ui.cg).filter(function(i){return rA.indexOf(i)>=0;}),cr=Array.from(ui.cr).filter(function(i){return rB.indexOf(i)>=0;});
      var cgpk=Array.from(ui.cgp).filter(function(k){return S.picks.o[k]===ui.ca;}),crpk=Array.from(ui.crp).filter(function(k){return S.picks.o[k]===ui.cb;});
      var cret=retMap(cg.concat(cr));var cc=((cg.length+cgpk.length)&&(cr.length+crpk.length))?checkTrade(ui.ca,ui.cb,cg,cr,cgpk,crpk,cret):null;
      var plist=function(ids,set){
        return ids.slice().sort(function(a,b){return (S.catalog.get(b)?S.catalog.get(b).pts:0)-(S.catalog.get(a)?S.catalog.get(a).pts:0);}).map(function(id){
          var p=S.catalog.get(id);
          return h('label',{class:'pick'},h('input',{type:'checkbox',checked:set.has(id),onchange:function(e){if(e.target.checked)set.add(id);else set.delete(id);render();}}),
            h('span',{class:'g'},p?p.n:pname(id),h('span',{class:'mute'},p?' · '+p.pos+' · '+p.t:'')),h('span',{class:'mute'},p?money(p.s)+' · '+p.pts+' pts':''),retInput(id,set));
        });
      };
      var tsel=function(key,other,reset,rp){return h('select',{onchange:function(e){ui[key]=e.target.value;ui[reset]=new Set();ui[rp]=new Set();render();}},tids.map(function(id){return h('option',{value:id,selected:id===ui[key]},tname(id));}));};
      adminForm=h('div',{class:'card'},h('h2',null,'Échange du commissaire (conclu directement)'),
        h('div',{class:'mute',style:'margin-bottom:8px;font-size:13px'},'Pour inscrire un échange déjà convenu entre deux équipes (joueurs et choix de repêchage). Aucune acceptation requise. Les joueurs reçus prennent la place des joueurs actifs sortants au même poste ; les points déjà marqués restent à l\'ancienne équipe.'),
        h('div',{class:'grid2'},
          h('div',null,h('h3',null,h('label',null,'Équipe 1 donne ',tsel('ca','cb','cg','cgp'))),plist(rA,ui.cg),pkPickList(ui.ca,ui.cgp)),
          h('div',null,h('h3',null,h('label',null,'Équipe 2 donne ',tsel('cb','ca','cr','crp'))),plist(rB,ui.cr),pkPickList(ui.cb,ui.crp))),
        cc?h('div',{style:'margin-top:10px'},cc.errs.map(function(e){return h('div',{class:'bad'},'• '+e);})):h('p',{class:'mute'},'Choisis au moins un joueur ou un choix de chaque côté.'),
        h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'btn',disabled:busy||!cc||cc.errs.length>0,onclick:function(){
          var t={from:ui.ca,to:ui.cb,give:cg,get:cr,gpk:cgpk,tpk:crpk,swap:true,ret:cret};
          if(!confirm(tname(ui.ca)+' donne '+tradeLine(cg,cgpk,cret)+'\n'+tname(ui.cb)+' donne '+tradeLine(cr,crpk,cret)+'\n\nConclure cet échange ?'))return;
          act(function(){return applyTrade(t).then(function(){ui.cg=new Set();ui.cr=new Set();ui.cgp=new Set();ui.crp=new Set();ui.ret={};});},'Échange conclu !');
        }},'Conclure l\'échange')));
    }
  }
  return adminForm;
}
function txLogCard(){
  var undone={};S.log.forEach(function(e){if(e.undo)undone[e.undo]=1;});
  return h('div',{class:'card'},h('h2',null,'Journal des transactions'),(function(){var LG=S.log.filter(function(e){return e.kind==='trade'||e.kind==='tradeundo'||(e.kind==='add'&&e.ad);});return LG.length?LG.map(function(e){return h('div',{class:'logrow txrow'},h('time',null,new Date(e.at).toLocaleString(loc(),{dateStyle:'short',timeStyle:'short'})),txBody(e),(e.kind==='trade'&&e.tr&&me.admin&&!undone[e.id])?h('button',{class:'btn red xs',style:'margin-left:8px',disabled:busy,onclick:function(){if(!confirm(L('Annuler cet échange ? Les joueurs et les choix retournent à leur équipe d\'origine.','Cancel this trade? Players and picks go back to their original team.')+'\n\n'+e.text))return;act(function(){return undoTrade(e);},L('Échange annulé.','Trade cancelled.'));}},L('Annuler l\'échange','Cancel trade')):null,undone[e.id]?h('span',{class:'mute',style:'margin-left:8px;font-size:12px'},L('(annulé)','(cancelled)')):null);}):h('div',{class:'empty'},'Aucune transaction.');})());
}
function vTrades(){
  var mineOk=S.teams.has(me.tid)&&me.canWrite;
  var others=[];S.teams.forEach(function(t,id){if(id!==me.tid)others.push(id);});
  if(!ui.to||!S.teams.has(ui.to)||ui.to===me.tid)ui.to=others[0]||'';
  var form=null;
  if(mineOk&&others.length){
    var mine=teamStat(me.tid),their=teamStat(ui.to);
    var give=Array.from(ui.give).filter(function(i){return mine.ids.indexOf(i)>=0;}),get=Array.from(ui.get).filter(function(i){return their.ids.indexOf(i)>=0;});
    var gpk=Array.from(ui.givePk).filter(function(k){return S.picks.o[k]===me.tid;}),tpk=Array.from(ui.getPk).filter(function(k){return S.picks.o[k]===ui.to;});
    var okSides=(give.length+gpk.length)>0&&(get.length+tpk.length)>0;
    var tret=retMap(give.concat(get));var chk=okSides?checkTrade(me.tid,ui.to,give,get,gpk,tpk,tret):null;
    var errs=chk?chk.errs.slice():[];
    if(!S.cfg.tradesOpen)errs.unshift('Les échanges sont fermés par le commissaire.');
    function picks(ids,set){
      if(!ids.length)return h('div',{class:'empty'},'Aucun joueur.');
      return ids.slice().sort(function(a,b){return (S.catalog.get(b)?S.catalog.get(b).pts:0)-(S.catalog.get(a)?S.catalog.get(a).pts:0);}).map(function(id){
        var p=S.catalog.get(id);
        return h('label',{class:'pick'},h('input',{type:'checkbox',checked:set.has(id),onchange:function(e){if(e.target.checked)set.add(id);else set.delete(id);render();}}),
          h('span',{class:'g'},p?p.n:pname(id),stBadge(p),h('span',{class:'mute'},p?' · '+p.pos+' · '+p.t:'')),
          h('span',{class:'mute'},p?money(p.s)+' · '+p.pts+' pts':''),retInput(id,set));
      });
    }
    function pkPicks(owner,set){return pkPickList(owner,set);}
    var note=h('input',{type:'text',placeholder:'Message (optionnel)',maxlength:140,value:ui.note,style:'width:100%',oninput:function(e){ui.note=e.target.value;}});
    form=h('div',{class:'card'},h('h2',null,'Proposer un échange'),h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},L('Les points des joueurs échangés comptent pour leur ancienne équipe jusqu\'à la fin de la semaine (lundi), comme sur Fantrax.','Traded players\' points count for their former team until the end of the week (Monday), as on Fantrax.')),
      deadlinePassed()?h('div',{class:'banner'},'La date limite des transactions est passée.'):h('div',{class:'mute',style:'margin-bottom:8px;font-size:13px'},'Date limite des transactions : '+deadlineLabel()),
      h('div',{class:'row',style:'margin-bottom:10px'},h('label',null,'Avec l\'équipe',
        h('select',{onchange:function(e){ui.to=e.target.value;ui.get=new Set();ui.getPk=new Set();render();}},others.map(function(id){return h('option',{value:id,selected:id===ui.to},tname(id));})))),
      h('div',{class:'grid2'},
        h('div',null,h('h3',null,'Tu donnes'),picks(mine.ids,ui.give),pkPicks(me.tid,ui.givePk)),
        h('div',null,h('h3',null,'Tu reçois'),picks(their.ids,ui.get),pkPicks(ui.to,ui.getPk))),
      chk?h('div',{style:'margin-top:12px'},
        h('div',null,'Ton salaire actif après : ',h('strong',{class:chk.a.sal>capOf(me.tid)+1e-6?'bad':''},money(chk.a.sal)),' · ',chk.a.n,' joueurs'),
        h('div',null,tname(ui.to)+' (salaire actif) après : ',h('strong',null,money(chk.b.sal)),' · ',chk.b.n,' joueurs'),
        h('div',{class:'mute',style:'font-size:12px'},'Les joueurs reçus arrivent au banc.')):
        h('p',{class:'mute'},'Choisis au moins un joueur ou un choix de chaque côté.'),
      errs.map(function(e){return h('div',{class:'bad'},'• '+e);}),
      h('div',{class:'row',style:'margin-top:10px'},note,
        h('button',{class:'btn',disabled:busy||!chk||errs.length>0,onclick:function(){
          act(function(){
            var id='t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
            return db.doc('trades/'+id).set({from:me.tid,to:ui.to,give:give,get:get,gpk:gpk,tpk:tpk,ret:tret,note:ui.note.trim(),status:'pending',created:new Date().toISOString()})
              .then(function(){ui.give=new Set();ui.get=new Set();ui.givePk=new Set();ui.getPk=new Set();ui.ret={};ui.note='';});
          },'Proposition envoyée.');
        }},'Envoyer la proposition')));
  }
  var trs=S.trades.slice(),undone={};S.log.forEach(function(e){if(e.undo)undone[e.undo]=1;});
  function card(t){
    var c=t.status==='pending'?checkTrade(t.from,t.to,t.give,t.get,t.gpk,t.tpk,t.ret):{errs:[]};
    var btns=[];
    if(t.status==='pending'&&t.to===me.tid&&me.canWrite){
      btns.push(h('button',{class:'btn sm',disabled:busy||c.errs.length>0||!S.cfg.tradesOpen,onclick:function(){
        act(function(){
          return applyTrade(t).then(function(){return setTrade(t,'done');});
        },'Échange conclu !');
      }},'Accepter'));
      btns.push(h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){return setTrade(t,'declined');},'Échange refusé.');}},'Refuser'));
    }
    if(t.status==='pending'&&t.from===me.tid&&me.canWrite)
      btns.push(h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){return setTrade(t,'cancelled');},'Proposition annulée.');}},'Annuler'));
    return h('div',{class:'trade'},
      h('div',{class:'row',style:'justify-content:space-between;margin-bottom:4px'},
        h('strong',null,dot(t.from),tnl(t.from,1)+' ⇄ ',dot(t.to),tnl(t.to,1)),h('span',{class:'tag'},STATUS[t.status]||t.status)),
      h('div',null,h('span',{class:'mute'},tname(t.from)+' donne : '),tradeLine(t.give,t.gpk,t.ret)),
      h('div',null,h('span',{class:'mute'},tname(t.to)+' donne : '),tradeLine(t.get,t.tpk,t.ret)),
      t.note?h('div',{class:'mute'},'« '+t.note+' »'):null,
      c.errs.length?h('div',{class:'bad',style:'font-size:13px'},'⚠ '+c.errs[0]):null,
      h('div',{class:'mute',style:'font-size:12px'},new Date(t.created).toLocaleString(loc())),
      btns.length?h('div',{class:'row',style:'margin-top:8px'},btns):null);
  }
  var active=trs.filter(function(t){return t.status==='pending';});
  var hist=trs.filter(function(t){return t.status!=='pending';}).slice(0,30);
  return h('div',null,noTeamBanner(),form,
    h('div',{class:'card'},h('h2',null,'Échanges en cours'),active.length?active.map(card):h('div',{class:'empty'},'Aucun échange en cours.')),
    h('div',{class:'card'},h('h2',null,'Propositions refusées ou annulées'),hist.length?hist.map(card):h('div',{class:'empty'},'Aucune.')));
}
function keepersCard(){
  var ids=[];S.teams.forEach(function(_,id){ids.push(id);});
  ids.sort(function(a,b){return tname(a).localeCompare(tname(b));});
  var rows=ids.map(function(id){
    var k=keepersOf(id),n=k.length;
    return h('tr',id===me.tid?{class:'me'}:null,h('td',null,dot(id),tnl(id)),
      h('td',{class:'n'+(n<keepN()?' bad':'')},n+'/'+keepN()),
      h('td',null,k.length?k.map(function(i){var p=S.catalog.get(i);return p?p.n:pname(i);}).join(' · '):h('span',{class:'mute'},'—')));
  });
  return h('div',{class:'card'},h('h2',null,'Keepers'),
    h('p',{class:'mute',style:'margin:0 0 8px;font-size:13px'},tr('Chaque gérant garde ')+keepN()+tr(' joueurs. Date limite : ')+keeperDeadlineLabel()+'. '+tr('Les autres joueurs sont libérés pour le repêchage.')),
    ids.length?h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Équipe'),h('th',{class:'n'},'Keepers'),h('th',null,'Joueurs gardés'))),h('tbody',null,rows))):h('div',{class:'empty'},'Aucune équipe.'));
}
function statusCard(){
  var ids=[];S.teams.forEach(function(_,id){ids.push(id);});
  ids.sort(function(a,b){return tname(a).localeCompare(tname(b));});
  var rows=ids.map(function(id){
    var used=h('input',{type:'number',min:0,step:1,value:rxd(id).dr||0,style:'width:70px'});
    return h('tr',id===me.tid?{class:'me'}:null,h('td',null,dot(id),tnl(id)),
      h('td',{class:'n'+(dropsLeft(id)<=0?' bad':'')},Math.max(0,dropsLeft(id))+'/'+S.cfg.maxDrops),
      me.admin?h('td',null,used,' ',h('button',{class:'btn sec sm',disabled:busy||!S.rx.has(id),onclick:function(){
        var n=parseInt(used.value,10);if(!(n>=0&&n<=50)){toast('Valeur invalide.',true);return;}
        act(function(){return db.doc('rosters/'+id).set(Object.assign({},S.rx.get(id),{dr:n}));},'Libérations enregistrées.');}},'Enregistrer')):null);
  });
  return h('div',{class:'card'},h('h2',null,'Libérations restantes'),
    ids.length?h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Équipe'),h('th',{class:'n'},'Libérations (saison)'),me.admin?h('th',null,'Libérations utilisées'):null)),h('tbody',null,rows))):h('div',{class:'empty'},'Aucune équipe.'),
    h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},'Chaque équipe peut libérer '+S.cfg.maxDrops+' joueurs par saison.'));
}
function themeCard(){
  var cur=document.documentElement.getAttribute('data-theme')==='light'?'light':'dark';
  function setT(t){try{localStorage.setItem('poolTheme',t);}catch(e){}document.documentElement.setAttribute('data-theme',t);render();}
  return h('div',{class:'card'},h('h2',null,L('Apparence','Appearance')),
    h('div',{class:'row'},h('button',{class:'btn '+(cur==='dark'?'':'sec'),onclick:function(){setT('dark');}},'🌙 '+L('Sombre','Dark')),h('button',{class:'btn '+(cur==='light'?'':'sec'),onclick:function(){setT('light');}},'☀️ '+L('Clair','Light'))),
    h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},L('Le mode sombre est le réglage par défaut. Ton choix est gardé sur cet appareil seulement.','Dark mode is the default. Your choice is saved on this device only.')));
}
function vAdmin(){return h('div',null,themeCard(),notifCard(),logoCard(),keepersCard(),adjSalCard(),statusCard());}
function guideCard(){
  var box=h('div',{class:'card'},h('h2',null,L('Guide du commissaire','Commissioner guide')),h('p',{class:'mute'},L('Chargement…','Loading…')));
  fetch('guide-commissaire.md?v='+Date.now()).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();}).then(function(md){
    var out=[h('h2',null,L('Guide du commissaire','Commissioner guide'))],ul=null;
    function inl(t){var f=document.createDocumentFragment(),parts=t.split(/(\*\*[^*]+\*\*|`[^`]+`)/);parts.forEach(function(x){
      if(/^\*\*[^*]+\*\*$/.test(x))f.appendChild(h('b',null,x.slice(2,-2)));else if(/^`[^`]+`$/.test(x))f.appendChild(h('code',null,x.slice(1,-1)));else if(x)f.appendChild(document.createTextNode(x));});return f;}
    md.split('\n').forEach(function(ln){
      var m;
      if(/^# /.test(ln))return;
      if((m=/^## (.*)/.exec(ln))){ul=null;out.push(h('h3',{style:'margin:16px 0 6px'},m[1]));return;}
      if((m=/^\s*(?:- |\d+\. )(.*)/.exec(ln))){if(!ul){ul=h('ul',{style:'margin:4px 0 4px 18px;padding:0;font-size:14px'});out.push(ul);}var li=h('li',{style:'margin:3px 0'});li.appendChild(inl(m[1]));ul.appendChild(li);return;}
      if(!ln.trim()){return;}
      if(/^\s{2,}/.test(ln)&&ul&&ul.lastChild){ul.lastChild.appendChild(document.createElement('br'));ul.lastChild.appendChild(inl(ln.trim()));return;}
      ul=null;var p=h('p',{style:'margin:6px 0;font-size:14px'});p.appendChild(inl(ln));out.push(p);});
    box.innerHTML='';out.forEach(function(n){box.appendChild(n);});
  }).catch(function(){box.innerHTML='';box.appendChild(h('p',null,L('Guide indisponible. Il se trouve dans le dépôt GitHub : guide-commissaire.md.','Guide unavailable. It is in the GitHub repo: guide-commissaire.md.')));});
  return box;
}
function vBettman(){
  if(!me.admin)return h('div',{class:'empty'},'Réservé au commissaire.');
  var f={};
  function num(k,label,v,step){return h('label',null,label,f[k]=h('input',{type:'number',value:v,step:step||1,min:0,style:'width:120px'}));}
  function chk(k,label,v){return h('label',{class:'chk'},f[k]=h('input',{type:'checkbox',checked:v}),label);}
  var cfgCard=h('div',{class:'card'},h('h2',null,'Paramètres du pool'),
    h('div',{class:'row'},
      h('label',null,'Nom du pool',f.name=h('input',{type:'text',value:S.cfg.name,maxlength:50})),
      num('cap','Plafond salarial actif par défaut (M$)',S.cfg.cap,0.1),num('maxPlayers','Joueurs par équipe',S.cfg.maxPlayers),num('maxTeams','Nombre d\'équipes',S.cfg.maxTeams),num('maxDrops','Libérations max par équipe (saison)',S.cfg.maxDrops),h('label',null,'Date limite des transactions (date de la LNH)',f.deadline=h('input',{type:'date',value:(S.cfg.deadline||'').slice(0,10),style:'width:160px'}))),
    h('div',{class:'row',style:'margin-top:8px'},
      h('label',null,'Début de la saison (1re semaine)',f.seasonStart=h('input',{type:'date',value:S.cfg.seasonStart||'',style:'width:160px'})),
      h('label',null,'Fin de la saison régulière',f.seasonEnd=h('input',{type:'date',value:S.cfg.seasonEnd||'',style:'width:160px'}))),
    h('p',{class:'mute',style:'font-size:12px;margin:6px 0 0'},'Le calendrier des semaines (S1, S2…) est généré à partir de ces deux dates : la première semaine commence à la date de début, les suivantes chaque lundi jusqu\'à la fin de la saison. Mets de préférence un lundi comme début, pour que le verrouillage des alignements soit exact.'),
    h('p',{class:'mute',style:'font-size:12px;margin:6px 0 0'},'Date limite des échanges de la LNH (15 h, heure de Toronto). Elle change chaque année : mets-la à jour ici quand la LNH l\'annonce. Après cette date, les échanges, ajouts et libérations sont fermés pour les gérants ; ils peuvent toujours déplacer leurs joueurs entre l\'alignement actif et le banc.'),
    h('div',{class:'row',style:'margin-top:10px'},
      chk('rosterOpen','Ajouts / libérations ouverts',S.cfg.rosterOpen),
      chk('tradesOpen','Échanges ouverts',S.cfg.tradesOpen),
      h('button',{class:'btn',disabled:busy,onclick:function(){
        act(function(){
          var c=Object.assign({},S.cfg,{name:f.name.value.trim()||DEF.name,cap:parseFloat(f.cap.value)||DEF.cap,maxPlayers:parseInt(f.maxPlayers.value,10)||DEF.maxPlayers,maxTeams:parseInt(f.maxTeams.value,10)||DEF.maxTeams,maxDrops:(function(v){return isNaN(v)?DEF.maxDrops:v;})(parseInt(f.maxDrops.value,10)),deadline:/^\d{4}-\d{2}-\d{2}$/.test(f.deadline.value)?f.deadline.value+'T15:00:00'+torOff(f.deadline.value):DEF.deadline,
            rosterOpen:f.rosterOpen.checked,tradesOpen:f.tradesOpen.checked,requireApproval:false,
            seasonStart:f.seasonStart.value||DEF.seasonStart,seasonEnd:f.seasonEnd.value||DEF.seasonEnd});
          if(!buildWeeks(c.seasonStart,c.seasonEnd))throw new Error('La date de fin doit être après la date de début.');
          return db.doc('config/main').set(c);
        },'Paramètres enregistrés.');
      }},'Enregistrer')));
  var scF={};
  var SCF=[['scGoal','But (patineur)'],['scAssist','Passe (patineur)'],['scHat','Tour du chapeau (bonus, 3 buts ou plus dans un match)'],['scGGoal','But (gardien)'],['scGAssist','Passe (gardien)'],['scWin','Victoire (gardien)'],['otWin','Victoire en prolongation / tirs de barrage (gardien)'],['scSO','Blanchissage (gardien)']];
  var scCard=h('div',{class:'card'},h('h2',null,'Pointage'),
    h('div',{class:'row'},SCF.map(function(x){var v=S.cfg[x[0]];return h('label',null,x[1],scF[x[0]]=h('input',{type:'number',value:v!=null?v:DEF[x[0]],step:0.25,style:'width:110px'}));})),
    h('p',{class:'mute',style:'font-size:12px;margin:6px 0 0'},'Points accordés par le site, comme dans la ligue Fantrax (but 1, passe 1, victoire 1,5, victoire en prolongation 1, blanchissage 3, pas de bonus de tour du chapeau). Le robot prend ces valeurs au début de chaque saison : un changement en cours de saison ne prend effet qu\'à la prochaine saison, pour ne pas fausser les points déjà accumulés. Valeurs en vigueur cette saison : '+(function(){var c=SC();return 'but '+c.goal+', passe '+c.assist+', chapeau +'+c.hat+', but G '+c.gGoal+', passe G '+c.gAssist+', victoire '+c.win+', prol. '+c.otWin+', blanchissage '+c.so;})()+'.'),
    h('div',{class:'row',style:'margin-top:8px'},h('button',{class:'btn',disabled:busy,onclick:function(){
      act(function(){var o={};SCF.forEach(function(x){var v=parseFloat(scF[x[0]].value);o[x[0]]=isNaN(v)?DEF[x[0]]:v;});return db.doc('config/main').set(o,{merge:true});},'Pointage enregistré.');
    }},'Enregistrer le pointage')));
  var src=h('div',{class:'card'},h('h2',null,'Source des données'),
    h('p',null,'La liste des joueurs et les points (API officielle de la LNH) sont mis à jour automatiquement, toutes les 10 à 30 minutes. Les salaires sont le cap hit de la LNH (CapWages) : ils ne changent qu\'avec l\'import de la saison (Saison et données) ou les ajustements du commissaire. Rien à faire ici.'),
    h('p',{class:'mute'},S.catalog.size+' joueurs · dernière mise à jour : '+(S.meta.updated?new Date(S.meta.updated).toLocaleString(loc()):'—')),
    h('p',{class:'mute'},'Un « ~ » à côté d\'un salaire signifie qu\'il est estimé (0,85 M$), faute de contrat trouvé.'));
  var asHost=h('div');
  function assignBody(){
    asHost.textContent='';
    var q=slug(ui.assignQ).replace(/-/g,'');
    if(q.length<2){asHost.append(h('div',{class:'mute'},'Tape au moins 2 lettres.'));return;}
    var res=[];S.catalog.forEach(function(p){if(!OWN.has(p.id)&&slug(p.n).replace(/-/g,'').indexOf(q)>=0)res.push(p);});
    res=res.slice(0,8);
    if(!res.length){asHost.append(h('div',{class:'mute'},'Aucun joueur libre trouvé.'));return;}
    res.forEach(function(p){
      var tid=ui.assignTeam||teamIds()[0],why=tid?addCheck(tid,p.id):'Aucune équipe.';
      asHost.append(h('div',{class:'pick'},h('span',{class:'g'},p.n+' · '+p.pos+' · '+p.t),h('span',{class:'mute'},money(p.s)+' · '+p.pts+' pts'),
        h('button',{class:'btn sm',disabled:busy||!!why,title:why,onclick:function(){
          act(function(){var st=teamStat(tid);return db.doc('rosters/'+tid).set(pack(tid,st.ids.concat([p.id]),st.act));},p.n+' attribué à '+tname(tid)+' (banc).');
        }},'Attribuer')));
    });
  }
  function teamIds(){var a=[];S.teams.forEach(function(_,id){a.push(id);});return a;}
  var rmHost=h('div');
  function removeBody(){
    rmHost.textContent='';
    var tid=ui.assignTeam||teamIds()[0];if(!tid)return;
    var st=teamStat(tid),ids=st.ids.slice().sort(function(a,b){return pname(a).localeCompare(pname(b));});
    if(!ids.length){rmHost.append(h('div',{class:'mute'},tr('Aucun joueur dans cette équipe.')));return;}
    var sel=h('select',null,[h('option',{value:''},tr('— choisir le joueur à retirer —'))].concat(ids.map(function(id){var q=S.catalog.get(id);return h('option',{value:id,selected:id===ui.rmPid},(q?q.n+' · '+q.pos+' · '+q.t:pname(id))+(st.act.indexOf(id)>=0?' ('+L('actif','active')+')':''));})));
    sel.onchange=function(){ui.rmPid=sel.value;armed=null;render();};
    var key='rm-'+tid+'-'+ui.rmPid;
    rmHost.append(h('div',{class:'row',style:'gap:8px;align-items:center'},sel,
      h('button',{class:'btn red sm',disabled:busy||!ui.rmPid||ids.indexOf(ui.rmPid)<0,onclick:function(){
        if(armed!==key){armed=key;render();return;}
        var pid=ui.rmPid;ui.rmPid='';
        act(function(){var s2=teamStat(tid);if(s2.ids.indexOf(pid)<0)throw new Error(L('Ce joueur n\'est plus dans cette équipe.','This player is no longer on this team.'));
          return db.doc('rosters/'+tid).set(pack(tid,s2.ids.filter(function(i){return i!==pid;}),s2.act.filter(function(i){return i!==pid;})));},
          pname(pid)+L(' retiré de ',' removed from ')+tname(tid)+L(' (maintenant libre).',' (now a free player).'));
      }},armed===key?tr('Confirmer le retrait'):tr('Retirer'))));
  }
  assignBody();removeBody();
  var assign=h('div',{class:'card'},h('h2',null,'Attribuer ou retirer un joueur à une équipe'),
    h('div',{class:'row',style:'margin-bottom:8px'},
      h('label',null,'Équipe',h('select',{onchange:function(e){ui.assignTeam=e.target.value;ui.rmPid='';assignBody();removeBody();}},teamIds().map(function(id){return h('option',{value:id,selected:id===ui.assignTeam},tname(id));}))),
      h('label',null,'Joueur',h('input',{type:'search',value:ui.assignQ,'data-live':'1',oninput:function(e){ui.assignQ=e.target.value;assignBody();}}))),
    asHost,
    h('h3',{style:'margin:14px 0 6px;font-size:14px'},tr('Retirer un joueur de cette équipe')),
    h('p',{class:'mute',style:'font-size:12px;margin:0 0 6px'},tr('Le joueur devient libre. Si c\'est un joueur actif, ses points de la semaine restent à l\'équipe.')),
    rmHost);
  var teamRows=teamIds().map(function(id){
    var nm=h('input',{type:'text',value:tname(id),maxlength:40});
    var key='del-'+id;
    return h('div',{class:'row',style:'margin-bottom:6px'},nm,
      h('button',{class:'btn sec sm',disabled:busy,onclick:function(){var v=nm.value.trim();if(!v)return;act(function(){return db.doc('teams/'+id).update({name:v});},'Équipe renommée.');}},'Renommer'),
      h('button',{class:'btn sec sm',disabled:busy||(S.teams.get(id)||{}).ownerId===me.id,title:tr('Associe cette équipe à ton compte actuel'),onclick:function(){act(function(){return db.doc('teams/'+id).update({ownerId:me.id});},'Équipe associée à ton compte.');}},tr('Me l\'attribuer')),
      (S.teams.get(id)||{}).ownerId?h('button',{class:'btn sec sm',disabled:busy,title:tr('Enlève le propriétaire : l\'équipe pourra être réclamée de nouveau'),onclick:function(){act(function(){return db.doc('teams/'+id).update({ownerId:null});},'Équipe libérée.');}},tr('Libérer')):h('span',{class:'mute',style:'font-size:12px;align-self:center'},tr('non réclamée')),
      h('button',{class:'btn red sm',disabled:busy,onclick:function(){
        if(armed!==key){armed=key;render();return;}
        act(function(){return db.doc('teams/'+id).delete().then(function(){return db.doc('rosters/'+id).delete();});},'Équipe supprimée.');
      }},armed===key?'Confirmer la suppression':'Supprimer'));
  });

  function numVal(inp){var v=parseFloat(String(inp.value).replace(',','.'));return isFinite(v)&&v>=0&&v<=1000?Math.round(v*1000)/1000:null;}
  var capRows=teamIds().map(function(id){
    var ci=h('input',{type:'number',step:0.1,min:0,value:capOf(id),style:'width:100px'});
    var co=h('input',{type:'color',value:tcol(id)});
    var hasCap=S.ov.cap&&S.ov.cap[id]!=null,hasCol=S.ov.col&&S.ov.col[id];
    return h('div',{class:'row',style:'margin-bottom:6px;align-items:center'},
      h('span',{style:'min-width:150px'},dot(id),tnl(id)),
      h('label',null,'Plafond',ci),
      h('button',{class:'btn sm',disabled:busy,onclick:function(){var v=numVal(ci);if(v==null){toast('Valeur invalide.',true);return;}
        act(function(){var n=ovCopy();n.cap[id]=v;return saveOv(n).then(function(){return logTx('admin',id,tname(id)+' : plafond salarial ajusté à '+v+' M$');});},'Plafond enregistré.');}},'Enregistrer'),
      hasCap?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){var n=ovCopy();delete n.cap[id];return saveOv(n).then(function(){return logTx('admin',id,tname(id)+' : plafond salarial rétabli');});},'Plafond rétabli.');}},'Rétablir'):null,
      h('span',{class:'mute'},'Défaut : '+money(S.cfg.cap)),
      h('label',null,'Couleur',co),
      h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){var n=ovCopy();n.col[id]=co.value;return saveOv(n);},'Couleur enregistrée.');}},'Enregistrer'),
      hasCol?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){var n=ovCopy();delete n.col[id];return saveOv(n);},'Couleur enregistrée.');}},'Rétablir'):null);
  });
  var ovHost=h('div');
  function ovBody(){
    ovHost.textContent='';
    var q=slug(ui.ovQ).replace(/-/g,''),res=[];
    if(q.length>=2){S.catalog.forEach(function(p){if(slug(p.n).replace(/-/g,'').indexOf(q)>=0)res.push(p);});res=res.sort(function(a,b){return b.pts-a.pts;}).slice(0,8);
      if(!res.length)ovHost.append(h('div',{class:'mute'},'Aucun joueur trouvé.'));}
    else ovHost.append(h('div',{class:'mute'},'Tape au moins 2 lettres.'));
    function line(p){
      var inp=h('input',{type:'number',step:0.05,min:0,value:p.s,style:'width:100px'});
      return h('div',{class:'row',style:'margin-bottom:6px;align-items:center'},
        h('span',{style:'min-width:210px'},p.n+' · '+p.pos+' · '+p.t,OWN.has(p.id)?h('span',{class:'mute'},' · '+tname(OWN.get(p.id))):null),
        h('span',{class:'mute'},'Défaut : '+money(p.s0!=null?p.s0:p.s)),inp,
        h('button',{class:'btn sm',disabled:busy,onclick:function(){var v=numVal(inp);if(v==null){toast('Valeur invalide.',true);return;}
          act(function(){var n=ovCopy();n.sal[p.id]=v;return saveOv(n).then(function(){return logTx('admin',OWN.get(p.id)||'',('Salaire de '+p.n+' ajusté à '+v+' M$'));});},'Salaire enregistré.');}},'Enregistrer'),
        p.ovs?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){var n=ovCopy();delete n.sal[p.id];return saveOv(n).then(function(){return logTx('admin',OWN.get(p.id)||'','Salaire de '+p.n+' rétabli');});},'Salaire rétabli.');}},'Rétablir'):null);
    }
    res.forEach(function(p){ovHost.append(line(p));});
    var adj=[];S.catalog.forEach(function(p){if(p.ovs)adj.push(p);});
    ovHost.append(h('h3',null,'Salaires ajustés'));
    if(adj.length)ovHost.append(h('button',{class:'btn red sm',style:'margin-bottom:8px',disabled:busy,onclick:function(){
      if(armed!=='ovall'){armed='ovall';render();return;}
      act(function(){var n=ovCopy();n.sal={};return saveOv(n).then(function(){return logTx('admin','',adj.length+' salaire(s) ajusté(s) rétabli(s)');});},'Salaires rétablis.');
    }},armed==='ovall'?tr('Confirmer : rétablir '+adj.length+' salaire(s)'):tr('Tout rétablir ('+adj.length+')')));
    if(!adj.length)ovHost.append(h('div',{class:'mute'},'Aucun salaire ajusté.'));
    adj.sort(function(a,b){return a.n.localeCompare(b.n);}).forEach(function(p){ovHost.append(line(p));});
  }
  ovBody();
  var ovCard=h('div',{class:'card'},h('h2',null,'Ajustements du commissaire (jusqu\'à la fin de la saison)'),
    h('p',{class:'mute',style:'font-size:13px'},'Le plafond et les salaires ajustés s\'appliquent au classement, aux alignements et aux échanges jusqu\'à ce que tu les rétablisses.'),
    h('h3',null,'Salaire d\'un joueur'),
    h('div',{class:'row',style:'margin-bottom:8px'},h('label',null,'Joueur (au moins 2 lettres)',h('input',{type:'search',value:ui.ovQ,'data-live':'1',oninput:function(e){ui.ovQ=e.target.value;ovBody();}}))),
    ovHost);
  var teamsCard=h('div',{class:'card'},h('h2',null,'Équipes'),teamRows.length?teamRows:h('div',{class:'empty'},'Aucune équipe.'));
  var imp=h('div',{class:'card'},h('h2',null,'Importer les équipes de Fantrax'),
    h('p',null,'Crée les équipes de la ligue (alignements, actifs/banc, salaires Fantrax, points au classement du jour de l\'import) et les choix de repêchage 2027 et 2028. Les équipes déjà importées sont écrasées ; les gérants qui ont réclamé leur équipe sont conservés.'),
    h('p',{class:'mute'},S.teams.size+' équipe(s) actuellement.'),
    h('button',{class:'btn',disabled:busy,onclick:function(){
      if(S.teams.size&&armed!=='imp'){armed='imp';render();return;}
      act(function(){
        return fetch('teams_import.json',{cache:'no-cache'}).then(function(r){return r.json();}).then(function(d){
          var chain=Promise.resolve(),keep={};
          d.teams.forEach(function(t){keep[t.tid]=1;});
          S.teams.forEach(function(t,id){if(t.imported&&!keep[id])chain=chain.then(function(){return db.doc('teams/'+id).delete().then(function(){return db.doc('rosters/'+id).delete();});});});
          d.teams.forEach(function(t){
            chain=chain.then(function(){
              var ids=t.p.map(function(x){return x.id;}),a=t.p.filter(function(x){return x.a;}).map(function(x){return x.id;}),p0={};
              t.p.forEach(function(x){p0[x.id]=x.p0;});
              var prev=S.teams.get(t.tid)||{};
              return db.doc('teams/'+t.tid).set({name:t.name,manager:prev.manager||'',ownerId:prev.ownerId||null,imported:d.at,created:new Date().toISOString()})
                .then(function(){return db.doc('rosters/'+t.tid).set({ids:ids,act:a,bank:t.fp,p0:p0,cw:'',cn:0,wk:'',plan:{}});});
            });
          });
          chain=chain.then(function(){return db.doc('picks/main').set({o:d.picks,n:d.names});});
          return chain;
        });
      },'Équipes importées.');
    }},armed==='imp'?'Confirmer l\'écrasement':'Importer les équipes'));
  var dy=dYear();
  var dysel=h('select',{onchange:function(e){ui.dy=+e.target.value;ui.dslot=null;render();}},pickYears().map(function(v){return h('option',{value:v,selected:v===dy},String(v));}));
  var drCard=h('div',{class:'card'},h('h2',null,L('Repêchage : année','Draft: year')),h('label',null,L('Année du repêchage','Draft year'),dysel),h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},L('Pour choisir un autre choix que le prochain, clique sur « Choisir » dans l\'onglet Repêchage.','To pick a slot other than the next one, use the select button in the Draft tab.')));
  var SUB=[
    ['ligue',L('Ligue','League'),[cfgCard,scCard,src,botCard()]],
    ['equipes',L('Équipes et joueurs','Teams & players'),[teamsCard,assign,ovCard]],
    ['echanges',L('Échanges','Trades'),[tradeAdminCard(),dropClaimCard(),retainCard()]],
    ['repechage',L('Repêchage et keepers','Draft & keepers'),[drCard,draftAdminCards(dy),releaseCard()]],
    ['saison',L('Saison et données','Season & data'),[newSeasonCard(),seasonImportCard(),backupCard(),lineupImportCard()]],
    ['guide',L('Guide','Guide'),[guideCard()]]
  ];
  var cur=SUB.filter(function(s){return s[0]===ui.bsub;})[0]||SUB[0];
  var bar=h('div',{class:'row',style:'margin-bottom:12px;gap:6px;flex-wrap:wrap'},SUB.map(function(s){
    return h('button',{class:'btn'+(s===cur?'':' sec'),'aria-pressed':s===cur?'true':'false',onclick:function(){ui.bsub=s[0];render();}},s[1]);}));
  return h('div',null,bar,[].concat.apply([],cur[2]));
}

