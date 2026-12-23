'use strict';
/* ---------- repêchage ---------- */
function pickYears(l){var m=/^(\d{4})-(\d{2})$/.exec(l||(S.cfg&&S.cfg.season)||'2026-27');var a=m?+m[1]+1:2027;return [a,a+1];}
function dYear(){var ys=pickYears();return ys.indexOf(ui.dy)>=0?ui.dy:ys[0];}
function dDoc(y){return (S.draft&&S.draft['y'+y])||{};}
function dRounds(y){var m=0;Object.keys(S.picks.o||{}).forEach(function(k){var x=/^y(\d+)_r(\d+)_/.exec(k);if(x&&+x[1]===y&&+x[2]>m)m=+x[2];});return m||11;}
function dStandOrder(){ /* même total que le classement : points de la LNH + points du jour en direct */
  if(typeof loadLive==='function'&&ui.season==='cur'&&(!LV.try0||Date.now()-LV.try0>60000))loadLive();
  var a=[];S.teams.forEach(function(_,id){var st=teamStat(id);a.push({id:id,st:st,tp:st.pts+(typeof dayPts==='function'?dayPts(id):0)});});
  a.sort(function(x,y){return x.tp-y.tp||y.st.sal-x.st.sal||tname(x.id).localeCompare(tname(y.id));});
  return a.map(function(x){return x.id;});
}
function dOrder(y){
  var d=dDoc(y),ids=[];S.teams.forEach(function(_,id){ids.push(id);});
  if(!d.order||!d.order.length)return dStandOrder();
  var o=d.order.filter(function(t){return ids.indexOf(t)>=0;});
  ids.forEach(function(t){if(o.indexOf(t)<0)o.push(t);});
  return o;
}
/* loterie : les choix 1 à 3 de la 1re ronde sont échangeables entre les 3 dernières équipes */
function dLotOrder(y){
  var d=dDoc(y),ord=dOrder(y),top=ord.slice(0,3),lot=d.lot;
  if(lot&&lot.length===3&&top.length===3&&lot.every(function(t){return top.indexOf(t)>=0;})&&lot[0]!==lot[1]&&lot[1]!==lot[2]&&lot[0]!==lot[2])return lot.concat(ord.slice(3));
  return ord;
}
function dSlots(y){
  var d=dDoc(y),ord=dOrder(y),R=dRounds(y),N=ord.length,out=[];
  for(var r=1;r<=R;r++){
    var seq=r===1?dLotOrder(y):ord,row=[];
    seq.forEach(function(orig,j){
      var key='y'+y+'_r'+r+'_'+orig,own=(S.picks.o&&S.picks.o[key])||orig;
      row.push({r:r,j:j,n:(r-1)*N+j+1,key:key,orig:orig,owner:own,sel:(d.sel||{})[key]||null});
    });
    out.push(row);
  }
  return out;
}
function dNext(y){
  var sl=dSlots(y),f=null;
  sl.forEach(function(row){row.forEach(function(x){if(!f&&!x.sel&&S.teams.has(x.owner))f=x;});});
  return f;
}
function dDeck(y,k){
  var n=dNext(y),out=[],seen=false;if(!n)return out;
  dSlots(y).forEach(function(row){row.forEach(function(x){if(out.length<k&&seen&&!x.sel&&S.teams.has(x.owner))out.push(x);if(x.key===n.key)seen=true;});});
  return out;
}
function dDeckEl(y,big){var l=dDeck(y,2);if(!l.length)return null;
  var kids=[L('Ensuite : ','Next: ')];
  l.forEach(function(x,i){if(i)kids.push(h('span',{class:'mute'},' › '));kids.push(dot(x.owner),tnl(x.owner),h('span',{class:'mute'},' #'+x.n));});
  return h('span',{class:'ddeck'+(big?' big':'')},kids);}
function draftPlayer(y,slot,p){
  act(function(){
    var tid=slot.owner;if(!S.teams.has(tid))throw new Error('Équipe introuvable.');
    if(OWN.has(p.id))throw new Error('Ce joueur appartient déjà à '+tname(OWN.get(p.id))+'.');
    var st=teamStat(tid);
    return db.doc('rosters/'+tid).set(pack(tid,st.ids.concat([p.id]),st.act,false)).then(function(){
      var d=Object.assign({},dDoc(y));d.sel=Object.assign({},d.sel);d.sel[slot.key]={pid:p.id,tid:tid,at:new Date().toISOString()};d.last={key:slot.key,tid:tid,next:null};dSlots(y).forEach(function(row){row.forEach(function(x){if(!d.last.next&&x.key!==slot.key&&!x.sel&&S.teams.has(x.owner))d.last.next={key:x.key,tid:x.owner,r:x.r,n:x.n};});});
      return db.doc('draft/y'+y).set(d);
    }).then(function(){return logTx('draft',tid,'Repêchage '+y+' · ronde '+slot.r+' · choix '+slot.n+' : '+tname(tid)+' repêche '+p.n);});
  },p.n+' repêché.');
}
function undoDraft(y,slot){
  act(function(){
    var sel=slot.sel,tid=sel.tid,chain=Promise.resolve();
    if(S.rx.has(tid)){var st=teamStat(tid);if(st.ids.indexOf(sel.pid)>=0)chain=db.doc('rosters/'+tid).set(pack(tid,st.ids.filter(function(i){return i!==sel.pid;}),st.act,false));}
    return chain.then(function(){var d=Object.assign({},dDoc(y));d.sel=Object.assign({},d.sel);delete d.sel[slot.key];d.rst=new Date().toISOString();return db.doc('draft/y'+y).set(d);});
  },'Choix annulé.');
}
function saveDraftCfg(y,patch,msg){return act(function(){return db.doc('draft/y'+y).set(Object.assign({},dDoc(y),patch));},msg||'Ordre enregistré.');}
/* chronomètre du repêchage : début + temps limite par choix (le décompte repart à chaque choix) */
function dClock(y){
  var d=dDoc(y),secs=+d.secs||0,st=d.start?(Date.parse(d.start)||0):0,now=Date.now();
  if(!dNext(y))return {s:'done'};
  if(st&&now<st)return {s:'pre',left:Math.ceil((st-now)/1000)};
  if(!secs)return {s:'off'};
  var o=st,lat='';
  dSlots(y).forEach(function(row){row.forEach(function(x){if(x.sel&&String(x.sel.at||'')>lat)lat=String(x.sel.at);});});
  [lat,d.rst||''].forEach(function(v){var m=v?(Date.parse(v)||0):0;if(m>o)o=m;});
  if(!o)return {s:'idle',left:secs};
  var left=Math.ceil((o+secs*1000-now)/1000);
  return left>0?{s:'run',left:left}:{s:'late',left:0,over:-left};
}
function fmtClk(s){s=Math.max(0,s);var hh=Math.floor(s/3600),mm=Math.floor(s%3600/60),ss=s%60;return (hh?hh+':'+String(mm).padStart(2,'0'):mm)+':'+String(ss).padStart(2,'0');}
function dClockFill(el){
  var c=dClock(+el.getAttribute('data-y')),t='',cl='dcd'+(el.className.indexOf('big')>=0?' big':'');
  if(c.s==='pre'){t=L('Début du repêchage dans ','Draft starts in ')+fmtClk(c.left);cl+=' pre';}
  else if(c.s==='idle'){t='⏱ '+fmtClk(c.left);cl+=' pre';}
  else if(c.s==='run'){t='⏱ '+fmtClk(c.left);if(c.left<=10)cl+=' low';}
  else if(c.s==='late'){t='⏱ 0:00 · '+L('temps écoulé','time is up')+' (+'+fmtClk(c.over)+')';cl+=' late';}
  if(el.textContent!==t)el.textContent=t;
  if(el.className!==cl)el.className=cl;
}
function dClockEl(y,big){var el=h('span',{class:'dcd'+(big?' big':''),'data-y':y});dClockFill(el);return el;}
setInterval(function(){document.querySelectorAll('.dcd').forEach(dClockFill);},1000);

