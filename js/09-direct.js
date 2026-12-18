'use strict';
/* ---------- En direct : points de la soirée (ESPN, gratuit) ---------- */
function L(fr,en){return LANG==='en'?en:fr;}
var LV={nn:-1,want:'',again:false,date:'',ev:[],st:new Map(),ts:0,try0:0,err:'',busy:false,cache:{}};
var ESPN='https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/';
var EAB={NJ:'NJD',SJ:'SJS',LA:'LAK',TB:'TBL',UTAH:'UTA'};
function nab(x){return EAB[x]||x;}
function nhlUrl(a,hm,dt){
  var g=null,A=nab(a),H=nab(hm);dt=String(dt||'').replace(/-/g,'');dt=dt.slice(0,4)+'-'+dt.slice(4,6)+'-'+dt.slice(6);
  (S.games||[]).forEach(function(x){if(x.a===A&&x.h===H&&(!g||x.d===dt))g=x;});
  if(!g)return 'https://www.nhl.com/scores/'+dt;
  var d=g.d.split('-');
  return 'https://www.nhl.com/gamecenter/'+g.a.toLowerCase()+'-vs-'+g.h.toLowerCase()+'/'+d[0]+'/'+d[1]+'/'+d[2]+'/'+g.id+'#game='+g.id+',game_state=final,lock_state=final,game_tab=box';
}
function nrm(x){return String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\./g,'').replace(/[^a-z ]/g,' ').replace(/\b(jr|sr|ii|iii)\b/g,'').replace(/\s+/g,' ').trim();}
function eveDate(){
  var d=new Date(Date.now()-10*3600*1000),p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
  return p.replace(/-/g,'');
}
/* le pool s'arrête à la fin de la saison régulière : les matchs des séries ne comptent pas (date AAAAMMJJ) */
function afterSeason(d){var e=S.cfg&&S.cfg.seasonEnd;return !!e&&String(d)>e.replace(/-/g,'');}
function viewDate(){var b=eveDate(),o=ui.ldOff||0;if(!o)return b;var d=new Date(Date.UTC(+b.slice(0,4),+b.slice(4,6)-1,+b.slice(6,8)+o));function z(n){return (n<10?'0':'')+n;}return d.getUTCFullYear()+z(d.getUTCMonth()+1)+z(d.getUTCDate());}
function liveDay(o){ui.ldOff=o;LV.err='';render();}
function skPtsG(g,a){var c=SC();return g*c.gGoal+a*c.gAssist;}
function toiSec(x){var m=/^(\d+):(\d+)$/.exec(x||'');return m?(+m[1])*60+(+m[2]):0;}
function activeNames(){
  var m=new Map();
  S.teams.forEach(function(_,tid){teamStat(tid).act.forEach(function(i){var p=S.catalog.get(i);if(!p)return;var k=nrm(p.n);if(!m.has(k))m.set(k,[]);m.get(k).push({tid:tid,pid:i,t:p.t,pos:p.pos});});});
  return m;
}
function parseGame(sum,ev,names,out){
  var fin=ev.state==='post',teams=(sum.boxscore&&sum.boxscore.players)||[];
  var sc={};ev.comp.forEach(function(c){sc[c.ab]=+c.score||0;});
  teams.forEach(function(t){
    var ab=nab(t.team.abbreviation),opp=ev.comp.filter(function(c){return c.ab!==ab;})[0],me2=sc[ab]||0,op=opp?sc[opp.ab]:0;
    (t.statistics||[]).forEach(function(g){
      var isG=g.name==='goalies',ki=g.keys||[];
      var gi=ki.indexOf('goals'),ai=ki.indexOf('assists'),ga=ki.indexOf('goalsAgainst'),ti=ki.indexOf('timeOnIce');
      var maxToi=0;
      if(isG)(g.athletes||[]).forEach(function(a){maxToi=Math.max(maxToi,toiSec(a.stats[ti]));});
      (g.athletes||[]).forEach(function(a){
        var k=nrm(a.athlete.displayName),c=names.get(k);if(!c)return;
        var hit=c.filter(function(x){return x.t===ab;})[0]||c[0];
        var gl=gi>=0?(+a.stats[gi]||0):0,as=ai>=0?(+a.stats[ai]||0):0,pts=isG?skPtsG(gl,as):skPts(gl,as,gl>=3),note='';
        if(isG){
          var tsec=toiSec(a.stats[ti]),gaa=ga>=0?(+a.stats[ga]||0):0;
          if(fin&&me2>op&&tsec>=maxToi&&tsec>0){pts+=/OT|SO/i.test(ev.detail||'')?SC().otWin:SC().win;note='V';}
          if(fin&&gaa===0&&tsec>=59*60){pts+=SC().so;note=(note?note+' ':'')+'BL';}
        }
        out.set(hit.pid,{tid:hit.tid,g:gl,a:as,pts:pts,note:note,ev:ev.id,live:ev.state==='in'});
      });
    });
  });
}
function loadLive(){
  if(LV.busy){LV.again=true;return Promise.resolve();}
  LV.busy=true;LV.try0=Date.now();var date=viewDate(),names=activeNames();LV.nn=names.size;LV.want=date;
  return fetch(ESPN+'scoreboard?dates='+date,{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('ESPN '+r.status);return r.json();}).then(function(sb){
    var evs=(sb.events||[]).map(function(e){var c=(e.competitions&&e.competitions[0])||{};
      return {id:e.id,state:e.status.type.state,detail:e.status.type.shortDetail,date:e.date,comp:(c.competitors||[]).map(function(x){return {ab:nab(x.team.abbreviation),score:x.score,home:x.homeAway==='home'};})};});
    if(afterSeason(date))evs=[];
    var todo=evs.filter(function(e){return e.state==='in'||(e.state==='post'&&!LV.cache[e.id]);});
    return Promise.all(todo.map(function(e){return fetch(ESPN+'summary?event='+e.id,{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(j){if(j&&e.state==='post')LV.cache[e.id]=j;e.sum=j;}).catch(function(){});})).then(function(){
      var out=new Map();
      evs.forEach(function(e){var sum=e.state==='post'?LV.cache[e.id]:e.sum;if(sum&&(e.state==='in'||e.state==='post'))parseGame(sum,e,names,out);});
      LV.date=date;LV.ev=evs;LV.st=out;LV.ts=Date.now();LV.err='';if(!(ui.ldOff||0))LV.flag=evs.some(function(e){return e.state==='in';});updateNavDot();
    });
  }).catch(function(e){LV.err=L('Impossible de joindre ESPN pour le moment (','Cannot reach ESPN right now (')+e.message+').';}).then(function(){LV.busy=false;if(LV.again){LV.again=false;loadLive();return;}if(ui.tab==='direct'||ui.tab==='classement'||ui.tab==='repechage'||ui.tab==='bettman')sched();});
}
/* pastille rouge sur l'onglet « En direct » dès qu'un match est en cours, sans ouvrir l'onglet */
function updateNavDot(){
  var b=document.querySelector('#nav [data-tab=direct]');if(!b)return;
  var d=b.querySelector('.livedot');
  if(LV.flag&&!d){d=document.createElement('span');d.className='livedot';d.title=L('Des matchs sont en cours','Games in progress');b.insertBefore(d,b.firstChild);}
  else if(!LV.flag&&d)d.remove();
}
function pollLiveFlag(){
  if(document.hidden||ui.season!=='cur')return;
  if(ui.tab==='direct'){LV.flag=LV.ev.some(function(e){return e.state==='in';});updateNavDot();return;}
  if(afterSeason(eveDate())){LV.flag=false;updateNavDot();return;}
  fetch(ESPN+'scoreboard?dates='+eveDate(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(sb){
    if(!sb)return;LV.flag=(sb.events||[]).some(function(e){return e.status&&e.status.type&&e.status.type.state==='in';});updateNavDot();
  }).catch(function(){});
}
function liveTick(){
  if(document.hidden||(ui.tab!=='direct'&&ui.tab!=='classement')||ui.season!=='cur')return;
  var live=LV.ev.some(function(e){return e.state==='in';}),age=Date.now()-LV.try0;
  if(!LV.try0||(live&&age>40000)||(!live&&age>240000))loadLive();
}
function vLive(){
  if(!LV.try0||Date.now()-LV.try0>60000||activeNames().size!==LV.nn||LV.want!==viewDate())loadLive();
  function evById(id){return LV.ev.filter(function(e){return e.id===id;})[0];}
  function preOf(ab){return LV.ev.filter(function(e){return e.state==='pre'&&e.comp.some(function(c){return c.ab===ab;});})[0];}
  var teams=[];
  S.teams.forEach(function(t,id){
    var st=teamStat(id),rows=[],tot=0,n=0;
    st.act.forEach(function(i){
      var p=S.catalog.get(i);if(!p)return;
      var r=LV.st.get(i),pe=null;
      if(r){tot+=r.pts;n++;rows.push({p:p,r:r,ev:evById(r.ev),k:r.live?1:0});}
      else if((pe=preOf(p.t))){n++;rows.push({p:p,r:null,ev:pe,k:2});}
    });
    rows.sort(function(a,b){var pa=a.r?a.r.pts:-1,pb=b.r?b.r.pts:-1;return pb-pa||a.k-b.k||a.p.n.localeCompare(b.p.n);});
    teams.push({id:id,t:t,rows:rows,n:n,tot:tot});
  });
  teams.sort(function(a,b){return b.tot-a.tot||tname(a.id).localeCompare(tname(b.id));});
  var nLive=LV.ev.filter(function(e){return e.state==='in';}).length;
  var strip=LV.ev.length?LV.ev.map(function(e){
    var a=e.comp.filter(function(c){return !c.home;})[0],hm=e.comp.filter(function(c){return c.home;})[0];if(!a||!hm)return null;
    var stt=e.state==='in'?e.detail:e.state==='post'?'Final':new Date(e.date).toLocaleTimeString(loc(),{hour:'2-digit',minute:'2-digit',timeZone:'America/Toronto'});
    return h('a',{class:'gm'+(e.state==='in'?' on':''),href:nhlUrl(a.ab,hm.ab,LV.date),target:'_blank',rel:'noopener',title:L('Voir le boxscore sur NHL.com','Open the box score on NHL.com')},h('b',null,a.ab+' '+(e.state==='pre'?'':a.score)+'  @  '+hm.ab+' '+(e.state==='pre'?'':hm.score)),h('div',{class:'st'},(e.state==='in'?'● ':'')+stt));
  }):h('div',{class:'empty'},LV.ts?tr('Aucun match pour cette soirée.'):tr('Chargement…'));
  var cards=teams.map(function(x,i){
    var lines=x.rows.map(function(o){
      var e=o.ev,stt='';
      if(e){stt=e.state==='in'?L('en cours · ','live · ')+e.detail:e.state==='post'?L('terminé','final'):L('à venir · ','upcoming · ')+new Date(e.date).toLocaleTimeString(loc(),{hour:'2-digit',minute:'2-digit',timeZone:'America/Toronto'});}
      var det=!o.r?'':o.p.pos==='G'?(o.r.note?(LANG==='en'?o.r.note.replace('V','W').replace('BL','SO'):o.r.note):'—'):(o.r.g+(LANG==='en'?' G · ':' B · ')+o.r.a+' A');
      return h('div',{class:'lvr',style:o.r&&o.r.pts>0?'':'opacity:.78'},h('span',{class:'nm'},h('b',null,o.p.n),' ',h('span',{class:'gm2'},o.p.t+(stt?' · '+stt:''))),h('span',{class:'gm2'},det),h('span',{class:'pp'},o.r?r1(o.r.pts):'—'));
    });
    return h('div',{class:'card',style:'border-left:5px solid '+tcol(x.id)},
      h('div',{class:'lvh'},h('span',{class:'mute'},String(i+1)),dot(x.id),h('strong',{style:'font-size:16px'},x.t.name),h('span',{class:'lvt'},'+'+r1(x.tot))),
      lines.length?lines:h('div',{class:'lvz'},tr('Aucun joueur actif ne joue ce soir.')));
  });
  return h('div',null,
    h('div',{class:'card'},h('h2',{style:'display:flex;align-items:center;justify-content:space-between;gap:8px'},h('button',{class:'btn sec sm',title:L('Journée précédente','Previous day'),onclick:function(){liveDay((ui.ldOff||0)-1);}},'◀'),h('span',{style:'flex:1;text-align:center'},nLive?h('span',null,h('span',{class:'livedot'}),L('En direct — ','Live — '),LANG==='en'?nLive+(nLive>1?' games in progress':' game in progress'):nLive+(nLive>1?' matchs en cours':' match en cours')):((ui.ldOff||0)?L('Matchs du ','Games on '):L('Soirée du ','Tonight, '))+(LV.date?LV.date.slice(0,4)+'-'+LV.date.slice(4,6)+'-'+LV.date.slice(6):'')+((ui.ldOff||0)===-1?L(' (hier)',' (yesterday)'):(ui.ldOff||0)===1?L(' (demain)',' (tomorrow)'):'')),
        (ui.ldOff||0)?h('button',{class:'btn sm',onclick:function(){liveDay(0);}},L('Aujourd\'hui','Today')):null,
        h('button',{class:'btn sec sm',title:L('Journée suivante','Next day'),onclick:function(){liveDay((ui.ldOff||0)+1);}},'▶')),
      h('div',{class:'lvg'},strip),
      h('p',{class:'mute',style:'font-size:12px;margin:0;padding:0 14px 12px'},L("Source : ESPN, actualisé automatiquement","Source: ESPN, updated automatically")+(LV.ts?L(' · dernière mise à jour ',' · last update ')+new Date(LV.ts).toLocaleTimeString(loc(),{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'')+L(". Ces points s'ajoutent au classement quand la LNH publie ses statistiques officielles.",". These points are added to the standings when the NHL publishes its official stats."))),
    LV.err?h('div',{class:'banner'},LV.err):null,
    cards);
}

