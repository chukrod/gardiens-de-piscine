/* ⚠ à côté du nom d'équipe au classement : alignement illégal (nombre d'A/D/G ou plafond salarial dépassé) */
function illegalMark(id,st){
  var c={F:0,D:0,G:0},why=[];
  st.act.forEach(function(i){var p=S.catalog.get(i);if(p)c[grpOf(p)]++;});
  [['F',L('attaquants','forwards')],['D',L('défenseurs','defensemen')],['G',L('gardien','goalie')]].forEach(function(g){if(c[g[0]]!==LIM[g[0]])why.push(c[g[0]]+'/'+LIM[g[0]]+' '+g[1]);});
  if(st.sal>capOf(id)+0.0005)why.push(L('plafond salarial dépassé','salary cap exceeded'));
  return why.length?h('span',{class:'bad',style:'margin-left:6px;cursor:help',title:L('Alignement illégal : ','Illegal lineup: ')+why.join(', ')},'⚠'):null;
}
'use strict';
/* ---------- vues ---------- */
function bar(used,cap){
  var pct=cap>0?Math.min(100,used/cap*100):0;
  return h('div',{class:'cap'+(used>cap+1e-6?' over':'')},h('i',{style:'width:'+pct+'%'}));
}
var TEAMS_LOADED=false;
function noTeamBanner(){
  if(seasonPending())return h('div',{class:'banner'},'🏒 ',L('La nouvelle saison de la LNH ('+S.meta.season+') est commencée. Les points sont gelés jusqu\'à ce que le commissaire démarre la saison du pool.','The new NHL season ('+S.meta.season+') has started. Points are frozen until the commissioner starts the pool season.'));
  if(!TEAMS_LOADED||S.teams.has(me.tid)||!me.canWrite)return null; /* pas d'alerte « sans équipe » avant la 1re lecture des équipes */
  var free=[];S.teams.forEach(function(t,id){if(!t.ownerId)free.push(id);});
  var claim=free.length?h('div',{class:'row',style:'margin:8px 0'},
    h('span',null,'Réclame ton équipe :'),
    free.map(function(id){return h('button',{class:'btn sec sm',disabled:busy,onclick:function(){
      var mg=prompt(tr('Ton prénom ?'),'');if(!mg)return;
      act(function(){return db.doc('teams/'+id).update({ownerId:me.id,manager:mg.trim().slice(0,30)});},'Équipe réclamée !');
    }},tname(id));})):null;
  var full=S.teams.size>=S.cfg.maxTeams;
  var nm=h('input',{type:'text',placeholder:'Nom de ton équipe',maxlength:40});
  var mg2=h('input',{type:'text',placeholder:'Ton prénom',maxlength:30});
  return h('div',{class:'banner'},
    h('strong',null,'Tu n\'as pas encore d\'équipe dans le pool. '),claim,
    (!free.length&&!full)?h('div',{class:'row',style:'margin-top:8px'},nm,mg2,
      h('button',{class:'btn',disabled:busy,onclick:function(){
        var name=nm.value.trim(),mgr=mg2.value.trim();
        if(!name||!mgr){toast('Entre le nom de l\'équipe et ton prénom.',true);return;}
        act(function(){
          return db.doc('teams/'+me.tid).set({name:name,manager:mgr,ownerId:me.id,created:new Date().toISOString()})
            .then(function(){return db.doc('rosters/'+me.tid).set({ids:[],act:[],bank:0,p0:{},cw:'',cn:0});});
        },'Équipe créée !');
      }},'Créer une nouvelle équipe')):(free.length?null:h('div',null,'Le pool est complet ('+S.cfg.maxTeams+' équipes).')));
}
function gamesCompareCard(rows){
  var mons=Object.keys(S.sched||{}).sort();if(!mons.length||!rows.length)return null;
  var mon=mons.indexOf(ui.cw)>=0?ui.cw:(mons.indexOf(mondayOf(wkNow()))>=0?mondayOf(wkNow()):mons[0]);
  var wkKey=WEEKS.filter(function(w){return mondayOf(w)===mon;})[0],cur=wkNow(),future=wkKey&&wkKey>cur;
  var wk=S.sched[mon]||{},today=ymd(new Date());
  var days=[0,1,2,3,4,5,6].map(function(i){return addDays(mon,i);});
  var dl=LANG==='en'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
  var data=rows.map(function(r){
    var ids=future?effPlan(r.st.r,wkKey):r.st.act,per=days.map(function(){return 0;});
    ids.forEach(function(id){var p=S.catalog.get(id);if(!p)return;(wk[p.t]||[]).forEach(function(g){var k=days.indexOf(g[0]);if(k>=0)per[k]++;});});
    return {r:r,per:per,tot:per.reduce(function(a,b){return a+b;},0)};
  });
  var maxD=days.map(function(_,k){return Math.max.apply(null,data.map(function(x){return x.per[k];}));}),maxT=Math.max.apply(null,data.map(function(x){return x.tot;}));
  data.sort(function(a,b){return b.tot-a.tot;});
  var sel=h('select',{style:'font-weight:700;color:var(--ink)',onchange:function(e){ui.cw=e.target.value;render();}},mons.map(function(m){return h('option',{value:m,selected:m===mon},new Date(m+'T12:00:00').toLocaleDateString(loc(),{day:'numeric',month:'short'})+(m===mondayOf(wkNow())?(LANG==='en'?' (current)':' (en cours)'):''));}));
  return h('div',{class:'card'},h('h2',null,L('Matchs par jour (joueurs actifs)','Games per day (active players)')),
    h('div',{class:'row',style:'margin-bottom:8px'},h('label',{style:'flex-direction:row;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--ink)'},L('Semaine du','Week of'),sel)),
    h('div',{class:'scroll'},h('table',null,
      h('thead',null,h('tr',null,h('th',null,L('Équipe','Team')),days.map(function(d,k){return h('th',{class:'n',title:d},dl[k]);}),h('th',{class:'n'},'Total'))),
      h('tbody',null,data.map(function(x){
        return h('tr',{class:(x.r.id===me.tid?'me':'')},h('td',{style:'box-shadow:inset 5px 0 0 '+tcol(x.r.id)},dot(x.r.id),tnl(x.r.id)),
          x.per.map(function(v,k){var top=v>0&&v===maxD[k];return h('td',{class:'n',style:(days[k]<today?'opacity:.5;':'')+(top?'font-weight:700;color:#facc15':'')},v||'·');}),
          h('td',{class:'n',style:x.tot===maxT?'font-weight:700;color:#facc15':'font-weight:700'},x.tot));
      })))),
    h('p',{class:'mute',style:'font-size:12px;margin:8px 0 0'},L('Nombre de joueurs actifs de chaque équipe qui jouent chaque jour'+(future?' (selon l\'alignement prévu pour cette semaine)':'')+'. En jaune : le plus élevé du jour et de la semaine.','Number of each team\'s active players who play each day'+(future?' (based on the planned lineup for that week)':'')+'. Yellow: highest for the day and the week.')));
}
function leadersCard(){
  var cats=[['F',L('Attaquant','Forward'),function(p){return p.pos!=='D'&&p.pos!=='G';}],['D',L('Défenseur','Defenseman'),function(p){return p.pos==='D';}],['G',L('Gardien','Goalie'),function(p){return p.pos==='G';}],['R',L('Recrue','Rookie'),function(p){return !!p.rk;}]];
  var all=[];S.rosters.forEach(function(ids,tid){if(!S.teams.has(tid))return;ids.forEach(function(i){var p=S.catalog.get(i);if(p)all.push({p:p,tid:tid});});});
  if(!all.length)return null;
  function ln(n){var a=String(n).split(' ');return a.length>1?a.slice(1).join(' '):n;}
  return h('div',{class:'card'},h('h2',null,L('Meneurs par catégorie','Category leaders')),
    h('div',{style:'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 18px'},cats.map(function(c){
      var top=all.filter(function(x){return c[2](x.p);}).sort(function(a,b){return (b.p.pts||0)-(a.p.pts||0);}).slice(0,3);
      return h('div',null,h('div',{style:'font-weight:700;margin-bottom:4px'},c[1]),
        h('table',{style:'min-width:0;table-layout:fixed'},h('tbody',null,top.map(function(x){
          return h('tr',{class:x.tid===me.tid?'me':''},h('td',{style:'width:46px;padding:7px 0 7px 2px'},dot(x.tid)),h('td',{style:'padding:7px 2px;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},h('a',{href:'#',class:'plink',role:'button',style:'text-decoration:none',title:x.p.n,onclick:function(e){e.preventDefault();openPlayer(x.p.id);}},ln(x.p.n))),h('td',{class:'n',style:'width:38px;padding:7px 2px 7px 0;font-size:13px'},h('strong',null,r1(x.p.pts||0))));
        }))));
    })));
}
function dayPts(tid){
  /* points ESPN de la journée pas encore comptés dans les données du robot */
  if(!LV.ts||LV.date!==eveDate())return 0;
  var upd=Date.parse(S.meta.updated)||0,tot=0;
  teamStat(tid).act.forEach(function(i){var r=LV.st.get(i);if(!r)return;
    var e=LV.ev.filter(function(x){return x.id===r.ev;})[0];
    if(e&&e.state==='post'&&upd>Date.parse(e.date)+3.25*3600000)return;
    tot+=r.pts;});
  return tot;
}
function vStand(){
  if(ui.ldOff)ui.ldOff=0;
  if(ui.season==='cur'&&(!LV.try0||Date.now()-LV.try0>60000||activeNames().size!==LV.nn||LV.want!==viewDate()))loadLive();
  var rows=[];S.teams.forEach(function(t,id){var st=teamStat(id);rows.push({id:id,t:t,st:st,dp:dayPts(id)});});
  rows.sort(function(a,b){return (b.st.pts+b.dp)-(a.st.pts+a.dp)||a.st.sal-b.st.sal;});
  var rank=0,prev=null,lead=rows.length?rows[0].st.pts+rows[0].dp:0;
  var body=rows.map(function(r,i){
    var tp=r.st.pts+r.dp;if(tp!==prev){rank=i+1;prev=tp;}
    var cap=capOf(r.id),gp=Math.max(0,r.st.act.reduce(function(t,i){var p=S.catalog.get(i);return t+(p&&p.gp?p.gp:0);},0)+gpOffOf(r.id)),d=lead-tp;
    return h('tr',{class:'click'+(r.id===me.tid?' me':''),onclick:function(){ui.team=r.id;go('equipes');}},
      h('td',{class:'n',style:'box-shadow:inset 5px 0 0 '+tcol(r.id)},rank),h('td',null,dot(r.id),tnl(r.id),illegalMark(r.id,r.st)),
      h('td',{class:'n'},r1(weekPts(r.id,r.st)+r.dp)),
      h('td',{class:'ctr'},h('strong',null,r1(tp)),d>=0.05?h('span',{class:'bad',style:'margin-left:6px;font-size:12px'},'(−'+r1(d)+')'):null),
      h('td',{class:'n'},gp?(r.st.pts/gp).toFixed(2):'—'),
      h('td',{class:'n'},r1(r.st.grp.F)),h('td',{class:'n'},r1(r.st.grp.D)),h('td',{class:'n'},r1(r.st.grp.G)),
      h('td',{class:'n'},inf.format(gp)),
      h('td',{class:'n'+(cap-r.st.sal<0?' bad':'')},money(cap-r.st.sal),(S.ov.cap&&S.ov.cap[r.id]!=null)?h('span',{class:'mute',title:'Plafond ajusté par le commissaire (défaut : '+money(S.cfg.cap)+')'},' ✎'):null));
  });
  var wkCard=null;
  if(WKS&&rows.length){
    var ci=WEEKS.indexOf(wkNow())+1,ncol=Math.max(ci,WKS.labels.length);
    var val=function(id,i){var a=WKS.teams[id];if(i===ci)return weekPts(id,teamStat(id))+dayPts(id);
      if(i>WKS.labels.length){var b0=WB[WEEKS[i-1]],b1=WB[WEEKS[i]];
        return b0&&b1&&b0[id]!=null&&b1[id]!=null?Math.max(0,b1[id]-b0[id]):null;}
      return a&&a[i-1]!=null?a[i-1]:null;};
    var top={};for(var wi=1;wi<=ncol;wi++){var mx=-1;rows.forEach(function(r){var v=val(r.id,wi);if(v!=null&&v>mx)mx=v;});top[wi]=mx;}
    var hd=[h('th',null,'Équipe')];
    for(var wj=1;wj<=ncol;wj++)hd.push(h('th',{class:'n',title:wj===ci?tr('Semaine en cours'):(WKS.labels[wj-1]||wkLabel(WEEKS[wj-1]))},(LANG==='en'?'W':'S')+wj+(wj===ci?'*':'')));
    hd.push(h('th',{class:'n',title:tr('Moyenne des semaines terminées')},tr('Moy.')));
    var wbody=rows.map(function(r){
      var cells=[h('td',{style:'box-shadow:inset 5px 0 0 '+tcol(r.id)},dot(r.id),tnl(r.id))],sum=0,n=0;
      for(var wk=1;wk<=ncol;wk++){
        var v=val(r.id,wk);
        if(v!=null&&wk<ci){sum+=v;n++;}
        cells.push(h('td',{class:'n'+(v!=null&&v===top[wk]?' top':''),style:v!=null&&v===top[wk]?'font-weight:700;color:#facc15':(wk===ci?'opacity:.75':'')},v==null?'—':r1(v)));
      }
      cells.push(h('td',{class:'n'},n?r1(sum/n):'—'));
      return h('tr',null,cells);
    });
    wkCard=h('div',{class:'card'},h('h2',null,'Historique par semaine'),
      h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,hd)),h('tbody',null,wbody))));
  }
  return h('div',null,noTeamBanner(),
    h('div',{class:'card'},h('h2',null,'Classement'),
      rows.length?h('div',{class:'scroll'},h('table',null,
        h('thead',null,h('tr',null,h('th',{class:'n'},'#'),h('th',null,'Équipe'),h('th',{class:'n'},'Pts sem.'),h('th',{class:'ctr'},'Pts total'),h('th',{class:'n'},'Pts/MJ'),h('th',{class:'n'},'Pts A'),h('th',{class:'n'},'Pts D'),h('th',{class:'n'},'Pts G'),h('th',{class:'n'},'MJ'),h('th',{class:'n'},'Marge'))),
        h('tbody',null,body))):h('div',{class:'empty'},'Aucune équipe. Le commissaire peut importer les équipes depuis l\'onglet Bettman.')),leadersCard(),gamesCompareCard(rows),wkCard,txLogCard());
}
function vRos(L){
  function blk(st,tt){
    var a=L.filter(function(x){return x[2]===st;});if(!a.length)return null;
    var o={F:0,D:1,G:2};a.sort(function(x,y){return o[x[1]]-o[y[1]]||y[3]-x[3];});
    var sum=a.reduce(function(t,x){return t+x[3];},0);
    return h('div',null,h('h3',{style:'margin:10px 0 4px;font-size:14px'},tt+' · '+r1(sum)+' pts'),
      h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Pos'),h('th',null,'Joueur'),h('th',{class:'n'},'Pts'),h('th',{class:'n'},'MJ'))),
      h('tbody',null,a.map(function(x){return h('tr',null,h('td',null,posBadge(x[1])),h('td',null,x[0]),h('td',{class:'n'},r1(x[3])),h('td',{class:'n'},x[4]));})))));
  }
  return h('div',null,blk(1,'Actifs'),blk(2,'Banc'));
}
function slabel(y){return y+'-'+String((y+1)%100).padStart(2,'0');}
function vSeason(y){
  var se=HIST.seasons.filter(function(x){return x.y===y;})[0];
  if(!se)return h('div',{class:'empty'},'Saison introuvable.');
  var lead=se.rows[0][2],ros=se.ros||null;
  var tn=se.rows.map(function(r){return r[1];});if(!ros||tn.indexOf(ui.sTeam)<0)ui.sTeam=tn[0];
  function who(a){return h('strong',null,a[0]);}
  var body=se.rows.map(function(r){
    var gp=r[4],d=lead-r[2];
    return h('tr',{class:ros&&ros[r[1]]?'click':'',onclick:function(){if(ros&&ros[r[1]]){ui.sTeam=r[1];render();var e=document.getElementById('sRos');if(e)e.scrollIntoView({behavior:'smooth'});}}},h('td',{class:'n'},r[0]),h('td',null,h('strong',null,r[1])),
      h('td',{class:'ctr'},h('strong',null,r1(r[2])),d>=0.05?h('span',{class:'bad',style:'margin-left:6px;font-size:12px'},'(−'+r1(d)+')'):null),
      h('td',{class:'n'},r[3]?r[3].toFixed(2):'—'),h('td',{class:'n'},r[5]==null?'—':r1(r[5])),h('td',{class:'n'},r[6]==null?'—':r1(r[6])),h('td',{class:'n'},r[7]==null?'—':r1(r[7])),h('td',{class:'n'},inf.format(gp)));
  });
  var tit={};HIST.seasons.forEach(function(x){var k=x.c[0];(tit[k]=tit[k]||[]).push(slabel(x.y));});
  var pal=Object.keys(tit).sort(function(a,b){return tit[b].length-tit[a].length||a.localeCompare(b);}).map(function(k){
    return h('tr',null,h('td',null,h('strong',null,k)),h('td',{class:'n'},tit[k].length),h('td',null,tit[k].sort().reverse().join(', ')));});
  return h('div',null,
    h('div',{class:'card'},h('h2',null,'Saison '+slabel(y)+' · Classement final'),
      h('div',{class:'champ'},
        h('div',null,h('small',null,'🏆 Champion'),who(se.c),h('small',null,se.c[1])),
        h('div',null,h('small',null,'2e'),who(se.s),h('small',null,se.s[1])),
        h('div',null,h('small',null,'3e'),who(se.t),h('small',null,se.t[1])),
        h('div',null,h('small',null,'Meilleur pointage'),h('strong',null,se.hi[0]+' · '+r1(se.hi[1]))),
        h('div',null,h('small',null,'Plus bas pointage'),h('strong',null,se.lo[0]+' · '+r1(se.lo[1])))),
      h('div',{class:'scroll'},h('table',null,
        h('thead',null,h('tr',null,h('th',{class:'n'},'#'),h('th',null,'Équipe'),h('th',{class:'ctr'},'Pts total'),h('th',{class:'n'},'Pts/MJ'),h('th',{class:'n'},'Pts A+D'),h('th',{class:'n'},'Pts G'),h('th',{class:'n'},'Buts A+D'),h('th',{class:'n'},'MJ'))),
        h('tbody',null,body))),
      h('p',{class:'mute',style:'margin:10px 0 0;font-size:12px'},'Données copiées de l\'historique de la ligue sur Fantrax. Pts A+D : points des patineurs (attaquants et défenseurs).'),
      h('p',null,h('button',{type:'button',onclick:function(){ui.season='cur';render();}},'← Retour à la saison actuelle'))),
    ros?h('div',{class:'card',id:'sRos'},h('h2',null,'Alignements'),
      h('p',null,(function(){var sel=h('select',{onchange:function(){ui.sTeam=this.value;render();}},tn.map(function(n){return h('option',{value:n},n);}));sel.value=ui.sTeam;return sel;})()),
      vRos(ros[ui.sTeam]||[]),
      h('p',{class:'mute',style:'margin:8px 0 0;font-size:12px'},'Alignement en fin de saison tel que conservé par Fantrax (joueurs échangés ou libérés en cours d\'année non inclus). Pts et MJ : statistiques créditées par Fantrax.')):null,
    h('div',{class:'card'},h('h2',null,'Palmarès'),
      h('div',{class:'scroll'},h('table',null,h('thead',null,h('tr',null,h('th',null,'Équipe'),h('th',{class:'n'},'Titres'),h('th',null,'Saisons'))),h('tbody',null,pal)))));
}
function posBadge(p){return h('span',{class:'pos '+(p==='D'?'D':p==='G'?'G':'F')},p||'—');}
function salCell(p){return p?h('span',null,money(p.s),p.est?h('span',{class:'mute',title:'Salaire estimé'},' ~'):null,p.ovs?h('span',{class:'mute',title:'Salaire ajusté par le commissaire (original : '+money(p.s0)+')'},' ✎'):null):'—';}
/* identifiants NHL.com des joueurs (lien direct vers le profil) */
var NHLID={"connor-mcdavid":8478402,"leon-draisaitl":8477934,"kirill-kaprizov":8478864,"evan-bouchard":8480803,"kyle-connor":8478398,"jack-eichel":8478403,"sebastian-aho":8478427,"auston-matthews":8479318,"jake-oettinger-g":8479979,"macklin-celebrini":8484801,"jack-hughes":8481559,"mark-scheifele":8476460,"matthew-tkachuk":8479314,"quinn-hughes":8480800,"tim-stutzle":8482116,"matt-boldy":8481557,"cutter-gauthier":8483445,"mikael-granlund":8475798,"nikita-kucherov":8476453,"jason-robertson":8480027,"jake-guentzel":8477404,"mitch-marner":8478483,"david-pastrnak":8477956,"logan-cooley":8483431,"clayton-keller":8479343,"mikko-rantanen":8478420,"tage-thompson":8479420,"nathan-mackinnon":8477492,"brock-boeser":8478444,"leo-carlsson":8484153,"filip-forsberg":8476887,"martin-necas":8480039,"beckett-sennecke":8484762,"joel-eriksson-ek":8478493,"adam-fox":8479323,"jackson-lacombe":8481605,"robert-thomas":8480023,"artturi-lehkonen":8477476,"cale-makar":8480069,"steven-stamkos":8474564,"pyotr-kochetkov-g":8481611,"jackson-blake":8482809,"seth-jones":8477495,"roman-josi":8474600,"jack-quinn":8482097,"lucas-raymond":8482078,"matthew-schaefer":8485366,"mikhail-sergachev":8479410,"brady-tkachuk":8480801,"mackenzie-blackwood-g":8478406,"brandon-hagel":8479542,"william-nylander":8477939,"ryan-o-reilly":8475158,"artemi-panarin":8478550,"lane-hutson":8483457,"kent-johnson":8482660,"vasily-podkolzin":8481617,"jack-roslovic":8478458,"logan-stankoven":8482702,"andrei-svechnikov":8480830,"devon-toews":8478038,"zach-werenski":8478460,"jesper-wallstedt-g":8482661,"joel-hofer-g":8480981,"karel-vejmelka-g":8478872,"zach-benson":8484145,"jesper-bratt":8479407,"morgan-geekie":8479987,"roope-hintz":8478449,"wyatt-johnston":8482740,"evgeni-malkin":8471215,"brock-nelson":8475754,"sam-reinhart":8477933,"mark-stone":8475913,"carter-verhaeghe":8477409,"drake-batherson":8480208,"nikolaj-ehlers":8477940,"tomas-hertl":8476881,"dylan-holloway":8482077,"bo-horvat":8477500,"roman-kantserov":8484390,"erik-karlsson":8474578,"alexis-lafreniere":8482109,"ryan-leonard":8484186,"elias-lindholm":8477496,"cole-perfetti":8482149,"gabriel-vilardi":8480014,"john-carlson":8474590,"cole-caufield":8481540,"trevor-connelly":8484803,"joel-farabee":8480797,"shayne-gostisbehere":8476906,"matvei-michkov":8484387,"jake-neighbours":8482089,"shane-pinto":8481596,"darren-raddysh":8478178,"nick-suzuki":8480018,"mika-zibanejad":8476459,"jacob-fowler-g":8484170,"linus-ullmark-g":8476999,"jeremy-swayman-g":8480280,"devon-levi-g":8482221,"arseny-gritsyuk":8481721,"j-t-miller":8476468,"brayden-schenn":8475170,"nick-schmaltz":8477951,"will-smith":8484227,"jimmy-snuggerud":8483516,"alex-tuch":8477949,"pavel-zacha":8478401,"ilya-sorokin-g":8478009,"sam-bennett":8477935,"philip-broberg":8481598,"berkly-catton":8484800,"blake-coleman":8476399,"easton-cowan":8484158,"dylan-cozens":8481528,"rasmus-dahlin":8480839,"miro-heiskanen":8480036,"nico-hischier":8480002,"simon-holmstrom":8481601,"filip-hronek":8479425,"cole-hutson":8484873,"nazem-kadri":8475172,"alex-laferriere":8482155,"jonathan-lekkerimaki":8483476,"brayden-point":8478010,"sam-rinzel":8483506,"dylan-strome":8478440,"darcy-kuemper-g":8475311,"michael-amadio":8478020,"viktor-arvidsson":8478042,"ivan-barbashev":8477964,"connor-bedard":8484144,"alex-debrincat":8479337,"luke-hughes":8482684,"patrick-kane":8474141,"tristan-luneau":8483482,"gavin-mckenna":8486067,"dmitry-orlov":8475200,"jj-peterka":8482175,"owen-power":8482671,"ivar-stenberg":8486103,"vincent-trocheck":8476389,"andrei-vasilevskiy-g":8476883,"connor-hellebuyck-g":8476945,"sidney-crosby":8471675,"jamie-drysdale":8482142,"christian-dvorak":8477989,"dylan-guenther":8482699,"t-j-hughes":8486171,"kaapo-kakko":8481554,"frank-nazar":8483493,"juuse-saros-g":8477424,"jacob-markstrom-g":8474593,"matty-beniers":8482665,"jakob-chychrun":8479345,"anthony-cirelli":8478519,"charlie-coyle":8475745,"jake-debrusk":8478498,"jordan-eberle":8474586,"kasperi-kapanen":8477953,"adrian-kempe":8477960,"matthew-knies":8482720,"travis-konecny":8478439,"gabriel-landeskog":8476455,"michael-misa":8485402,"brandon-montour":8477986,"mackie-samoskevich":8482713,"jake-sanderson":8482105,"moritz-seider":8481542,"tyler-toffoli":8475726,"trevor-zegras":8481533,"denver-barkey":8484142,"justin-barron":8482111,"connor-brown":8477015,"william-carrier":8477478,"pierre-luc-dubois":8479400,"emmitt-finnie":8484471,"tyson-foerster":8482159,"morgan-frost":8480028,"claude-giroux":8473512,"thomas-harley":8481581,"william-karlsson":8476448,"kirill-marchenko":8480893,"mason-mctavish":8482745,"timo-meier":8478414,"fraser-minten":8483489,"casey-mittelstadt":8479999,"noah-ostlund":8483500,"neal-pionk":8480145,"rickard-rakell":8476483,"jaden-schwartz":8475768,"juraj-slafkovsky":8483515,"spencer-knight-g":8481519,"arturs-silovs-g":8481668,"anthony-stolarz-g":8476932,"tristan-jarry-g":8477465,"tyler-bertuzzi":8477479,"pavel-buchnevich":8477402,"thomas-chabot":8478469,"brandt-clarke":8482730,"charle-edouard-d-astous":8480426,"anton-frondell":8485391,"frederick-gaudreau":8477919,"matvei-gridin":8484860,"taylor-hall":8475791,"dougie-hamilton":8476462,"barrett-hayton":8480849,"mark-jankowski":8476873,"seth-jarvis":8482093,"tye-kartye":8481789,"jordan-kyrou":8479385,"anders-lee":8475314,"anton-lundell":8482113,"mason-marchment":8478975,"simon-nemec":8483495,"victor-olofsson":8478109,"morgan-rielly":8476853,"evan-rodrigues":8478542,"mattias-samuelsson":8480807,"yegor-sharangovich":8481068,"chandler-stephenson":8476905,"sean-walker":8480336,"dawson-mercer":8482110,"stuart-skinner-g":8479973,"dylan-garand-g":8482193,"brandon-bussi-g":8483548,"morgan-barron":8480289,"vince-dunn":8478407,"mattias-ekholm":8475218,"james-hagens":8485395,"pontus-holmberg":8480995,"boone-jenner":8476432,"kaedan-korczak":8481527,"peyton-krebs":8481522,"kris-letang":8471724,"jordan-martinook":8476921,"charlie-mcavoy":8479325,"alex-newhook":8481618,"dylan-samberg":8480049,"ryan-strome":8476458,"kailer-yamamoto":8479977,"fabian-zetterlund":8480188,"logan-thompson-g":8480313,"josh-anderson":8476981,"jonatan-berggren":8481013,"jesper-boqvist":8480003,"michael-brandsegg-nygard":8484794,"bobby-brink":8481553,"judd-caulfield":8481538,"andrew-copp":8477429,"pavel-dorofeyev":8481604,"drew-doughty":8474563,"victor-eklund":8485388,"luke-evangelista":8482146,"adam-fantilli":8484166,"stephen-halliday":8483676,"nils-hoglander":8481535,"brett-howden":8479353,"linus-karlsson":8481024,"parker-kelly":8480448,"alex-killorn":8473986,"matias-maccelli":8481711,"valeri-nichushkin":8477501,"ryan-nugent-hopkins":8476454,"liam-ohgren":8483499,"andrew-peeke":8479369,"aliaksei-protas":8481656,"eric-robinson":8480762,"john-tavares":8475166,"teuvo-teravainen":8476882,"danila-yurov":8483525,"ukko-pekka-luukkonen-g":8480045,"carter-hart-g":8479394,"cam-talbot-g":8475660,"adin-hill-g":8478499,"daniil-tarasov-g":8480193,"oliver-bjorkstrand":8477416,"jonas-brodin":8476463,"anthony-duclair":8477407,"jake-evans":8478133,"erik-haula":8475287,"mathieu-joseph":8478472,"jesperi-kotkaniemi":8480829,"mason-lohrei":8482511,"sam-malinski":8484258,"porter-martone":8485406,"michael-mccarron":8477446,"connor-mcmichael":8481580,"josh-morrissey":8477504,"zayne-parekh":8484768,"brett-pesce":8477488,"marco-rossi":8482079,"travis-sanheim":8477948,"damon-severson":8476923,"jacob-trouba":8476885,"adam-wilsby":8482482,"yaroslav-askarov-g":8482137,"john-gibson-g":8476434,"jake-allen-g":8474596,"michael-dipietro-g":8480022,"laurent-brossoit-g":8476316,"joel-armia":8476469,"jamie-benn":8473994,"zachary-bolduc":8482737,"zeev-buium":8484798,"noah-cates":8480220,"ross-colton":8479525,"paul-cotter":8481032,"sean-couturier":8476461,"lawson-crouse":8478474,"lars-eller":8474189,"samuel-girard":8479398,"emil-heineman":8482476,"wyatt-kaiser":8482176,"adam-klapka":8483609,"jiri-kulich":8483468,"hendrix-lapierre":8482148,"adam-lowry":8476392,"anthony-mantha":8477511,"brayden-mcnabb":8475188,"pavel-mintyukov":8483490,"nick-paul":8477426,"martin-pospisil":8481028,"ilya-protas":8484999,"tyler-seguin":8475794,"cole-sillinger":8482705,"brady-skjei":8476869,"jared-spurgeon":8474716,"pius-suter":8480459,"sandis-vilmanis":8483771,"joey-daccord-g":8478916,"rasmus-andersson":8478397,"mikael-backlund":8474150,"mavrik-bourque":8482145,"braeden-bowman":8483890,"quinton-byfield":8482124,"erik-cernak":8478416,"j-t-compher":8477456,"phillip-danault":8476479,"josh-doan":8482659,"noah-dobson":8480865,"ryan-donato":8477987,"aaron-ekblad":8477932,"ryker-evans":8482858,"justin-faulk":8475753,"ridly-greig":8482092,"erik-gustafsson":8476979,"ryan-hartman":8477451,"ville-koivunen":8482758,"chris-kreider":8475184,"nils-lundkvist":8480878,"logan-mailloux":8482733,"trevor-moore":8479675,"jean-gabriel-pageau":8476419,"kyle-palmieri":8475151,"troy-stecher":8479442,"shea-theodore":8477447,"owen-tippett":8480015,"tim-washe":8485512,"mackenzie-weegar":8477346,"artem-zub":8482245,"dustin-wolf-g":8481692,"philipp-grubauer-g":8475831,"sebastian-cossa-g":8482657,"akira-schmid-g":8481033,"nico-daws-g":8482076,"joonas-korpisalo-g":8476914,"joseph-woll-g":8479361,"devin-cooley-g":8482445,"alexandre-carrier":8478851,"colton-dach":8482703,"kirby-dach":8481523,"tony-deangelo":8477950,"dylan-demelo":8476331,"dalibor-dvorsky":8484164,"adam-edstrom":8481726,"vladislav-gavrikov":8478882,"arttu-hyry":8484938,"alex-iafallo":8480113,"alexander-kerfoot":8477021,"eetu-luostarinen":8480185,"jeff-malott":8482408,"jonathan-marchessault":8476539,"jack-mcbain":8480855,"jared-mccann":8477955,"ilya-mikheyev":8481624,"k-andre-miller":8480817,"sean-monahan":8477497,"oliver-moore":8484197,"jamie-oleksiak":8476467,"nicolas-roy":8478462,"max-sasson":8484136,"nick-seeler":8476372,"ryan-shea":8478854,"kiefer-sherwood":8480748,"colton-sissons":8476925,"kevin-stenlund":8478831,"aydar-suniev":8484234,"fedor-svechkov":8482768,"philip-tomasino":8481577,"tom-wilson":8476880,"nikita-zadorov":8477507,"dylan-larkin":8477946,"matthew-wood":8484241,"shane-wright":8483524,"alex-nedeljkovic-g":8477968,"justus-annunen-g":8481020,"colten-ellis-g":8481551,"scott-wedgewood-g":8475809,"anthony-beauvillier":8478463,"viggo-bjorck":8486025,"teddy-blueger":8476927,"oliver-bonk":8484148,"brent-burns":8470613,"declan-carlile":8483398,"jonathan-castagna":8484154,"jalen-chatfield":8478970,"egor-chinakhov":8482475,"filip-chytil":8480078,"sam-colangelo":8482118,"connor-dewar":8480980,"jack-drury":8480835,"cody-glass":8479996,"collin-graf":8484911,"tanner-jeannot":8479661,"mark-kastelic":8480355,"marat-khusnutdinov":8482177,"tyler-kleven":8482095,"noah-laba":8483690,"blake-lizotte":8481481,"amadeus-lombardi":8483695,"denton-mateychuk":8483485,"jake-mccabe":8476931,"bobby-mcmann":8482259,"ben-meyers":8483570,"niko-mikkola":8478859,"nikita-nesterenko":8481754,"ondrej-palat":8476292,"matthew-poitras":8483505,"matt-roy":8478911,"jaccob-slavin":8476958,"cole-smith":8482062,"jordan-spence":8481606,"jack-st-ivany":8481030,"jayden-struble":8481593,"ryan-winterton":8482751,"olen-zellweger":8482803,"alex-ovechkin":8471214,"igor-shesterkin-g":8478048,"declan-chisholm":8480990,"jake-christiansen":8481161,"luca-del-bel-belluz":8483432,"jason-dickinson":8477450,"brian-dumoulin":8475208,"martin-fehervary":8480796,"cam-fowler":8475764,"a-j-greer":8478421,"kaiden-guhle":8482087,"nicolas-hague":8479980,"noah-hanifin":8478396,"victor-hedman":8475167,"zach-hyman":8475786,"anton-johansson":8483679,"aleksanteri-kaskimaki":8483463,"scott-laughton":8476872,"hampus-lindholm":8476854,"olli-maatta":8476874,"zack-macewen":8479772,"andrew-mangiapane":8478233,"ryan-mcdonagh":8474151,"ian-moore":8482178,"alexander-nikishin":8482100,"drew-o-connor":8482055,"mathieu-olivier":8479671,"colton-parayko":8476892,"rasmus-ristolainen":8477499,"jonas-siegenthaler":8478399,"justin-sourdif":8482088,"logan-stanley":8479378,"alexandre-texier":8480074,"eeli-tolvanen":8480009,"frank-vatrano":8478366,"alex-vlasic":8481568,"william-wallinder":8482171,"zach-whitecloud":8480727,"mats-zuccarello":8475692,"leevi-merilainen-g":8482447,"lukas-dostal-g":8480843,"jet-greaves-g":8482982,"jakub-dobes-g":8482487,"dennis-hildeby-g":8483710,"noel-acciari":8478569,"arshdeep-bains":8483395,"mathew-barzal":8478445,"frederic-brunet":8483017,"casey-cizikas":8475231,"nick-cousins":8476393,"brandon-duhaime":8479520,"sean-durzi":8480434,"joel-edmundson":8476441,"kevin-fiala":8477942,"alex-formenton":8480029,"adam-gaudette":8478874,"conor-geekie":8483447,"gage-goncalves":8482201,"ryan-greene":8483450,"lenni-hameenaho":8484177,"drew-helleson":8481563,"ben-hutton":8477018,"matthew-kessel":8482516,"michael-kesselring":8480891,"brett-kulak":8476967,"yan-kuznetsov":8482165,"andre-lee":8481732,"brad-marchand":8473419,"john-marino":8478507,"mike-matheson":8476875,"carter-mazur":8482802,"ryan-mcleod":8480802,"roger-mcqueen":8485400,"owen-michaels":8486161,"logan-o-connor":8481186,"marcus-pettersson":8477969,"bryan-rust":8475810,"yakov-trenin":8478508,"maxim-tsyplakov":8484958,"alexander-wennberg":8477505,"arber-xhekaj":8482964,"sergei-bobrovsky-g":8475683,"samuel-ersson-g":8481035,"sergei-murashov-g":8483703,"ville-husso-g":8478024,"jordan-binnington-g":8476412,"charlie-lindgren-g":8479292,"nolan-allan":8482700,"owen-beck":8483424,"brandon-carlo":8478443,"igor-chernyshov":8484994,"ben-chiarot":8475279,"ethan-del-mastro":8482807,"nicolas-deslauriers":8475235,"sam-dickinson":8484806,"nic-dowd":8475343,"brock-faber":8482122,"mario-ferraro":8479983,"warren-foegele":8477998,"nick-foligno":8473422,"gustav-forsling":8478055,"zemgus-girgensons":8476878,"justin-hryckowian":8484829,"oliver-kapanen":8482775,"joel-kiviranta":8481641,"cole-koepke":8481043,"tyson-kozak":8482896,"dmitry-kulikov":8475179,"josh-mahura":8479372,"beck-malenstyn":8479359,"josh-manson":8476312,"nikolas-matinpalo":8484321,"rutger-mcgroarty":8483487,"ivan-miroshnichenko":8483491,"stefan-noesen":8476474,"ryan-pulock":8477506,"michael-rasmussen":8479992,"reid-schaefer":8483513,"luke-schenn":8474568,"nate-schmidt":8477220,"stian-solberg":8484859,"jordan-staal":8473533,"juuso-valimaki":8479976,"dmitri-voronkov":8481716,"tom-willander":8484240,"filip-hallander":8480842,"zach-bogosian":8474567,"michael-carcone":8479619,"cody-ceci":8476879,"mitchell-chaffee":8482070,"jaroslav-chmelar":8482877,"ty-dellandrea":8480848,"vincent-desharnais":8479576,"radek-faksa":8476889,"haydn-fleury":8477938,"brendan-gallagher":8475848,"marc-gatcomb":8483553,"jordan-greenway":8478413,"joel-hanley":8477810,"konsta-helenius":8484797,"isaac-howard":8483455,"adam-jiricek":8484790,"albert-johansson":8481607,"dakota-joshua":8478057,"noah-juulsen":8478454,"marco-kasper":8483464,"jeremy-lauzon":8478468,"raphael-lavoie":8481534,"artyom-levshunov":8484783,"zach-metsa":8484305,"connor-murphy":8476473,"darnell-nurse":8477498,"sam-o-reilly":8484770,"zack-ostapchuk":8482859,"adam-pelech":8476917,"corey-perry":8470621,"eric-pohlkamp":8484421,"ivan-provorov":8478500,"jacob-quillan":8484901,"calum-ritchie":8484221,"spencer-stastney":8481056,"sam-steel":8479351,"alexey-toropchenko":8480281,"alex-turcotte":8481532,"jeffrey-viel":8479705,"florian-xhekaj":8484403,"jason-zucker":8475722,"semyon-varlamov-g":8473575,"casey-desmith-g":8479193,"clay-stevenson-g":8483532,"drew-commesso-g":8482123,"kevin-bahl":8480860,"tyrel-bauer":8482459,"simon-benoit":8481122,"michael-bunting":8478047,"luca-cagnoni":8484152,"sam-carrick":8475842,"connor-clifton":8477365,"dylan-coghlan":8479639,"ivan-demidov":8484984,"brenden-dillon":8475455,"william-eklund":8482667,"ty-emberson":8480834,"adam-engstrom":8483686,"marcus-foligno":8475220,"glenn-gawdin":8478446,"barclay-goodrow":8476624,"yanni-gourde":8476826,"tyson-hinds":8482731,"hayden-hodgson":8478173,"dominic-james":8483752,"david-jiricek":8483460,"matt-kiersted":8482641,"keegan-kolesar":8478434,"johnathan-kovacevic":8480192,"adam-larsson":8476457,"timothy-liljegren":8480043,"esa-lindell":8476902,"scott-morrow":8482666,"shakir-mukhamadullin":8482166,"tyler-myers":8474574,"brennan-othmann":8482747,"vitali-pinchuk":8486189,"ryan-poehling":8480068,"taylor-raddysh":8479390,"mike-reilly":8476422,"isak-rosen":8482765,"scott-sabourin":8477149,"braden-schneider":8482073,"david-spacek":8483766,"otto-stenberg":8484230,"nico-sturm":8481477,"chris-tanev":8475690,"troy-terry":8478873,"conor-timmins":8479982,"jack-williams":8485469,"brayden-yager":8484242,"anton-forsberg-g":8476341,"kevin-lankinen-g":8480947,"filip-gustavsson-g":8479406,"oskar-back":8480840,"uvis-balinskis":8484304,"aleksander-barkov":8477493,"adam-beckman":8481550,"lian-bichsel":8483425,"colin-blackwell":8476278,"nick-blankenburg":8483565,"yegor-borikov":8485594,"justin-brazeau":8479638,"guillaume-brisebois":8478465,"andre-burakovsky":8477444,"bowen-byram":8481524,"ian-cole":8474013,"louis-crevier":8481806,"dillon-dube":8479346,"oliver-ekman-larsson":8475171,"andreas-englund":8477971,"cale-fleury":8479985,"trent-frederic":8479365,"conor-garland":8478856,"radko-gudas":8475462,"erik-gudbranson":8475790,"garnet-hathaway":8477903,"samuel-helenius":8482726,"daemon-hunt":8482094,"ross-johnston":8477527,"kevin-korchinski":8483466,"sean-kuraly":8476374,"zachary-l-heureux":8482742,"jacob-melanson":8482874,"dakota-mermis":8477541,"travis-mitchell":8484262,"j-j-moser":8482655,"vladislav-namestnikov":8476480,"liam-o-brien":8477070,"ville-ottavainen":8482866,"david-perron":8474102,"mikael-pyyhtia":8482451,"aatu-raty":8482691,"cole-reinhardt":8481133,"marshall-rifai":8483546,"elias-salomonsson":8483510,"elmer-soderblom":8481725,"trevor-van-riemsdyk":8477845,"jake-walman":8478013,"parker-wotherspoon":8478450,"alex-lyon-g":8479312};