/* ---------- repêchage à distance : le commissaire active des équipes, leur gérant choisit lui-même à son tour ---------- */
function dRemote(y){return dDoc(y).remote||[];}
function dRemoteOk(y){ /* est-ce à moi de choisir, depuis mon compte ? */
  var n=dNext(y);if(!n||!me.tid||n.owner!==me.tid)return null;
  if(dRemote(y).indexOf(me.tid)<0)return null;
  var c=dClock(y);if(c.s==='pre')return null;
  return n;
}
function dRemoteAdminCard(y){
  var cur=dRemote(y),all=[];S.teams.forEach(function(_,id){all.push(id);});
  function save(list,msg){saveDraftCfg(y,{remote:list},msg);}
  return h('div',{class:'card'},h('h2',null,L('Repêchage à distance ','Remote drafting ')+y),
    h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},L('Les gérants cochés peuvent choisir eux-mêmes leur joueur, depuis leur compte (téléphone inclus), quand c\'est le tour de leur équipe. Les autres équipes sont saisies par le commissaire.','Checked managers can pick their own player from their account (phone included) when it is their team\'s turn. Other teams are entered by the commissioner.')),
    h('div',{class:'row',style:'margin-bottom:8px'},
      h('button',{class:'btn sec sm',disabled:busy,onclick:function(){save(all,L('Toutes les équipes sont activées.','All teams enabled.'));}},L('Tous','All')),
      h('button',{class:'btn sec sm',disabled:busy,onclick:function(){save([],L('Repêchage à distance désactivé.','Remote drafting disabled.'));}},L('Aucun','None'))),
    h('div',{class:'row',style:'gap:6px 14px;flex-wrap:wrap'},all.map(function(id){
      var on=cur.indexOf(id)>=0;
      return h('label',{style:'display:flex;flex-direction:row;align-items:center;gap:6px;font-size:14px;font-weight:400;color:var(--ink)'},
        h('input',{type:'checkbox',checked:on,disabled:busy,onchange:function(e){save(e.target.checked?cur.concat([id]):cur.filter(function(t){return t!==id;}),null);}}),dot(id),tname(id));
    })));
}
function dRemotePickCard(y){
  var n=dRemoteOk(y);if(!n)return null;
  var host=h('div'),inp;
  var body=function(){
    host.textContent='';
    var raw=(ui.dq||'').trim();
    if(raw.length<2){host.append(h('div',{class:'mute'},L('Tape au moins 2 lettres du nom du joueur.','Type at least 2 letters of the player\'s name.')));return;}
    var q=slug(raw).replace(/-/g,''),res=[];
    S.catalog.forEach(function(p){if(OWN.has(p.id))return;if(slug(p.n).replace(/-/g,'').indexOf(q)<0)return;res.push(p);});
    res=res.sort(function(a,b){return b.pts-a.pts;}).slice(0,8);
    if(!res.length){host.append(h('div',{class:'mute'},L('Aucun joueur libre trouvé.','No free player found.')));return;}
    res.forEach(function(p){
      var arm=armed==='dr'+p.id;
      host.append(h('div',{class:'pick'},h('span',{class:'g'},p.n+' · '+p.pos+' · '+p.t),h('span',{class:'mute'},money(p.s)+' · '+(projActive()&&projOf(p)?projTxt(p):p.pts+' pts')),
        h('button',{class:'btn sm'+(arm?' red':''),disabled:busy,onclick:function(){
          if(!arm){armed='dr'+p.id;render();return;}
          armed=null;var nx=dRemoteOk(y);if(!nx||nx.key!==n.key){toast(L('Ce n\'est plus ton tour.','It is no longer your turn.'),true);render();return;}
          draftPlayer(y,nx,p);ui.dq='';}},arm?L('Confirmer','Confirm'):L('Repêcher','Draft'))));
    });
  };
  inp=h('input',{type:'search',placeholder:L('Nom du joueur…','Player name…'),value:ui.dq||'','data-live':'1',oninput:function(e){ui.dq=e.target.value;body();}});
  body();
  return h('div',{class:'card',style:'border:2px solid var(--ok,#2a9d4a)'},h('h2',null,'🏒 '+L('C\'est ton tour de repêcher !','It\'s your turn to draft!')),
    h('div',{style:'margin-bottom:8px'},h('strong',null,L('Ronde ','Round ')+n.r+' · '+L('choix #','pick #')+n.n),n.owner!==n.orig?h('span',{class:'mute'},' ('+L('choix de ','pick of ')+onm(n.orig)+')'):null),
    dClockEl(y,true),h('label',null,L('Chercher un joueur','Search a player'),inp),host);
}
function draftAdminCards(y){
  var slots=dSlots(y),nxt=dNext(y),ord=dOrder(y),d=dDoc(y);
  var cards=[];
  /* carte commissaire */
  if(me.admin){
    cards.push(dRemoteAdminCard(y));
    var sd='',stm='';
    if(d.start){var dt=new Date(d.start);if(!isNaN(dt)){sd=dt.toLocaleDateString('en-CA',{timeZone:'America/Toronto'});stm=dt.toLocaleTimeString('en-GB',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'});}}
    var fD=h('input',{type:'date',value:sd,style:'width:160px'}),fT=h('input',{type:'time',value:stm,style:'width:120px'}),fS=h('input',{type:'number',min:0,step:5,value:d.secs||0,style:'width:100px'});
    cards.push(h('div',{class:'card'},h('h2',null,'Commissaire : chronomètre du repêchage '+y),
      h('div',{class:'row'},h('label',null,'Date de début',fD),h('label',null,'Heure de départ (heure de Toronto)',fT),h('label',null,'Temps par choix (secondes, 0 = sans limite)',fS),
        h('button',{class:'btn',disabled:busy,onclick:function(){
          var s=Math.max(0,parseInt(fS.value,10)||0),ok=/^\d{4}-\d{2}-\d{2}$/.test(fD.value)&&/^\d{2}:\d{2}$/.test(fT.value);
          saveDraftCfg(y,{start:ok?fD.value+'T'+fT.value+':00'+torOff(fD.value):'',secs:s,rst:''},'Chronomètre enregistré.');}},'Enregistrer'),
        h('button',{class:'btn sec',disabled:busy,onclick:function(){saveDraftCfg(y,{rst:new Date().toISOString()},'Décompte redémarré.');}},'Redémarrer le décompte')),
      h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},'Avant l\'heure de départ, un décompte vers le début s\'affiche. Ensuite, le temps par choix repart à zéro après chaque choix. Le décompte est visible sur la page du repêchage et en mode écran ; il ne passe pas le tour automatiquement.'),
      h('div',{style:'margin-top:6px'},dClockEl(y))));
    var cur=ui.dslot?(function(){var f=null;slots.forEach(function(row){row.forEach(function(x){if(x.key===ui.dslot)f=x;});});return f;})():null;
    var target=(cur&&!cur.sel)?cur:nxt;
    var host=h('div');
    var body=function(){
      host.textContent='';
      if(!target){host.append(h('div',{class:'mute'},'Tous les choix sont faits.'));return;}
      var q=slug(ui.dq||'').replace(/-/g,'');
      var res=[];
      S.catalog.forEach(function(p){if(OWN.has(p.id))return;if(q.length>=2&&slug(p.n).replace(/-/g,'').indexOf(q)<0)return;if(q.length<2)return;res.push(p);});
      res=res.sort(function(a,b){return b.pts-a.pts;}).slice(0,8);
      if((ui.dq||'').trim().length<2){host.append(h('div',{class:'mute'},'Tape au moins 2 lettres du nom du joueur.'));return;}
      if(!res.length){host.append(h('div',{class:'mute'},'Aucun joueur libre trouvé.'));return;}
      res.forEach(function(p){
        host.append(h('div',{class:'pick'},h('span',{class:'g'},p.n+' · '+p.pos+' · '+p.t),h('span',{class:'mute'},money(p.s)+' · '+(projActive()&&projOf(p)?projTxt(p):p.pts+' pts')),
          h('button',{class:'btn sm',disabled:busy,onclick:function(){draftPlayer(y,target,p);ui.dq='';}},'Repêcher')));
      });
    };
    var inp=h('input',{type:'search',placeholder:'Nom du joueur…',value:ui.dq||'','data-live':'1',oninput:function(e){ui.dq=e.target.value;body();}});
    body();
    cards.push(h('div',{class:'card'},h('h2',null,'Commissaire : saisir le choix'),
      target?h('div',{style:'margin-bottom:10px'},
        h('div',null,h('strong',null,'Ronde '+target.r+' · choix #'+target.n),' — ',dot(target.owner),tnl(target.owner),target.owner!==target.orig?h('span',{class:'mute'},' (choix de '+onm(target.orig)+')'):null),
        dClockEl(y),dDeckEl(y),h('div',{class:'mute',style:'font-size:12px'},'Le joueur est ajouté automatiquement au banc de cette équipe.')):null,
      h('label',null,'Chercher un joueur',inp),host));
    var lotCur=dLotOrder(y).slice(0,3),lotTeams=ord.slice(0,3);
    cards.push(h('div',{class:'card'},h('h2',null,'Commissaire : loterie 1re ronde '+y),
      h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},'Les choix 1, 2 et 3 de la première ronde sont échangeables entre les 3 dernières équipes du classement. Changer un choix échange sa place avec celle de l\'équipe qui l\'avait. Les autres rondes gardent l\'ordre normal.'),
      lotCur.map(function(t,i){
        var sel=h('select',{disabled:busy,onchange:function(e){var nt=e.target.value,nl=lotCur.slice(),j=nl.indexOf(nt);nl[j]=nl[i];nl[i]=nt;saveDraftCfg(y,{lot:nl});}},lotTeams.map(function(x){return h('option',{value:x,selected:x===t},tname(x));}));
        return h('div',{class:'row',style:'align-items:center;margin-bottom:6px'},h('span',{style:'width:70px'},'Choix #'+(i+1)),sel);
      }),
      h('button',{class:'btn sec sm',disabled:busy||!(d.lot&&d.lot.length),onclick:function(){saveDraftCfg(y,{lot:[]});}},'Réinitialiser (classement inversé)')));
    var ordRows=ord.map(function(t,i){
      return h('div',{class:'row',style:'align-items:center;margin-bottom:4px'},h('span',{style:'width:24px'},String(i+1)),h('span',{style:'min-width:170px'},dot(t),tnl(t,1)),
        h('button',{class:'btn sec sm',disabled:busy||i===0,onclick:function(){var o=ord.slice();o.splice(i,1);o.splice(i-1,0,t);saveDraftCfg(y,{order:o});}},'▲'),
        h('button',{class:'btn sec sm',disabled:busy||i===ord.length-1,onclick:function(){var o=ord.slice();o.splice(i,1);o.splice(i+1,0,t);saveDraftCfg(y,{order:o});}},'▼'));
    });
    cards.push(h('div',{class:'card'},h('h2',null,'Commissaire : ordre du repêchage '+y),
      h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},d.order&&d.order.length?'Ordre personnalisé.':'Par défaut : classement inversé (la dernière équipe repêche en premier).'),
      h('div',{style:'margin-top:8px'},ordRows),
      h('button',{class:'btn sec sm',disabled:busy||!(d.order&&d.order.length),onclick:function(){saveDraftCfg(y,{order:[]});}},'Réinitialiser (classement inversé)')));
  }
  return cards;
}
var DB={lastAt:undefined,ann:null,tm:null};
function dbClose(){ui.dboard=false;DB.lastAt=undefined;DB.ann=null;document.body.style.overflow='';var o=document.getElementById('dboard');if(o)o.remove();var a=document.getElementById('dann');if(a)a.remove();}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&ui.dboard)dbClose();});
function dShort(n){n=String(n||'');var i=n.indexOf(' ');if(i<0)return n;var f=n.slice(0,i),r=n.slice(i+1);return (f.indexOf('.')>=0?f:f.charAt(0)+'.')+' '+r;}
function openDPick(y,slot){
  if(!me.admin||slot.sel)return;
  var old=document.getElementById('dpick');if(old)old.remove();
  var q='',host=h('div',{style:'margin-top:8px'});
  function close(){var o=document.getElementById('dpick');if(o)o.remove();}
  function body(){
    host.textContent='';
    var qq=slug(q).replace(/-/g,'');
    if(qq.length<2){host.append(h('div',{class:'mute'},L('Tape au moins 2 lettres du nom du joueur.','Type at least 2 letters of the player name.')));return;}
    var res=[];S.catalog.forEach(function(p){if(OWN.has(p.id))return;if(slug(p.n).replace(/-/g,'').indexOf(qq)<0)return;res.push(p);});
    res=res.sort(function(a,b){return b.pts-a.pts;}).slice(0,8);
    if(!res.length){host.append(h('div',{class:'mute'},L('Aucun joueur libre trouvé.','No free player found.')));return;}
    res.forEach(function(p){host.append(h('div',{class:'pk2'},h('span',null,h('strong',null,p.n),' · '+p.pos+' · '+p.t),h('span',{class:'mute'},p.pts+' pts'),
      h('button',{class:'btn',disabled:busy,onclick:function(){close();draftPlayer(y,slot,p);}},L('Repêcher','Draft'))));});
  }
  var inp=h('input',{type:'search',placeholder:L('Nom du joueur…','Player name…'),autocomplete:'off',oninput:function(e){q=e.target.value;body();},onkeydown:function(e){if(e.key==='Escape'){e.stopPropagation();close();}}});
  var pk=h('div',{id:'dpick',onclick:function(e){if(e.target===pk)close();}},h('div',{class:'pb'},
    h('h3',null,L('Ronde '+slot.r+' · choix #'+slot.n+' — ','Round '+slot.r+' · pick #'+slot.n+' — '),dot(slot.owner),tnl(slot.owner,1)),inp,host,
    h('div',{style:'text-align:right;margin-top:10px'},h('button',{class:'btn sec',onclick:close},L('Annuler','Cancel')))));
  document.body.append(pk);body();setTimeout(function(){inp.focus();},50);
}
function drawBoard(){
  var old=document.getElementById('dboard');
  if(!ui.dboard||!S.catalog.size){if(old)old.remove();var oa=document.getElementById('dann');if(oa)oa.remove();document.body.style.overflow='';return;}
  var y=dYear(),slots=dSlots(y),nxt=dNext(y),done=0,total=0,latest=null;
  slots.forEach(function(row){row.forEach(function(x){total++;if(x.sel){done++;if(!latest||String(x.sel.at||'')>String(latest.sel.at||''))latest=x;}});});
  var lat=latest?String(latest.sel.at||''):'';
  if(DB.lastAt===undefined)DB.lastAt=lat;
  else if(lat>DB.lastAt){DB.lastAt=lat;DB.ann={key:latest.key,until:Date.now()+6000};clearTimeout(DB.tm);DB.tm=setTimeout(function(){DB.ann=null;drawBoard();},6100);}
  else if(lat<DB.lastAt)DB.lastAt=lat;
  var prevScroll=old?old.scrollTop:0;
  var ov=h('div',{id:'dboard'});
  var cols=slots.length;
  ov.append(h('div',{class:'dh'},h('h1',null,L('Repêchage ','Draft ')+y+' · '+S.cfg.name),
    h('div',{class:'dnx'},nxt?[L('Au tour de : ','On the clock: '),dot(nxt.owner),tnl(nxt.owner),h('span',{class:'mute'},L('  · ronde '+nxt.r+' · choix #'+nxt.n,'  · round '+nxt.r+' · pick #'+nxt.n)),dClockEl(y,true),dDeckEl(y,true)]:h('strong',null,L('Repêchage terminé !','Draft complete!'))),
    h('span',{class:'mute',style:'font-size:clamp(12px,1.3vw,22px)'},done+'/'+total),
    me.admin&&latest?h('button',{class:'btn sec',disabled:busy,onclick:function(){if(confirm(L('Annuler le dernier choix ('+tname(latest.owner)+' : '+pname(latest.sel.pid)+') ?','Undo the last pick ('+tname(latest.owner)+': '+pname(latest.sel.pid)+')?')))undoDraft(y,latest);}},'↶ '+L('Annuler le dernier choix','Undo last pick')):null,
    h('button',{class:'btn sec',onclick:dbClose},'✕ '+L('Quitter','Exit'))));
  var grid=h('div',{class:'dg',style:'grid-template-columns:repeat('+cols+',minmax(0,1fr));grid-template-rows:auto repeat('+(slots[0]?slots[0].length:1)+',minmax(0,1fr))'});
  slots.forEach(function(row,ri){
    var col=h('div',{class:'dcol'},h('div',{class:'dr'},L('Ronde ','Round ')+(ri+1)));
    row.forEach(function(x){
      var p=x.sel?S.catalog.get(x.sel.pid):null,isNext=nxt&&nxt.key===x.key,isLast=latest&&latest.key===x.key;
      col.append(h('div',{class:'dc'+(x.sel?'':' empty')+(isNext?' dnx2':'')+(isLast?' dlast':'')+(me.admin&&!x.sel?' dclk':''),onclick:(me.admin&&!x.sel)?function(){openDPick(y,x);}:null,title:(me.admin&&!x.sel)?L('Cliquer pour choisir un joueur','Click to pick a player'):null},
        h('div',{class:'dt'},h('span',null,'#'+x.n),dot(x.owner),h('span',{class:'dtn'},tnl(x.owner,1)),x.owner!==x.orig?h('span',{class:'dvia'},'('+(logoOf(x.orig)||onm(x.orig))+')'):null),
        h('div',{class:'dp'},x.sel?dShort(p?p.n:pname(x.sel.pid)):(isNext?'⏱':'—'))));
    });
    grid.append(col);
  });
  ov.append(grid);
  if(old)old.replaceWith(ov);else document.body.append(ov);
  document.body.style.overflow='hidden';
  var oa2=document.getElementById('dann');
  if(DB.ann&&Date.now()<DB.ann.until){
    var ax=null;slots.forEach(function(row){row.forEach(function(x){if(x.key===DB.ann.key)ax=x;});});
    if(ax&&ax.sel){
      var ap=S.catalog.get(ax.sel.pid);
      var keep=oa2&&oa2.getAttribute('data-k')===DB.ann.key;
      if(!keep){
        if(oa2)oa2.remove();
        var an=h('div',{id:'dann','data-k':DB.ann.key,onclick:function(){DB.ann=null;an.remove();}},h('div',{class:'dbox'},
          h('div',{class:'dk'},L('Ronde '+ax.r+' · Choix #'+ax.n,'Round '+ax.r+' · Pick #'+ax.n)),
          h('div',{class:'dtm'},dot(ax.owner),tnl(ax.owner,1),L(' repêche',' selects')),
          h('div',{class:'dpl'},ap?ap.n:pname(ax.sel.pid)),
          h('div',{class:'dsub'},ap?[posBadge(ap.pos),' ',ap.t]:null)));
        document.body.append(an);
      }
    }
  }else if(oa2)oa2.remove();
}
function vDraft(){
  var y=dYear(),slots=dSlots(y),nxt=dNext(y),ord=dOrder(y),d=dDoc(y);
  var done=0,total=0;slots.forEach(function(row){row.forEach(function(x){total++;if(x.sel)done++;});});
  var yearSel=h('select',{onchange:function(e){ui.dy=+e.target.value;ui.dslot=null;render();}},pickYears().map(function(v){return h('option',{value:v,selected:v===y},String(v));}));
  var rsel=h('select',{onchange:function(e){ui.dr=e.target.value;render();}},[h('option',{value:'',selected:!ui.dr},'Toutes les rondes')].concat(slots.map(function(row,i){return h('option',{value:i+1,selected:String(ui.dr)===String(i+1)},'Ronde '+(i+1));})));
  var cards=[];
  /* tableau par ronde */
  var show=slots.filter(function(row,i){return !ui.dr||String(i+1)===String(ui.dr);});
  var board=show.map(function(row){
    var r=row[0].r;
    return h('div',{class:'card'},h('h2',null,'Ronde '+r),
      h('div',{class:'scroll'},h('table',null,
        h('thead',null,h('tr',null,h('th',{class:'n'},'#'),h('th',null,'Équipe qui repêche'),h('th',null,'Joueur repêché'),h('th',null,'Pos'),h('th',null,'LNH'),me.admin?h('th'):null)),
        h('tbody',null,row.map(function(x){
          var p=x.sel?S.catalog.get(x.sel.pid):null,isNext=nxt&&nxt.key===x.key;
          return h('tr',{class:(x.owner===me.tid?'me':'')+(isNext?' dnext':'')},
            h('td',{class:'n'},x.n),
            h('td',null,dot(x.owner),tnl(x.owner),x.owner!==x.orig?h('span',{class:'mute',style:'margin-left:6px;font-size:12px'},'(via '+(logoOf(x.orig)||onm(x.orig))+')'):null),
            h('td',null,x.sel?(p?nameCell(p,x.sel.pid):pname(x.sel.pid)):(isNext?h('span',{class:'ok'},'⏱ Au tour de cette équipe'):h('span',{class:'mute'},'—'))),
            h('td',null,p?posBadge(p.pos):''),h('td',{class:'mute'},p?p.t:''),
            me.admin?h('td',{class:'n'},x.sel?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){undoDraft(y,x);}},'Annuler'):h('button',{class:'btn sec sm',disabled:busy,onclick:function(){ui.dslot=x.key;ui.dq='';go('bettman');window.scrollTo(0,0);}},'Choisir')):null);
        })))));
  });
  return h('div',null,noTeamBanner(),
    h('div',{class:'card'},h('h2',null,'Repêchage '+y),
      h('div',{class:'row',style:'margin-bottom:8px'},h('label',{style:'font-size:12px;color:var(--mute)'},'Année ',yearSel),h('label',{style:'font-size:12px;color:var(--mute)'},'Ronde ',rsel),
        h('span',{class:'mute'},done+'/'+total+' choix faits'),h('button',{class:'btn sec sm',onclick:function(){ui.dboard=true;DB.lastAt=undefined;render();}},'📺 '+L('Mode écran','Screen mode'))),
      nxt?h('div',null,'Prochain choix : ',h('strong',null,'ronde '+nxt.r+' · #'+nxt.n),' — ',dot(nxt.owner),tnl(nxt.owner),nxt.owner!==nxt.orig?h('span',{class:'mute'},' (choix de '+onm(nxt.orig)+')'):null,dClockEl(y),dDeckEl(y)):h('div',{class:'ok'},'Repêchage terminé.'),
      h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},'Les choix échangés dans l\'onglet Transactions sont déjà pris en compte : la colonne « Équipe qui repêche » montre le propriétaire actuel du choix.')),
    dRemotePickCard(y),cards,board);
}

