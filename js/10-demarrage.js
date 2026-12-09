'use strict';
/* ---------- démarrage ---------- */
/* keepers : chaque gérant garde KEEPN joueurs; date limite fixée par la ligue; stockés dans teams/<id>.keepers */
function keepN(){return S.cfg.keepers||8;}
function keepersOf(tid){var t=S.teams.get(tid),r=S.rosters.get(tid)||[];return ((t&&t.keepers)||[]).filter(function(i){return r.indexOf(i)>=0;});}

/* libération des joueurs non gardés : à la date limite des keepers, chaque équipe ne garde que ses keepers */
var relBusy=false;
function keeperGaps(){var o=[];S.teams.forEach(function(_,id){if(!S.rx.has(id))return;var n=keepersOf(id).filter(function(i){return rxd(id).ids.indexOf(i)>=0;}).length;if(n<keepN())o.push({id:id,n:n});});return o;}
function releaseNonKeepers(){
  var tasks=[],total=0;
  S.teams.forEach(function(_,id){
    if(!S.rx.has(id))return;
    var r=rxd(id),keep=keepersOf(id).filter(function(i){return r.ids.indexOf(i)>=0;}),out=r.ids.length-keep.length;
    if(out<=0)return;
    total+=out;
    var na=r.act.filter(function(i){return keep.indexOf(i)>=0;});
    tasks.push(function(){return db.doc('rosters/'+id).set(pack(id,keep,na,false,undefined,false)).then(function(){return logTx('release',id,tname(id)+' : '+out+' joueur'+(out>1?'s':'')+' non gardé'+(out>1?'s':'')+' libéré'+(out>1?'s':'')+' pour le repêchage');});});
  });
  return tasks.reduce(function(p,t){return p.then(t);},Promise.resolve()).then(function(){return db.doc('config/main').set(Object.assign({},S.cfg,{keeperReleased:S.cfg.keeperDeadline,keeperReleasedAt:new Date().toISOString()}));}).then(function(){return total;});
}
function autoRelease(){
  if(relBusy||!me.admin||!me.canWrite||busy||!S.catalog.size||!S.rx.size||!S.teams.size||!S.cfg.keeperDeadline)return;
  if(Date.now()<=Date.parse(S.cfg.keeperDeadline)||S.cfg.keeperReleased===S.cfg.keeperDeadline)return;
  if(keeperGaps().length)return;
  relBusy=true;
  releaseNonKeepers().then(function(n){toast('Date limite des keepers passée : '+n+' joueur'+(n>1?'s':'')+' non gardé'+(n>1?'s':'')+' libéré'+(n>1?'s':'')+'.');}).catch(function(e){toast('Libération automatique impossible : '+(e&&e.message||e),true);}).then(function(){setTimeout(function(){relBusy=false;},30000);});
}
