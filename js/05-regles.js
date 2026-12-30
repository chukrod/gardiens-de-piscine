'use strict';
/* ---------- règles ---------- */
function addCheck(tid,pid,swap){
  var st=teamStat(tid),p=S.catalog.get(pid);
  if(!p)return 'Joueur introuvable.';
  if(deadlinePassed())return 'La date limite des transactions est passée.';
  if(OWN.has(pid))return 'Ce joueur appartient déjà à '+tname(OWN.get(pid))+'.';
  if(swap&&dropsLeft(tid)<=0&&!(me.admin&&tid!==me.tid))return L('Plus de libérations/réclamations ('+S.cfg.maxDrops+' max par saison).','No drops/claims left ('+S.cfg.maxDrops+' max per season).');
  if(!swap&&st.n+1>S.cfg.maxPlayers)return 'Alignement complet ('+S.cfg.maxPlayers+' joueurs max).';
  return '';
}
function actCheck(tid,pid){
  var st=teamStat(tid),p=S.catalog.get(pid),g=grpOf(p);
  if(st.act.indexOf(pid)>=0)return '';
  if(st.c[g]+1>LIM[g])return 'Maximum de '+LIM[g]+(g==='G'?' gardien':g==='D'?' défenseurs':' attaquants')+' actifs.';
  if(st.sal+(p?p.s:0)>capOf(tid)+1e-6)return 'Dépasserait le plafond salarial ('+money(capOf(tid))+').';
  return '';
}
function deadlineLabel(){return new Date(S.cfg.deadline).toLocaleString(loc(),{dateStyle:'long',timeStyle:'short',timeZone:'America/Toronto'});}
function deadlineBanner(){
  if(!S.cfg.deadline)return null;
  var t=Date.parse(S.cfg.deadline);if(isNaN(t))return null;
  var lab=deadlineLabel();
  if(Date.now()>t)return h('div',{class:'banner'},'🔒 '+L('Date limite des transactions passée ('+lab+') : échanges, ajouts et libérations sont fermés. Tu peux toujours déplacer tes joueurs entre l\'alignement actif et le banc.','Transaction deadline passed ('+lab+'): trades, adds and drops are closed. You can still move your players between the active lineup and the bench.'));
  var days=Math.ceil((t-Date.now())/86400000);
  if(days>14)return null;
  var cnt=h('b',{style:'text-decoration:underline'},days<=1?L('dernier jour','last day'):days+L(' jours',' days'));
  return h('div',{class:'banner'},'⏰ ',L('Date limite des transactions (échanges, ajouts, libérations) : '+lab+' · '+(days<=1?'':'dans '),'Transaction deadline (trades, adds, drops): '+lab+' · '+(days<=1?'':'in ')),cnt,L('. Après cette date, tu pourras toujours déplacer tes joueurs entre l\'alignement actif et le banc.','. After that, you can still move your players between the active lineup and the bench.'));
}
function deadlinePassed(){return !me.admin&&S.cfg.deadline&&Date.now()>Date.parse(S.cfg.deadline);}
function checkTrade(a,b,give,get,gpk,tpk,ret,strip){
  gpk=gpk||[];tpk=tpk||[];
  var errs=[],ra=S.rosters.get(a)||[],rb=S.rosters.get(b)||[];
  if(deadlinePassed()&&!strip)errs.push('La date limite des transactions est passée.');
  if(!S.teams.has(a)||!S.teams.has(b))errs.push('Une des équipes n\'existe plus.');
  give.forEach(function(id){if(ra.indexOf(id)<0)errs.push(pname(id)+' ne fait plus partie de '+tname(a)+'.');});
  get.forEach(function(id){if(rb.indexOf(id)<0)errs.push(pname(id)+' ne fait plus partie de '+tname(b)+'.');});
  gpk.forEach(function(k){if(S.picks.o[k]!==a)errs.push('Le choix '+pkLabel(k,true)+' n\'appartient plus à '+tname(a)+'.');});
  tpk.forEach(function(k){if(S.picks.o[k]!==b)errs.push('Le choix '+pkLabel(k,true)+' n\'appartient plus à '+tname(b)+'.');});
  var sa=teamStat(a),sb=teamStat(b);
  var rt=tradeRt(a,b,give,get,ret,strip);rt.errs.forEach(function(e){errs.push(e);});
  var aA={sal:salOf(a,sa.act.filter(function(i){return give.indexOf(i)<0;}),rt.a),n:ra.length-give.length+get.length};
  var bA={sal:salOf(b,sb.act.filter(function(i){return get.indexOf(i)<0;}),rt.b),n:rb.length-get.length+give.length};
  if(aA.n>S.cfg.maxPlayers)errs.push(tname(a)+' dépasserait '+S.cfg.maxPlayers+' joueurs.');
  if(bA.n>S.cfg.maxPlayers)errs.push(tname(b)+' dépasserait '+S.cfg.maxPlayers+' joueurs.');
  return {errs:errs,a:aA,b:bA,rt:rt};
}
function applyTrade(t){
  var gpk=t.gpk||[],tpk=t.tpk||[];
  var c=checkTrade(t.from,t.to,t.give,t.get,gpk,tpk,t.ret,t.strip);
  if(c.errs.length)return Promise.reject(new Error(c.errs[0]));
  var sa=teamStat(t.from),sb=teamStat(t.to),chain=Promise.resolve();
  if(t.give.length||t.get.length){
    var na=sa.ids.filter(function(i){return t.give.indexOf(i)<0;}).concat(t.get);
    var nb=sb.ids.filter(function(i){return t.get.indexOf(i)<0;}).concat(t.give);
    var benched=[];
    function subs(actOld,out,inc,tid,rt){var used={},res=[],kept=actOld.filter(function(i){return out.indexOf(i)<0;});actOld.forEach(function(o){if(out.indexOf(o)<0)return;var g=grpOf(S.catalog.get(o));var m=inc.filter(function(i){return !used[i]&&grpOf(S.catalog.get(i))===g;})[0];if(!m)return;used[m]=1;if(salOf(tid,kept.concat(res,[m]),rt)<=capOf(tid)+1e-6){res.push(m);}else benched.push(pname(m)+' ('+tname(tid)+')');});return res;}
    var gA=sa.act.filter(function(i){return t.give.indexOf(i)<0;}),gB=sb.act.filter(function(i){return t.get.indexOf(i)<0;});
    if(t.swap){gA=gA.concat(subs(sa.act,t.give,t.get,t.from,c.rt.a));gB=gB.concat(subs(sb.act,t.get,t.give,t.to,c.rt.b));}
    var da=pack(t.from,na,gA),dbb=pack(t.to,nb,gB);da.rt=c.rt.a;dbb.rt=c.rt.b;
    /* points : les joueurs échangés comptent pour leur ancienne équipe jusqu'au lundi suivant */
    (function(){var cur=wkNow();
      function defer(doc,st,out,inc){
        if(!t.undoOf)out.forEach(function(i){var p=S.catalog.get(i);if(p&&st.act.indexOf(i)>=0&&!(st.r.hold&&st.r.hold[i]))doc.ext[i]={p0:p.pts,w:cur};});
        inc.forEach(function(i){if(doc.ext[i])delete doc.ext[i];else if(!t.undoOf)doc.hold[i]=cur;});
      }
      /* échange fait AVANT le verrou de la semaine (premier match du lundi) : le joueur compte pour sa nouvelle équipe pour toute la semaine, comme sur Fantrax */
      function carry(doc,st,out,doc2,inc,st2){
        var r2=function(x){return Math.round(x*100)/100;};
        out.forEach(function(i){var p=S.catalog.get(i);if(!p)return;
          if(st.act.indexOf(i)>=0&&!(st.r.hold&&st.r.hold[i])){var k=grpOf(p);doc.bk[k]=r2(doc.bk[k]-gainOf(st.r,i));}
          if(st.r.p0&&st.r.p0[i]!=null)doc2.p0[i]=st.r.p0[i];
          if(st.r.ws&&st.r.ws[i]!=null)doc2.ws[i]=st.r.ws[i];
        });
        doc.bank=r2(doc.bk.F+doc.bk.D+doc.bk.G);
      }
      if(Date.now()<lockAt(cur)){carry(da,sa,t.give,dbb,t.get,sb);carry(dbb,sb,t.get,da,t.give,sa);}
      else{defer(da,sa,t.give,t.get);defer(dbb,sb,t.get,t.give);}
    })();
    if(t.id&&!me.admin){da.via=t.id;dbb.via=t.id;} /* permet aux règles de sécurité de reconnaître l'échange accepté */
    chain=chain.then(function(){return db.doc('rosters/'+t.from).set(da);}).then(function(){return db.doc('rosters/'+t.to).set(dbb);});
  }
  if(gpk.length||tpk.length){
    var o=Object.assign({},S.picks.o);gpk.forEach(function(k){o[k]=t.to;});tpk.forEach(function(k){o[k]=t.from;});
    var n=Object.assign({},S.picks.n||{});[t.from,t.to].forEach(function(id){n[id]=tname(id);});
    var pd={o:o,n:n};if(t.id&&!me.admin)pd.via=t.id;
    chain=chain.then(function(){return db.doc('picks/main').set(pd);});
  }
  return chain.then(function(){return logTx(t.undoOf?'tradeundo':'trade',t.from,(t.undoOf?'Échange annulé : ':'Échange : ')+tname(t.from)+' donne '+tradeLine(t.give,gpk,t.ret)+' ⇄ '+tname(t.to)+' donne '+tradeLine(t.get,tpk,t.ret),t.undoOf?{undo:t.undoOf}:{tr:{from:t.from,to:t.to,give:t.give,get:t.get,gpk:gpk,tpk:tpk,ret:t.ret||{}}});}).then(function(){if(benched.length)popup('Échange conclu — alignement ajusté','Pour respecter le plafond salarial, ces joueurs arrivent au banc : '+benched.join(', ')+'.');});
}
function undoTrade(e){
  var x=e.tr,errs=[],ro=S.rosters;
  x.give.forEach(function(i){if((ro.get(x.to)||[]).indexOf(i)<0)errs.push(pname(i)+' n\'est plus chez '+tname(x.to)+'.');});
  x.get.forEach(function(i){if((ro.get(x.from)||[]).indexOf(i)<0)errs.push(pname(i)+' n\'est plus chez '+tname(x.from)+'.');});
  (x.gpk||[]).forEach(function(k){if(S.picks.o[k]!==x.to)errs.push('Un choix échangé n\'est plus chez '+tname(x.to)+'.');});
  (x.tpk||[]).forEach(function(k){if(S.picks.o[k]!==x.from)errs.push('Un choix échangé n\'est plus chez '+tname(x.from)+'.');});
  if(errs.length)return Promise.reject(new Error(errs[0]+' L\'annulation n\'est plus possible.'));
  return applyTrade({from:x.to,to:x.from,give:x.give,get:x.get,gpk:x.gpk||[],tpk:x.tpk||[],swap:true,strip:Object.keys(x.ret||{}),undoOf:e.id});
}
function setTrade(t,status){return db.doc('trades/'+t.id).update({status:status,resolved:new Date().toISOString()});}