function pname(id){var p=S.catalog.get(id);return p?p.n:tr('Joueur retiré ('+id+')');}
/* salaire retenu (échanges) : 'o' = retenu par cette équipe (compte au plafond), 'i' = rabais sur un joueur reçu ; valable pour la saison courante seulement */
function rtOf(tid){var r=S.rx.get(tid)||{},t=r.rt||{};return {o:t.o||[],i:t.i||[]};}
function tAdj(tid,ids,rt){rt=rt||rtOf(tid);var y=seasonLabel(),a=0;rt.o.forEach(function(e){if(e.y===y)a+=e.a;});rt.i.forEach(function(e){if(e.y===y&&ids.indexOf(e.p)>=0)a-=e.a;});return a;}
function salOf(tid,ids,rt){return sumSal(ids)+tAdj(tid,ids,rt);}
function retained(pid){var y=seasonLabel(),f=null;S.rx.forEach(function(r){((r.rt&&r.rt.o)||[]).forEach(function(e){if(e.p===pid&&e.y===y)f=e;});});return f;}
function tradeRt(a,b,give,get,ret,strip){
  ret=ret||{};strip=strip||[];var y=seasonLabel(),errs=[],ra=rtOf(a),rb=rtOf(b);
  function keep(e){return e.y===y&&strip.indexOf(e.p)<0;}
  var R={};R[a]={o:ra.o.filter(keep),i:ra.i.filter(keep)};
  R[b]={o:rb.o.filter(keep),i:rb.i.filter(keep)};
  function side(x,yv,ids){ids.forEach(function(pid){
    var p=S.catalog.get(pid),pct=+ret[pid]||0,ex=R[x].i.filter(function(e){return e.p===pid;})[0];
    if(ex){R[x].i=R[x].i.filter(function(e){return e.p!==pid;});R[yv].i.push(ex);if(pct>0)errs.push(pname(pid)+' : salaire déjà retenu cette année, aucune autre retenue possible.');return;}
    if(pct<=0)return;
    if(pct>50||!isFinite(pct)){errs.push(pname(pid)+' : la retenue maximale est de 50 %.');return;}
    if(retained(pid)){errs.push(pname(pid)+' : salaire déjà retenu cette année, aucune autre retenue possible.');return;}
    var amt=Math.round((p?p.s:0)*pct*10)/1000;
    R[x].o.push({p:pid,a:amt,y:y,t:yv});R[yv].i.push({p:pid,a:amt,y:y});});}
  side(a,b,give);side(b,a,get);
  return {a:R[a],b:R[b],errs:errs};
}
function sumSal(ids){return ids.reduce(function(t,i){var p=S.catalog.get(i);return t+(p?p.s:0);},0);}
/* l'option Projection n'existe que pour la saison à venir : projections plus récentes que la saison de la LNH, ou de la même saison tant qu'aucun match n'a été joué */
function projShown(){var q=S.proj,ms=S.meta&&S.meta.season;if(!q||!q.p||!q.season||!ms)return false;if(q.season>ms)return true;if(q.season<ms)return false;var gp=0;S.catalog.forEach(function(p){gp+=p.gp||0;});return gp===0;}
function projPts(p){var q=S.proj&&S.proj.p&&p?S.proj.p[slug(p.n)]:null;if(!q)return null;return Math.round((q.pos==='G'?gkPts(q.w,0,q.so,0,0):skPts(q.g,q.a,0))*10)/10;}
function ptsOf(p){if(!p)return 0;if(ui.per==='proj'&&!projShown())ui.per='all';if(ui.per==='proj'){var v0=projPts(p);return v0==null?0:v0;}if(ui.per==='all')return p.pts;var v=p['w'+ui.per];return v==null?0:v;}
function ptsHead(){return ui.per==='proj'?'Proj.':ui.per==='all'?'Pts':'Pts '+ui.per+' j';}
function wdTitle(p){if(!p||ui.per==='all')return '';var d=p['wd'+ui.per];return (d&&d!==+ui.per)?'Calculé sur '+d+' jours (historique en construction)':'';}
function perSel(w){return h('select',{style:w?'font-weight:700;color:var(--ink)':'',onchange:function(e){ui.per=e.target.value;render();}},[['all','Saison'],['7','7 derniers jours'],['14','14 derniers jours'],['30','30 derniers jours'],projShown()?['proj',L('Projection','Projection')]:null].filter(Boolean).map(function(o){return h('option',{value:o[0],selected:o[0]===ui.per},o[1]);}));}
function sumPts(ids){return ids.reduce(function(t,i){var p=S.catalog.get(i);return t+(p?ptsOf(p):0);},0);}
function slug(s){return String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
function safeId(id){return String(id).replace(/[^A-Za-z0-9_\-.~:@+]/g,'_').slice(0,100);}
function cid(i){return 'c'+String(i).padStart(3,'0');}
function toast(msg,err){
  var t=document.getElementById('toast'); if(t)t.remove();
  t=h('div',{id:'toast',class:err?'err':''},msg); document.body.append(t);
  clearTimeout(toastT); toastT=setTimeout(function(){t.remove();},err?6000:2500);
}
function errMsg(e){
  if(e&&e.code==='invalid_argument')return 'Action refusée (droits insuffisants ou données invalides).';
  if(e&&e.code==='quota_exceeded')return 'Limite de stockage atteinte.';
  return (e&&e.message)||'Erreur inconnue.';
}
function act(fn,okMsg){
  if(busy)return Promise.resolve();
  busy=true; render();
  return Promise.resolve().then(fn).then(function(){if(okMsg)toast(okMsg);},function(e){toast(errMsg(e),true);}).then(function(){busy=false;armed=null;render();});
}
function grpOf(p){return !p?'F':p.pos==='D'?'D':p.pos==='G'?'G':'F';}
function wkNow(){var t=ymd(new Date()),w=WEEKS[0];WEEKS.forEach(function(x){if(x<=t)w=x;});return w;}
/* semaine affichée par défaut dans Alignement : à partir du mardi midi (heure de Toronto), on montre l'alignement de la semaine suivante */
function torParts(){try{var f=new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',weekday:'short',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date()),o={};f.forEach(function(x){o[x.type]=x.value;});return {wd:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(o.weekday),hr:+o.hour};}catch(e){var d=new Date();return {wd:d.getDay(),hr:d.getHours()};}}
function defWeek(){var cur=wkNow(),i=WEEKS.indexOf(cur),nx=WEEKS[i+1];if(!nx)return cur;var t=torParts();var after=t.wd===0||t.wd>=3||(t.wd===2&&t.hr>=12);return after?nx:cur;}
/* problème de l'alignement d'une équipe pour la semaine affichée par défaut (incomplet ou illégal) — '' si tout est correct */
function lineupWarn(tid){
  if(!tid||!S.rx.has(tid))return '';var st=teamStat(tid);if(!st||!st.r)return '';
  var w=defWeek(),A=w!==wkNow()?effPlan(st.r,w):st.act;
  var bad=lineupIllegal(A,tid);if(bad)return bad;
  var c={F:0,D:0,G:0};A.forEach(function(i){c[grpOf(S.catalog.get(i))]++;});
  if(c.F<LIM.F||c.D<LIM.D||c.G<LIM.G)return L('Alignement incomplet','Incomplete lineup')+' ('+c.F+'/'+LIM.F+' A, '+c.D+'/'+LIM.D+' D, '+c.G+'/'+LIM.G+' G) — '+wkLabel(w);
  return '';
}
function wkLabel(w){var d=new Date(w+'T12:00:00');return LANG==='en'?'Week '+(WEEKS.indexOf(w)+1)+' · from '+d.toLocaleDateString('en-CA',{day:'numeric',month:'short'}):'Semaine '+(WEEKS.indexOf(w)+1)+' · du '+d.toLocaleDateString('fr-CA',{day:'numeric',month:'short'});}
function onm(tid){var t=S.teams.get(tid);return t?t.name:((S.picks.n&&S.picks.n[tid])||'?');}
function pkLabel(k,full){var m=/^y(\d+)_r(\d+)_(.+)$/.exec(k);if(!m)return k;return m[1]+(LANG==='en'?' · round ':' · ronde ')+m[2]+(full||S.picks.o[k]!==m[3]?' ('+onm(m[3])+')':'');}
function pkPickList(owner,set){
  var ks=pkOwned(owner);if(!ks.length)return null;
  var by={};ks.forEach(function(k){var y=/^y(\d+)_/.exec(k)[1];(by[y]=by[y]||[]).push(k);});
  return h('div',{style:'margin-top:8px'},h('h3',null,'Choix de repêchage'),Object.keys(by).sort().map(function(y){
    return h('div',{class:'pkgrp'},h('div',{class:'pkyr'},y),by[y].map(function(k){
      var m=/_r(\d+)_(.+)$/.exec(k);
      return h('label',{class:'pick'},h('input',{type:'checkbox',checked:set.has(k),onchange:function(e){if(e.target.checked)set.add(k);else set.delete(k);render();}}),
        h('span',{class:'g'},tr('Ronde ')+m[1]+(m[2]!==owner?' ('+onm(m[2])+')':'')));
    }));
  }));
}
/* position globale d'un choix (1re année seulement) ; provisoire tant que la saison n'est pas finie et que le commissaire n'a pas figé l'ordre */
function pkPos(k){var m=/^y(\d+)_r(\d+)_(.+)$/.exec(k);if(!m||+m[1]!==pickYears()[0])return null;
  var y=+m[1],found=null,t0=new Date(),z0=function(n){return (n<10?'0':'')+n;};if(!(typeof afterSeason==='function'&&afterSeason(''+t0.getFullYear()+z0(t0.getMonth()+1)+z0(t0.getDate()))))return null;dSlots(y).forEach(function(row){row.forEach(function(x){if(x.key===k)found=x;});});if(!found)return null;
  var d=dDoc(y),t=new Date(),z=function(n){return (n<10?'0':'')+n;};
  var prov=!(d.order&&d.order.length)&&!(typeof afterSeason==='function'&&afterSeason(''+t.getFullYear()+z(t.getMonth()+1)+z(t.getDate())));
  var n=found.n,o=LANG==='en'?(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th')):(n===1?'er':'e');
  return (prov?'~':'')+n+o;}
function pkChip(k,tid){var m=/_r(\d+)_(.+)$/.exec(k),pos=pkPos(k),via=m[2]!==tid?(LANG==='en'?'via ':'via ')+onm(m[2]):'';
  var inner=[pos,via].filter(Boolean).join(' ');return 'R'+m[1]+(inner?' ('+inner+')':'');}
function pkOwned(tid){var a=[],ys=pickYears();Object.keys(S.picks.o||{}).forEach(function(k){var m=/^y(\d+)_/.exec(k);if(S.picks.o[k]===tid&&m&&ys.indexOf(+m[1])>=0)a.push(k);});
  return a.sort(function(x,y){var a1=/y(\d+)_r(\d+)/.exec(x),b1=/y(\d+)_r(\d+)/.exec(y);return (a1[1]-b1[1])||(a1[2]-b1[2]);});}
function stBadge(p){return p&&p.st?h('span',{class:'st st-'+p.st,title:tr(STT[p.st]||'')+(p.si?' — '+p.si:'')},STL[p.st]||p.st):null;}
/* âge en années, d'après la date de naissance (bd) relevée par le robot */
function ageOf(p){if(!p||!p.bd)return null;var b=new Date(p.bd+'T12:00:00'),n=new Date(),a=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()===b.getMonth()&&n.getDate()<b.getDate()))a--;return a>=15&&a<=60?a:null;}
function ageSub(p){var a=ageOf(p);return a==null?null:h('div',{class:'agesub',title:(p&&p.bd?p.bd:'')+' · '+L('âge','age')},String(a));}
function ageTd(p){var a=ageOf(p);return h('td',{class:'n',title:p&&p.bd?p.bd:''},a==null?'—':String(a));}
function ageTh(){return h('th',{class:'n',style:'width:52px',title:L('Âge du joueur','Player age')},L('Âge','Age'));}
function rkBadge(p){return p&&p.rk?h('span',{class:'st st-RK',title:L('Recrue (première saison dans la LNH)','Rookie (first NHL season)')},L('R','R')):null;}
function fmt(v){return v==null?'—':inf.format(v);}
function ppg(p){return p&&p.gp?(p.pts/p.gp).toFixed(2):'—';}
/* statistiques selon la période choisie (7 / 14 / 30 jours) : matchs, buts, passes depuis gamelog.json ; sinon, toute la saison */
function perOn(){return ['7','14','30'].indexOf(ui.per)>=0;}
function perStatsOn(){return perOn()&&!!(GLD&&GLD.w&&GLD.w[ui.per]);}
function pStat(p){
  if(!p)return {gp:0,g:0,a:0};
  if(!perStatsOn())return {gp:p.gp||0,g:p.g||0,a:p.a||0};
  var x=GLD.w[ui.per][String(p.nhl||NHLID[p.id])];return x?{gp:x[0],g:x[1],a:x[2]}:{gp:0,g:0,a:0};
}
function ppgP(p){if(!p)return '—';if(ui.per==='proj'||!perStatsOn())return ppg(p);var s=pStat(p);return s.gp?(ptsOf(p)/s.gp).toFixed(2):'—';}
function gpOffOf(id){return (S.cfg.season||'2026-27')==='2026-27'?(GPOFF[id]||0):0;}
var GPOFF={"23rdgkmympb6chw3":22,"3zbatxjempb6chw3":21,"7ahxvyudmpb6chw3":12,"fgonan41mpb6chw3":-10,"flfmjns8mpb6chw3":15,"fmjttx2zmpb6chw3":4,"fz0cic61mpb6chw3":18,"hv5twhximpb6chw3":0,"k31ly0bwmpb6chw3":34,"n8lf5me9mpb6chw3":9,"nc36o7wrmpb6chw3":37,"qohz32kdmpb6chw3":27,"qrd2dr84mpb6chw3":-3};
function rxd(tid){var r=S.rx.get(tid)||{};return {f2:!!r.f2,ids:r.ids||[],act:r.act||[],bank:+r.bank||0,p0:r.p0||{},cw:r.cw||'',cn:+r.cn||0,dr:+r.dr||0,bk:r.bk||null,wk:r.wk||'',plan:r.plan||{},fx:!!r.fx,rt:{o:(r.rt&&r.rt.o)||[],i:(r.rt&&r.rt.i)||[]},hold:r.hold||{},ext:r.ext||{},ws:r.ws||{},lh:r.lh||{}};}
function effPlan(r,w){var best=null;Object.keys(r.plan).sort().forEach(function(k){if(k<=w)best=r.plan[k];});return (best||r.act).filter(function(i){return r.ids.indexOf(i)>=0;});}
/* fenêtre d'avertissement bloquante (alignement illégal) */
function popup(title,msg){
  var old=document.getElementById('popup');if(old)old.remove();
  var ov=h('div',{id:'popup',class:'popup',role:'alertdialog'},h('div',{class:'popbox'},h('h3',null,'⛔ '+tr(title)),h('p',null,msg),h('div',{style:'text-align:right'},h('button',{class:'btn',onclick:function(){ov.remove();}},'OK'))));
  ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
  document.body.append(ov);
}
/* un alignement est illégal s'il dépasse le plafond salarial ou le nombre de joueurs par poste */
function lineupIllegal(list,tid){
  var c={F:0,D:0,G:0};list.forEach(function(i){c[grpOf(S.catalog.get(i))]++;});
  if(c.F>LIM.F||c.D>LIM.D||c.G>LIM.G)return 'Trop de joueurs actifs à un poste (maximum '+LIM.F+' attaquants, '+LIM.D+' défenseurs, '+LIM.G+' gardien).';
  var sal=salOf(tid,list);if(sal>capOf(tid)+1e-6)return 'Le salaire actif ('+money(sal)+') dépasse le plafond ('+money(capOf(tid))+').';
  return '';
}
function listCheck(list,pid,tid){
  var p=S.catalog.get(pid),g=grpOf(p);if(list.indexOf(pid)>=0)return '';
  var c={F:0,D:0,G:0};list.forEach(function(i){c[grpOf(S.catalog.get(i))]++;});
  if(c[g]+1>LIM[g])return 'Maximum de '+LIM[g]+(g==='G'?' gardien':g==='D'?' défenseurs':' attaquants')+' actifs.';
  if(salOf(tid,list.concat([pid]))>capOf(tid)+1e-6)return 'Dépasserait le plafond salarial ('+money(capOf(tid))+').';
  return '';
}
function seasonPending(){return !!S.meta.season&&S.meta.season!==seasonLabel();}
function gainOf(r,id){var p=S.catalog.get(id);if(!p)return 0;if(seasonPending())return 0;if(r.hold&&r.hold[id])return 0;var b=r.p0[id];return p.pts-(b==null?p.pts:b);}
var WB={},WBok=false;
function weekPts(tid,st){
  var w=WB[wkNow()];
  if(w&&w[tid]!=null)return Math.max(0,st.pts-w[tid]);
  return st.act.reduce(function(t,i){var p=S.catalog.get(i);return t+(p&&p.pw?p.pw:0);},0);
}
function derive(){
  OWN=new Map();
  S.teams.forEach(function(t,id){if(t.ownerId&&t.ownerId===me.id)me.tid=id;});
  DUPS=[];
  S.rx.forEach(function(r,tid){ if(!S.teams.has(tid))return; (r.ids||[]).forEach(function(id){ if(!OWN.has(id))OWN.set(id,tid); else if(OWN.get(id)!==tid)DUPS.push(id); }); });
}
function r1(v){return (Math.round(v*10+1e-6)/10).toFixed(1);}
function bkOf(r){
  if(r.bk)return {F:+r.bk.F||0,D:+r.bk.D||0,G:+r.bk.G||0};
  var w={F:0,D:0,G:0},t=0;
  r.act.forEach(function(i){if(r.ids.indexOf(i)<0)return;var v=Math.max(0,+r.p0[i]||0);w[grpOf(S.catalog.get(i))]+=v;t+=v;});
  if(t<=0)return {F:r.bank,D:0,G:0};
  return {F:r.bank*w.F/t,D:r.bank*w.D/t,G:r.bank*w.G/t};
}
function teamStat(tid){
  var r=rxd(tid),act=r.act.filter(function(i){return r.ids.indexOf(i)>=0;}),g=0,c={F:0,D:0,G:0},bk=bkOf(r),grp={F:bk.F,D:bk.D,G:bk.G};
  act.forEach(function(i){var k=grpOf(S.catalog.get(i)),x=gainOf(r,i);c[k]++;g+=x;grp[k]+=x;});
  /* échange en cours de semaine : les points du joueur échangé restent à l'ancienne équipe jusqu'au lundi (comme Fantrax) */
  Object.keys(r.ext||{}).forEach(function(i){var p=S.catalog.get(i);if(!p||seasonPending())return;var x=p.pts-(+r.ext[i].p0||0),k=grpOf(p);grp[k]+=x;g+=x;});
  return {ids:r.ids,act:act,r:r,sal:salOf(tid,act),salAll:salOf(tid,r.ids),pts:grp.F+grp.D+grp.G,grp:grp,gain:g,n:r.ids.length,na:act.length,c:c};
}
function weekKey(){return wkNow();}
function dropBlocked(tid){return !me.admin&&tid===me.tid&&dropsLeft(tid)<=0;}
function dropsLeft(tid){return S.cfg.maxDrops-(rxd(tid).dr||0);}
/* écrit un alignement en « encaissant » d'abord les points des joueurs actifs */
function pack(tid,ids,act,claim,wk,drop){
  var st=teamStat(tid),p0={},plan={},cur=wkNow();
  ids.forEach(function(i){var p=S.catalog.get(i);p0[i]=p?p.pts:0;});
  var cw=st.r.cw,cn=st.r.cn;
  if(cw!==cur){cw=cur;cn=0;}
  if(claim)cn++;
  Object.keys(st.r.plan).forEach(function(w){if(w>=cur)plan[w]=st.r.plan[w].filter(function(i){return ids.indexOf(i)>=0;});});
  var bk={F:Math.round(st.grp.F*100)/100,D:Math.round(st.grp.D*100)/100,G:Math.round(st.grp.G*100)/100};
  var rolled=!!wk&&wk!==st.r.wk,ws={};
  ids.forEach(function(i){var q=S.catalog.get(i),o=st.r.ws[i];ws[i]=(!rolled&&o!=null)?o:(q?q.pts:0);});
  var hold={},ext={};
  Object.keys(st.r.hold||{}).forEach(function(i){if(st.r.hold[i]===cur&&ids.indexOf(i)>=0)hold[i]=cur;});
  Object.keys(st.r.ext||{}).forEach(function(i){var e=st.r.ext[i];if(e.w===cur&&ids.indexOf(i)<0){var q=S.catalog.get(i);ext[i]={p0:q?q.pts:e.p0,w:cur};}});
  return {ws:ws,lh:st.r.lh,hold:hold,ext:ext,ids:ids,act:act.filter(function(i){return ids.indexOf(i)>=0;}),bank:Math.round((bk.F+bk.D+bk.G)*100)/100,bk:bk,p0:p0,cw:cw,cn:cn,dr:(st.r.dr||0)+(drop?1:0),fx:1,f2:1,wk:wk||st.r.wk||cur,plan:plan,rt:st.r.rt};
}
var rolling={};
function rollover(){
  if(!me.canWrite||!S.catalog.size||!S.rx.size||!S.meta.updated||busy)return;
  /* filet de sécurité : le robot (rollover.py) fait normalement ce changement lundi à 6 h, heure de Toronto, une fois les données du week-end à jour */
  var cur=wkNow(),t0=Date.parse(cur+'T06:00:00'+torOff(cur));if(Date.now()<t0||Date.parse(S.meta.updated)<t0)return;
  S.teams.forEach(function(t,tid){
    if(!S.rx.has(tid)||rolling[tid])return;
    var r=rxd(tid);if(r.wk===cur)return;
    var na=r.plan[cur]?r.plan[cur].filter(function(i){return r.ids.indexOf(i)>=0;}):r.act;
    if(na!==r.act&&lineupIllegal(na,tid))na=r.act;
    rolling[tid]=1;
    /* historique : on garde l'alignement et les points de chaque joueur pour la semaine qui se termine */
    var lh=Object.assign({},r.lh);
    if(r.wk&&Object.keys(r.ws).length){
      var pp={},xx={},rr=Math.round;
      r.ids.forEach(function(i){var q=S.catalog.get(i),w0=r.ws[i];if(q&&w0!=null)pp[i]=r.hold[i]?0:rr((q.pts-w0)*10)/10;});
      Object.keys(r.ext).forEach(function(i){var q=S.catalog.get(i);if(q)xx[i]=rr((q.pts-(+r.ext[i].p0||0))*10)/10;});
      lh[r.wk]={a:r.act.filter(function(i){return r.ids.indexOf(i)>=0;}),p:pp,x:xx};
    }
    var nd=pack(tid,r.ids,na,false,cur);nd.lh=lh;
    db.doc('rosters/'+tid).set(nd).then(function(){return r.wk?logTx('lineup',tid,tname(tid)+' : nouvel alignement pour '+wkLabel(cur)):null;}).catch(function(){}).then(function(){setTimeout(function(){delete rolling[tid];},4000);});
  });
}

function canEditRoster(tid){return me.canWrite&&(tid===me.tid||me.admin);}
function rosterOpen(){return S.cfg.rosterOpen||me.admin;}

