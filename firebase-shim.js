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
  var MSG="Tu es dans le navigateur intégré d'une application (Messenger, Facebook, Instagram…), qui bloque la connexion Google.\n\nOuvre ce lien dans Chrome ou Safari : menu ⋯ (en haut à droite) > « Ouvrir dans le navigateur ».";
  if(inApp){
    document.addEventListener('DOMContentLoaded',function(){
      var b=document.createElement('div');
      b.style.cssText='position:sticky;top:0;z-index:99;background:#b45309;color:#fff;padding:10px 14px;font:600 14px system-ui;text-align:center';
      b.textContent="Pour te connecter, ouvre ce lien dans Chrome ou Safari (menu ⋯ > « Ouvrir dans le navigateur »).";
      document.body.insertBefore(b,document.body.firstChild);
    });
  }
  A.signIn=function(){
    if(inApp){try{navigator.clipboard.writeText(location.href);}catch(e){}alert(MSG);return Promise.resolve();}
    var p=new firebase.auth.GoogleAuthProvider();
    return auth.signInWithPopup(p).catch(function(e){
      if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'))return auth.signInWithRedirect(p);
      alert('Connexion impossible : '+(e&&e.message?e.message:e));
    });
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
