'use strict';
/* ---------- TEMPORAIRE : importer les alignements depuis Fantrax (à retirer au passage officiel au site) ---------- */
var LI={txt:'',res:null,step:0};
var FXSRC=`(function(){
var old=document.getElementById('gdp-fx');if(old)old.remove();
var box=document.createElement('div');box.id='gdp-fx';box.style.cssText='position:fixed;z-index:2147483647;left:5%;top:5%;width:90%;height:85%;background:#fff;color:#000;border:3px solid #0d2b52;border-radius:8px;padding:10px;font:14px sans-serif;display:flex;flex-direction:column;gap:8px';
var msg=document.createElement('div');msg.textContent='Lecture des alignements Fantrax…';
var ta=document.createElement('textarea');ta.style.cssText='flex:1;font:12px monospace;width:100%';
var bar=document.createElement('div');
function btn(t,f){var b=document.createElement('button');b.textContent=t;b.style.cssText='padding:8px 14px;margin-right:8px;font-weight:700;cursor:pointer';b.onclick=f;bar.appendChild(b);}
btn('Copier',function(){ta.select();document.execCommand('copy');msg.textContent='Copié ! Va coller dans le site (Bettman > Saison et données > Importer les alignements).';});
btn('Fermer',function(){box.remove();});
box.append(msg,ta,bar);document.body.appendChild(box);
(async function(){try{
var m=location.href.match(/league\\/([a-z0-9]+)/),L=m?m[1]:'l4yd8chpmpb6chv5';
if(!/(^|\\.)fantrax\\.com$/.test(location.hostname))throw new Error('Tu dois être sur le site de Fantrax (page de ta ligue), pas ici. Ouvre Fantrax, puis clique le favori.');
async function post(msgs){var r=await fetch('https://www.fantrax.com/fxpa/req?leagueId='+L,{method:'POST',credentials:'include',headers:{'Content-Type':'text/plain'},body:JSON.stringify({msgs:msgs})});var tx=await r.text();if(tx.charAt(0)==='<')throw new Error('Fantrax a répondu une page web au lieu des données (HTTP '+r.status+'). Vérifie que tu es connecté et sur la page de ta ligue, puis réessaie.');return JSON.parse(tx);}
var a=await post([{method:'getFantasyTeams',data:{}}]);
var teams=a.responses[0].data.fantasyTeams,out=[];
for(var i=0;i<teams.length;i++){var t=teams[i];msg.textContent='Lecture '+(i+1)+'/'+teams.length+' : '+t.name;
var b=await post([{method:'getTeamRosterInfo',data:{leagueId:L,teamId:t.id}}]);
(b.responses[0].data.tables||[]).forEach(function(tb){(tb.rows||[]).forEach(function(r){var s=r.scorer;if(!s||!s.name)return;out.push(t.name+' ; '+s.name+' ; '+(String(r.statusId)==='1'?'actif':'banc'));});});}
if(!out.length)throw new Error('Aucun joueur trouvé (Fantrax a peut-être changé son format).');
ta.value=out.join(String.fromCharCode(10));ta.select();
try{navigator.clipboard.writeText(ta.value);}catch(e){}
msg.textContent=teams.length+' équipes, '+out.length+' joueurs. Clique « Copier » puis colle dans le site.';
}catch(e){msg.textContent='Erreur : '+e.message;msg.style.color='red';}})();
})()`;
function fxHref(){return 'javascript:'+encodeURIComponent(FXSRC);}

