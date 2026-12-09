'use strict';
/* ---------- TEMPORAIRE : importer les alignements depuis Fantrax (à retirer au passage officiel au site) ---------- */
var LI={txt:'',res:null,step:0};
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
    ta,
    h('div',{class:'row',style:'margin-top:6px'},h('button',{class:'btn',disabled:busy,onclick:function(){LI.step=0;LI.res=liParse(LI.txt);render();}},'Analyser'),h('button',{class:'btn sec',onclick:function(){LI.txt='';LI.res=null;LI.step=0;render();}},'Vider')),
    out);
}
