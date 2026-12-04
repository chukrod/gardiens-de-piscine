/* Pont entre le site et Firebase : fournit la même interface (db + utilisateur) que la version Claude. */
(function(){
  var cfg=window.FIREBASE_CONFIG||{};
  var A=window.POOL_AUTH={signedIn:false,email:'',name:'',uid:'',ready:Promise.resolve()};
  if(!window.firebase||!cfg.apiKey||/COLLE_ICI/.test(cfg.apiKey))return; /* index.html affichera le message de configuration */
  firebase.initializeApp(cfg);
  var auth=firebase.auth(),fs=firebase.firestore();
  fs.settings({ignoreUndefinedProperties:true});
  var admins=(window.POOL_ADMINS||[]).map(function(x){return String(x).toLowerCase();});
  A.ready=new Promise(function(res){
    var first=true;
    auth.onAuthStateChanged(function(u){
      var was=A.signedIn;
      A.signedIn=!!u;A.uid=u?u.uid:'';A.email=u&&u.email?u.email.toLowerCase():'';A.name=u?(u.displayName||u.email||''):'';
      if(first){first=false;res();}else if(was!==A.signedIn){location.reload();}
    });
  });
  var ua=navigator.userAgent||'';
  var inApp=/FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|Snapchat|TikTok|MicroMessenger|; wv\)/i.test(ua);
  var EN=false;try{EN=localStorage.getItem('poolLang')==='en';}catch(e){}
  var T=EN?{
    msg:"You are in an app's built-in browser (Messenger, Facebook, Instagram…), which often blocks Google sign-in.\n\nOpen this link in Chrome or Safari: menu ⋯ (top right) > \"Open in browser\".",
    banner:"To sign in, open this link in Chrome or Safari (menu ⋯ > \"Open in browser\").",
    copy:"Copy link",copied:"Link copied ✓",any:"Connect anyway",ok:"Close"
  }:{
    msg:"Tu es dans le navigateur intégré d'une application (Messenger, Facebook, Instagram…), qui bloque souvent la connexion Google.\n\nOuvre ce lien dans Chrome ou Safari : menu ⋯ (en haut à droite) > « Ouvrir dans le navigateur ».",
    banner:"Pour te connecter, ouvre ce lien dans Chrome ou Safari (menu ⋯ > « Ouvrir dans le navigateur »).",
    copy:"Copier le lien",copied:"Lien copié ✓",any:"Se connecter quand même",ok:"Fermer"
  };
  function cpy(){try{var r=navigator.clipboard.writeText(location.href);if(r&&r.catch)r.catch(function(){});}catch(e){}}
  function go(){
    var p=new firebase.auth.GoogleAuthProvider();
    return auth.signInWithPopup(p).catch(function(e){
      if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'||/missing initial state/i.test(String(e.message||''))))return auth.signInWithRedirect(p);
      alert((EN?'Sign-in failed: ':'Connexion impossible : ')+(e&&e.message?e.message:e));
    });
  }
  function inAppDialog(){
    if(document.getElementById('inapp-dlg'))return Promise.resolve();
    var o=document.createElement('div');o.id='inapp-dlg';
    o.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px';
    var bx=document.createElement('div');
    bx.style.cssText='background:#fff;color:#111;border-radius:10px;max-width:420px;width:100%;padding:18px;font:15px/1.45 system-ui;box-shadow:0 10px 40px rgba(0,0,0,.5)';
    var p=document.createElement('p');p.style.cssText='margin:0 0 14px;white-space:pre-line';p.textContent=T.msg;
    function btn(txt,bg,fg,fn){var x=document.createElement('button');x.textContent=txt;x.style.cssText='display:block;width:100%;margin:6px 0 0;padding:11px;border:0;border-radius:7px;font:600 15px system-ui;background:'+bg+';color:'+fg;x.onclick=fn;return x;}
    var cp=btn(T.copy,'#0e7490','#fff',function(){cpy();cp.textContent=T.copied;});
    var any=btn(T.any,'#e5e7eb','#111',function(){o.remove();go();});
    var cl=btn(T.ok,'transparent','#555',function(){o.remove();});
    bx.append(p,cp,any,cl);o.append(bx);document.body.append(o);
    cpy();
    return Promise.resolve();
  }
  if(inApp){
    document.addEventListener('DOMContentLoaded',function(){
      var b=document.createElement('div');
      b.style.cssText='position:sticky;top:0;z-index:99;background:#b45309;color:#fff;padding:10px 14px;font:600 14px system-ui;text-align:center';
      b.textContent=T.banner+' ';
      var a=document.createElement('a');a.textContent=T.any;a.href='#';a.style.cssText='color:#fff;text-decoration:underline;white-space:nowrap';
      a.onclick=function(ev){ev.preventDefault();go();};
      b.append(a);
      document.body.insertBefore(b,document.body.firstChild);
    });
  }
  A.signIn=function(){
    if(inApp)return inAppDialog();
    return go();
  };
  A.signOut=function(){return auth.signOut();};
  var user={
    id:async function(){return A.signedIn?A.uid:'visiteur';},
    canEdit:async function(){return A.signedIn&&admins.indexOf(A.email)>=0;},
    isOwner:async function(){return false;},
    can:async function(){return A.signedIn;}
  };
  window.claude={use:async function(n){return n==='db'?fs:n==='user'?user:null;}};
})();
