'use strict';
/* ---------- couleurs d'équipe ---------- */
var TCOL={'flames':'#FF5722','blues':'#1976D2','golden-knights':'#B4975A','blackhawks':'#212121','predators':'#FDD835','maple-leafs':'#0D2B7A','canadiens':'#C62828','canucks':'#00A86B','avalanche':'#7B1E3A','sharks':'#00959C','kraken':'#8FB8CC','lightning':'#00B7FF','senators':'#E91E8C'};
var PAL=['#7a3db8','#2e7d32','#ef6c00','#00838f','#5d4037','#455a64','#c2185b','#6d4c41'];
function tcol(tid){
  var o=S.ov&&S.ov.col&&S.ov.col[tid];if(o&&/^#[0-9a-fA-F]{6}$/.test(o))return o;
  var t=S.teams.get(tid),n=t?slug(t.name):'';
  for(var k in TCOL){if(n.indexOf(k)>=0)return TCOL[k];}
  var hs=0,q=String(tid);for(var i=0;i<q.length;i++)hs=(hs*31+q.charCodeAt(i))>>>0;
  return PAL[hs%PAL.length];
}
var LOGO={'flames':'CGY','blues':'STL','golden-knights':'VGK','blackhawks':'CHI','predators':'NSH','maple-leafs':'TOR','canadiens':'MTL','canucks':'VAN','avalanche':'COL','sharks':'SJS','kraken':'SEA','lightning':'TBL','senators':'OTT'};
function logoOf(tid){var t=S.teams.get(tid),n=t?slug(t.name):'';for(var k in LOGO){if(n.indexOf(k)>=0)return LOGO[k];}return null;}
function badge(tid){
  var ab=logoOf(tid),c=tcol(tid);
  if(!ab)return h('span',{class:'cdot',style:'background:'+c});
  var r=parseInt(c.slice(1,3),16),g=parseInt(c.slice(3,5),16),bl=parseInt(c.slice(5,7),16),dark=(0.299*r+0.587*g+0.114*bl)<150;
  return h('span',{class:'tbadge',style:'background:'+c+';color:'+(dark?'#fff':'#111')},ab);
}
function dot(tid,big){
  var t=S.teams.get(tid);
  if(t&&typeof t.logo==='string'&&t.logo.indexOf('data:image/')===0){
    var im=document.createElement('img');im.className='tlogo'+(big?' big':'');im.alt='';
    var sp=document.createElement('span');sp.style.display='contents';
    im.onerror=function(){sp.textContent='';sp.appendChild(badge(tid));};
    im.src=t.logo;sp.appendChild(im);return sp;
  }
  return badge(tid);
}
function resizeLogo(file){
  return new Promise(function(ok,ko){
    if(!file||!/^image\//.test(file.type)){ko(new Error('Choisis un fichier image.'));return;}
    var fr=new FileReader();
    fr.onerror=function(){ko(new Error('Lecture impossible.'));};
    fr.onload=function(){
      var im=new Image();
      im.onerror=function(){ko(new Error('Image illisible.'));};
      im.onload=function(){
        var N=128,sc=document.createElement('canvas'),sw=Math.min(im.width,512),sh=Math.round(im.height*sw/im.width);
        sc.width=sw;sc.height=sh;var sx=sc.getContext('2d');sx.drawImage(im,0,0,sw,sh);
        /* rogne les marges transparentes ou blanches pour que le logo remplisse le cadre */
        var d=sx.getImageData(0,0,sw,sh).data,x0=sw,y0=sh,x1=-1,y1=-1;
        for(var y=0;y<sh;y++)for(var x=0;x<sw;x++){var o=(y*sw+x)*4,bg=d[o+3]<12||(d[o]>243&&d[o+1]>243&&d[o+2]>243);
          if(!bg){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
        if(x1<0){x0=0;y0=0;x1=sw-1;y1=sh-1;}
        var cw0=x1-x0+1,ch0=y1-y0+1,cv=document.createElement('canvas');cv.width=N;cv.height=N;
        var cx=cv.getContext('2d'),k=Math.min(N/cw0,N/ch0),w=cw0*k,hh=ch0*k;
        cx.clearRect(0,0,N,N);cx.drawImage(sc,x0,y0,cw0,ch0,(N-w)/2,(N-hh)/2,w,hh);
        var u=cv.toDataURL('image/png');
        if(u.length>60000)u=cv.toDataURL('image/webp',0.8);
        if(u.length>60000){ko(new Error('Image trop lourde.'));return;}
        ok(u);
      };
      im.src=fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function logoCard(){
  var ids=[];
  if(me.admin)S.teams.forEach(function(_,id){ids.push(id);});
  else if(S.teams.has(me.tid))ids.push(me.tid);
  if(!ids.length||!me.canWrite)return null;
  ids.sort(function(a,b){return tname(a).localeCompare(tname(b));});
  var rows=ids.map(function(id){
    var fi=h('input',{type:'file',accept:'image/*',style:'max-width:220px'}),has=!!(S.teams.get(id)||{}).logo;
    return h('div',{class:'row',style:'align-items:center;margin-bottom:8px'},
      h('span',{style:'min-width:200px'},dot(id),h('strong',null,tname(id))),fi,
      h('button',{class:'btn sec sm',disabled:busy,onclick:function(){
        if(!fi.files||!fi.files[0]){toast('Choisis une image.',true);return;}
        resizeLogo(fi.files[0]).then(function(u){act(function(){return db.doc('teams/'+id).update({logo:u});},'Logo enregistré.');}).catch(function(e){toast(e.message,true);});
      }},'Enregistrer'),
      has?h('button',{class:'btn sec sm',disabled:busy,onclick:function(){act(function(){return db.doc('teams/'+id).update({logo:''});},'Logo retiré.');}},'Retirer'):null);
  });
  return h('div',{class:'card'},h('h2',null,'Logo de l\'équipe'),
    h('p',{class:'mute',style:'font-size:12px;margin:0 0 8px'},'Choisis une image (PNG, JPG…) : elle remplace la pastille dans tout le site. Elle est redimensionnée automatiquement.'),rows);
}
/* ---------- ajustements du commissaire ---------- */
function capOf(tid){var v=S.ov&&S.ov.cap&&S.ov.cap[tid];return (v!=null&&isFinite(v))?+v:S.cfg.cap;}
function applyOv(){S.catalog.forEach(function(p){if(p.s00==null)p.s00=(p.s0!=null?p.s0:p.s);var im=S.sd&&S.sd.sal&&S.sd.sal[p.id];p.s0=(im!=null&&isFinite(im))?+im:p.s00;var v=S.ov&&S.ov.sal&&S.ov.sal[p.id];p.ovs=(v!=null&&isFinite(v));p.s=p.ovs?+v:p.s0;});}
function saveOv(next){return db.doc('overrides/main').set({cap:next.cap||{},sal:next.sal||{},col:next.col||{}});}
function ovCopy(){return {cap:Object.assign({},S.ov.cap),sal:Object.assign({},S.ov.sal),col:Object.assign({},S.ov.col)};}

/* ---------- utilitaires ---------- */
function h(tag,attrs){
  var e=document.createElement(tag);
  if(attrs){Object.keys(attrs).forEach(function(k){
    var v=attrs[k]; if(v==null||v===false)return;
    if(k==='class')e.className=v;
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);
    else if(k==='value')e.value=v;
    else if(k==='checked')e.checked=true;
    else if(k==='disabled')e.disabled=true;
    else e.setAttribute(k,(k==='placeholder'||k==='title')?tr(v):(v===true?'':v));
  });}
  for(var i=2;i<arguments.length;i++){
    var kids=[].concat(arguments[i]);
    kids.forEach(function(c){ if(c==null||c===false)return; e.append(c&&c.nodeType?c:document.createTextNode(tr(String(c)))); });
  }
  return e;
}
function money(n){return LANG==='en'?'$'+nf.format(n)+'M':nf.format(n)+' M$';}
function tnl(id,plain){ /* nom d'équipe cliquable → page Alignement de cette équipe */
  if(!S.teams.has(id))return h(plain?'span':'strong',null,tname(id));
  return h(plain?'span':'strong',{class:'tlk',title:L('Voir l\'alignement','View lineup'),onclick:function(e){e.stopPropagation();e.preventDefault();var ov=document.getElementById('pcard');if(ov)ov.remove();ui.team=id;go('equipes');}},tname(id));}
function tname(id){var t=S.teams.get(id);return t?t.name:tr('(équipe supprimée)');}