function liParse(txt){
  txt=String(txt||'').trim();if(!txt)return {err:'Colle d\'abord les alignements.'};
  var rows=[];
  if(txt[0]==='{'||txt[0]==='['){
    var j;try{j=JSON.parse(txt);}catch(e){return {err:'JSON invalide.'};}
    if(Array.isArray(j))j.forEach(function(x){rows.push([x.team||x.equipe,x.player||x.joueur,x.status||x.statut||(x.active?'actif':'banc')]);});
    else Object.keys(j).forEach(function(tm){var v=j[tm];(v.active||v.actifs||[]).forEach(function(n){rows.push([tm,n,'actif']);});(v.bench||v.banc||[]).forEach(function(n){rows.push([tm,n,'banc']);});});
  }else{
    txt.split(/\r?\n/).forEach(function(l){l=l.trim();if(!l)return;var c=l.split(/\t|;/);if(c.length<3)c=l.split(',');if(c.length<3)return;rows.push([c[0],c[1],c[2]]);});
  }
  rows=rows.filter(function(r){return r[0]&&r[1]&&!/^(equipe|team|[ée]quipe)$/i.test(String(r[0]).trim());});
  if(!rows.length)return {err:'Aucune ligne reconnue (format : équipe ; joueur ; statut).'};
  var byTeam=new Map();S.teams.forEach(function(t,id){byTeam.set(slug(t.name),id);byTeam.set(id,id);});
  var out=new Map(),badTeams={},miss=[];
  rows.forEach(function(r){
    var tid=byTeam.get(slug(r[0]))||byTeam.get(String(r[0]).trim());if(!tid){badTeams[r[0]]=1;return;}
    var o=out.get(tid);if(!o){o={act:[],all:[]};out.set(tid,o);}
    var nm=slug(r[1]).replace(/-/g,''),ids=rxd(tid).ids,found=ids.filter(function(i){var p=S.catalog.get(i);return p&&slug(p.n).replace(/-/g,'')===nm;})[0];
    if(!found){miss.push(tid+'|'+r[1]);return;}
    o.all.push(found);if(/^(act|a$|1$|oui|yes|x$)/i.test(String(r[2]).trim()))o.act.push(found);
  });
  var diffs=[];
  out.forEach(function(o,tid){var cur=teamStat(tid).act,add=o.act.filter(function(i){return cur.indexOf(i)<0;}),rem=cur.filter(function(i){return o.act.indexOf(i)<0&&o.all.indexOf(i)>=0;});
    var c={F:0,D:0,G:0};o.act.forEach(function(i){c[grpOf(S.catalog.get(i))]++;});
    diffs.push({tid:tid,act:o.act,add:add,rem:rem,c:c,ok:o.act.length===15&&c.F===LIM.F&&c.D===LIM.D&&c.G===LIM.G,missing:rxd(tid).ids.filter(function(i){return o.all.indexOf(i)<0;}).length});});
  return {diffs:diffs,badTeams:Object.keys(badTeams),miss:miss};
}
function lineupImportCard(){
  var res=LI.res,step=LI.step;
  var ta=h('textarea',{rows:6,'data-live':'1',style:'width:100%;font:12px monospace',placeholder:'équipe ; joueur ; statut (actif / banc)\nFlames ; Nick Suzuki ; actif\nFlames ; Tom Wilson ; banc',oninput:function(e){LI.txt=e.target.value;}});ta.value=LI.txt;
  var out=null;
  if(res){
    if(res.err)out=h('p',{class:'bad'},res.err);
    else{
      var changed=res.diffs.filter(function(d){return d.add.length||d.rem.length;});
      out=h('div',null,
        h('p',{style:'font-size:14px;margin:8px 0 4px'},res.diffs.length+' équipe(s) lue(s), '+changed.length+' avec des changements.'),
        res.badTeams.length?h('p',{class:'bad',style:'font-size:13px'},'Équipes non reconnues (ignorées) : '+res.badTeams.join(', ')):null,
        res.miss.length?h('p',{class:'bad',style:'font-size:13px'},'Joueurs absents de l\'équipe sur le site (ignorés) : '+res.miss.slice(0,15).map(function(m){var a=m.split('|');return a[1]+' ('+tname(a[0])+')';}).join(', ')+(res.miss.length>15?' …':'')):null,
        h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Équipe'),h('th',{class:'n'},'Actifs'),h('th',null,'Entrent'),h('th',null,'Sortent'))),
          h('tbody',null,res.diffs.map(function(d){return h('tr',null,h('td',null,dot(d.tid),tname(d.tid)),h('td',{class:'n'+(d.ok?'':' bad'),title:'F/D/G : '+d.c.F+'/'+d.c.D+'/'+d.c.G},d.act.length),h('td',null,d.add.map(pname).join(', ')||'—'),h('td',null,d.rem.map(pname).join(', ')||'—'));})))),
        res.diffs.some(function(d){return !d.ok;})?h('p',{class:'mute',style:'font-size:12px'},'En rouge : l\'alignement n\'a pas 10 A / 4 D / 1 G. Il sera quand même appliqué tel quel (Fantrax fait foi), vérifie les noms.'):null,
        h('div',{class:'row'},h('button',{class:'btn '+(step?'red':'sec'),disabled:busy||!changed.length,onclick:function(){
          if(step===0){LI.step=1;toast('Confirmation : clique encore pour appliquer.');render();return;}
          act(function(){return changed.reduce(function(pr,d){return pr.then(function(){var st=teamStat(d.tid);return db.doc('rosters/'+d.tid).set(pack(d.tid,st.ids,d.act));});},Promise.resolve()).then(function(){LI.res=null;LI.step=0;return logTx('lineup','','Import des alignements Fantrax : '+changed.length+' équipe(s) mises à jour.');});},'Alignements appliqués.');
        }},step?'Confirmer l\'import':'Appliquer les changements'),step?h('button',{class:'btn sec',onclick:function(){LI.step=0;render();}},'Annuler'):null));
    }
  }
  return h('div',{class:'card'},h('h2',null,'Importer les alignements (temporaire)'),
    h('p',{style:'margin:0 0 6px;font-size:14px'},'Outil temporaire pendant que le pool se joue encore sur Fantrax : copie les alignements de la semaine ici pour garder le site à jour. À retirer quand le site devient la source officielle.'),
    h('p',{class:'mute',style:'font-size:12px;margin:0 0 6px'},'Une ligne par joueur : équipe ; joueur ; statut (« actif » ou « banc »). Séparateur point-virgule, tabulation ou virgule. Un JSON {"Flames":{"active":[…],"bench":[…]}} est aussi accepté. Rien n\'est écrit avant que tu confirmes l\'aperçu.'),
    h('div',{style:'border:1px dashed var(--line);border-radius:8px;padding:8px 10px;margin:0 0 8px;font-size:13px'},
      h('b',null,L('Sans aide : ','On your own: ')),L('1) Sur ordinateur, glisse ce bouton dans ta barre de favoris : ','1) On a computer, drag this button to your bookmarks bar: '),
      (function(){var a=h('a',{class:'btn sec sm',draggable:'true',style:'display:inline-block;margin:0 4px',title:L('Glisse-moi dans la barre de favoris','Drag me to the bookmarks bar'),onclick:function(e){e.preventDefault();toast(L('Glisse ce bouton dans ta barre de favoris (ne clique pas ici).','Drag this button to your bookmarks bar (don\'t click here).'));}},'⬇ Fantrax → Gardiens');a.setAttribute('href',fxHref());return a;})(),
      L(' 2) Ouvre Fantrax (connecté, ta ligue), clique le favori, puis « Copier ». 3) Colle ici et clique Analyser.',' 2) Open Fantrax (logged in, your league), click the bookmark, then "Copy". 3) Paste here and click Analyze.')),
    ta,
    h('div',{class:'row',style:'margin-top:6px'},h('button',{class:'btn',disabled:busy,onclick:function(){LI.step=0;LI.res=liParse(LI.txt);render();}},'Analyser'),h('button',{class:'btn sec',onclick:function(){LI.txt='';LI.res=null;LI.step=0;render();}},'Vider')),
    out);
}
