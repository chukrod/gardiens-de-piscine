/* Pont entre le site et Firebase : fournit la même interface (db + utilisateur) que la version Claude. */
(function(){
  var cfg=window.FIREBASE_CONFIG||{};
  var A=window.POOL_AUTH={signedIn:false,verified:false,email:'',name:'',uid:'',ready:Promise.resolve()};
  if(!window.firebase||!cfg.apiKey||/COLLE_ICI/.test(cfg.apiKey))return; /* index.html affichera le message de configuration */
  firebase.initializeApp(cfg);
  var auth=firebase.auth(),fs=firebase.firestore();
  fs.settings({ignoreUndefinedProperties:true});
  var admins=(window.POOL_ADMINS||[]).map(function(x){return String(x).toLowerCase();});
  var hold=false;
  A.ready=new Promise(function(res){
    var first=true;
    auth.onAuthStateChanged(function(u){
      var was=A.signedIn;
      A.signedIn=!!u;A.verified=!!(u&&u.emailVerified);A.uid=u?u.uid:'';A.email=u&&u.email?u.email.toLowerCase():'';A.name=u?(u.displayName||u.email||''):'';
      if(first){first=false;res();}else if(was!==A.signedIn&&!hold){location.reload();}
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
      a.onclick=function(ev){ev.preventDefault();loginDialog();};
      b.append(a);
      document.body.insertBefore(b,document.body.firstChild);
    });
  }
  var M=EN?{
    title:'Sign in',google:'Continue with Google',or:'or with your email',email:'Email',pw:'Password',name:'Your name (shown to the others)',
    login:'Sign in',signup:'Create my account',toSignup:'No account yet? Create one',toLogin:'Already have an account? Sign in',forgot:'Forgot password?',
    resetSent:'Reset email sent. Check your inbox (and spam).',needEmail:'Enter your email first.',close:'Close',wait:'…',
    vBanner:'Verify your email (link sent to %s) to be able to take part.',resend:'Resend email',checked:'I verified it',sent:'Email sent ✓',
    e:{'auth/email-already-in-use':'This email already has an account. Sign in instead.','auth/invalid-email':'Invalid email address.','auth/weak-password':'Password too short (6 characters minimum).',
       'auth/user-not-found':'Wrong email or password.','auth/wrong-password':'Wrong email or password.','auth/invalid-credential':'Wrong email or password.','auth/invalid-login-credentials':'Wrong email or password.',
       'auth/too-many-requests':'Too many attempts. Try again in a few minutes.','auth/network-request-failed':'Network error. Check your connection.','auth/operation-not-allowed':'Email sign-in is not enabled yet. Ask the commissioner.','auth/missing-password':'Enter your password.'}
  }:{
    title:'Connexion',google:'Continuer avec Google',or:'ou avec ton courriel',email:'Courriel',pw:'Mot de passe',name:'Ton nom (affiché aux autres)',
    login:'Se connecter',signup:'Créer mon compte',toSignup:'Pas de compte ? En créer un',toLogin:'Déjà un compte ? Se connecter',forgot:'Mot de passe oublié ?',
    resetSent:'Courriel de réinitialisation envoyé. Vérifie ta boîte de réception (et les pourriels).',needEmail:'Entre d\'abord ton courriel.',close:'Fermer',wait:'…',
    vBanner:'Vérifie ton courriel (lien envoyé à %s) pour pouvoir participer.',resend:'Renvoyer le courriel',checked:'C\'est vérifié',sent:'Courriel envoyé ✓',
    e:{'auth/email-already-in-use':'Ce courriel a déjà un compte. Connecte-toi plutôt.','auth/invalid-email':'Adresse courriel invalide.','auth/weak-password':'Mot de passe trop court (6 caractères minimum).',
       'auth/user-not-found':'Courriel ou mot de passe incorrect.','auth/wrong-password':'Courriel ou mot de passe incorrect.','auth/invalid-credential':'Courriel ou mot de passe incorrect.','auth/invalid-login-credentials':'Courriel ou mot de passe incorrect.',
       'auth/too-many-requests':'Trop d\'essais. Réessaie dans quelques minutes.','auth/network-request-failed':'Erreur réseau. Vérifie ta connexion.','auth/operation-not-allowed':'La connexion par courriel n\'est pas encore activée. Demande au commissaire.','auth/missing-password':'Entre ton mot de passe.'}
  };
  function errTxt(e){return (e&&M.e[e.code])||((EN?'Error: ':'Erreur : ')+(e&&e.message?e.message:e));}
  function el(tag,css,txt){var x=document.createElement(tag);if(css)x.style.cssText=css;if(txt!=null)x.textContent=txt;return x;}
  var INP='display:block;width:100%;box-sizing:border-box;margin:6px 0;padding:10px;border:1px solid #bbb;border-radius:7px;font:15px system-ui;background:#fff;color:#111';
  function loginDialog(){
    if(document.getElementById('login-dlg'))return;
    var mode='login',busy=false;
    var o=el('div','position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px');o.id='login-dlg';
    var bx=el('div','background:#fff;color:#111;border-radius:10px;max-width:400px;width:100%;max-height:92vh;overflow:auto;padding:18px;font:15px/1.45 system-ui;box-shadow:0 10px 40px rgba(0,0,0,.5)');
    o.append(bx);document.body.append(o);
    function draw(msg,bad){
      bx.textContent='';
      bx.append(el('h3','margin:0 0 10px;font-size:18px',mode==='login'?M.title:M.signup));
      var g=el('button','display:block;width:100%;padding:11px;border:1px solid #ccc;border-radius:7px;font:600 15px system-ui;background:#fff;color:#111;cursor:pointer',M.google);
      g.onclick=function(){if(inApp){o.remove();inAppDialog();}else{o.remove();go();}};
      bx.append(g,el('div','text-align:center;color:#777;font-size:13px;margin:10px 0 2px',M.or));
      var nm=null;
      if(mode==='signup'){nm=el('input',INP);nm.type='text';nm.placeholder=M.name;nm.autocomplete='name';bx.append(nm);}
      var em=el('input',INP);em.type='email';em.placeholder=M.email;em.autocomplete='email';
      var pw=el('input',INP);pw.type='password';pw.placeholder=M.pw;pw.autocomplete=mode==='login'?'current-password':'new-password';
      bx.append(em,pw);
      var m=el('div','min-height:18px;font-size:13px;margin:2px 0 6px;color:'+(bad?'#b91c1c':'#166534'),msg||'');bx.append(m);
      var ok=el('button','display:block;width:100%;padding:11px;border:0;border-radius:7px;font:600 15px system-ui;background:#0e7490;color:#fff;cursor:pointer',mode==='login'?M.login:M.signup);
      function say(t,b){m.textContent=t;m.style.color=b?'#b91c1c':'#166534';}
      function submit(){
        if(busy)return;var e=em.value.trim(),pwd=pw.value;
        if(!e){say(M.needEmail,1);return;}
        busy=true;ok.textContent=M.wait;
        var pr;
        if(mode==='login')pr=auth.signInWithEmailAndPassword(e,pwd);
        else{
          hold=true;
          pr=auth.createUserWithEmailAndPassword(e,pwd).then(function(c){
            var p=nm&&nm.value.trim()?c.user.updateProfile({displayName:nm.value.trim()}):Promise.resolve();
            return p.then(function(){return c.user.sendEmailVerification();}).catch(function(){});
          }).then(function(){hold=false;location.reload();},function(er){hold=false;throw er;});
        }
        pr.catch(function(er){busy=false;ok.textContent=mode==='login'?M.login:M.signup;say(errTxt(er),1);});
      }
      ok.onclick=submit;pw.onkeydown=function(ev){if(ev.key==='Enter')submit();};
      bx.append(ok);
      if(mode==='login'){
        var f=el('button','display:block;margin:10px auto 0;background:none;border:0;color:#0e7490;font:14px system-ui;cursor:pointer;text-decoration:underline',M.forgot);
        f.onclick=function(){var e=em.value.trim();if(!e){say(M.needEmail,1);return;}auth.sendPasswordResetEmail(e).then(function(){say(M.resetSent,0);},function(er){say(errTxt(er),1);});};
        bx.append(f);
      }
      var sw=el('button','display:block;margin:8px auto 0;background:none;border:0;color:#0e7490;font:14px system-ui;cursor:pointer;text-decoration:underline',mode==='login'?M.toSignup:M.toLogin);
      sw.onclick=function(){mode=mode==='login'?'signup':'login';draw();};
      var cl=el('button','display:block;width:100%;margin-top:10px;padding:10px;border:0;background:transparent;color:#555;font:600 15px system-ui;cursor:pointer',M.close);
      cl.onclick=function(){o.remove();};
      bx.append(sw,cl);
    }
    draw();
  }
  {
    A.ready.then(function(){
      if(!A.signedIn||A.verified)return;
      function add(){
        var b=el('div','position:sticky;top:0;z-index:99;background:#b45309;color:#fff;padding:10px 14px;font:600 14px system-ui;text-align:center');
        b.append(document.createTextNode(M.vBanner.replace('%s',A.email)+' '));
        function lk(t,fn){var a=el('a','color:#fff;text-decoration:underline;white-space:nowrap;margin:0 6px;cursor:pointer',t);a.onclick=function(ev){ev.preventDefault();fn(a);};return a;}
        b.append(lk(M.resend,function(a){var u=auth.currentUser;if(u)u.sendEmailVerification().then(function(){a.textContent=M.sent;},function(er){a.textContent=errTxt(er);});}),
                 lk(M.checked,function(){var u=auth.currentUser;if(u)u.reload().then(function(){location.reload();});}));
        document.body.insertBefore(b,document.body.firstChild);
      }
      if(document.body)add();else document.addEventListener('DOMContentLoaded',add);
    });
  }
  A.signIn=function(){loginDialog();return Promise.resolve();};
  A.signOut=function(){return auth.signOut();};
  var user={
    id:async function(){return A.signedIn?A.uid:'visiteur';},
    canEdit:async function(){
      if(!(A.signedIn&&A.verified))return false;
      /* liste des commissaires dans Firestore (config/commissaires) ; POOL_ADMINS seulement si elle est inaccessible */
      try{var s=await fs.doc('config/commissaires').get();if(s.exists&&Array.isArray(s.data().emails))return s.data().emails.map(function(x){return String(x).toLowerCase();}).indexOf(A.email)>=0;}catch(e){}
      return admins.indexOf(A.email)>=0;
    },
    isOwner:async function(){return false;},
    can:async function(){return A.signedIn&&A.verified;}
  };
  window.claude={use:async function(n){return n==='db'?fs:n==='user'?user:null;}};
})();
