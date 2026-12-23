'use strict';
/* ---------- notifications push (onglet Ligue) ---------- */
var NF={prefs:null,loaded:false,busy:false,token:null,loading:false};
function notifTypes(){return [
  ['inj',L('Statut d\'un de tes joueurs (blessure, puis retour au jeu : 1 seule notification entre les deux)','Status of one of your players (injury, then return: only 1 notification in between)')],
  ['trade',L('Proposition d\'échange que tu reçois','Trade proposal you receive')],
  ['activity',L('Un échange ou un ajout de joueur par une autre équipe','A trade or player addition by another team')],
  ['lineup',L('Ton alignement devient illégal ou incomplet','Your lineup becomes illegal or incomplete')],
  ['draft',L('Début du repêchage (30 min avant)','Draft start (30 min before)')],
  ['turn',L('C\'est ton tour de repêcher (si ton repêchage se fait à distance)','It\'s your turn to draft (if you draft remotely)')],
  ['deadlines',L('Rappel 24 h avant la date limite des keepers et celle des échanges','Reminder 24 h before the keeper and trade deadlines')],
  ['monday',L('Rappel de faire ton alignement, 1 h avant le premier match du lundi','Reminder to set your lineup, 1 h before Monday\'s first game')]];}
function notifSupported(){return !!(window.firebase&&firebase.messaging&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window);}
function notifIOSNeedsInstall(){var ua=navigator.userAgent||'',ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);var standalone=window.navigator.standalone||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);return ios&&!standalone;}
function notifDefaults(){var p={};notifTypes().forEach(function(t){p[t[0]]=true;});return p;}
function notifLoad(){
  var A=window.POOL_AUTH||{};if(NF.loaded||NF.loading||!db||!A.uid)return;NF.loading=true;
  db.doc('push/'+A.uid).get().then(function(d){var x=d.exists?d.data():null;NF.prefs=Object.assign(notifDefaults(),(x&&x.prefs)||{});NF.has=!!(x&&(x.tokens||[]).length);NF.loaded=true;NF.loading=false;sched();}).catch(function(){NF.prefs=notifDefaults();NF.loaded=true;NF.loading=false;sched();});
}
function notifSave(extra){var A=window.POOL_AUTH||{};return db.doc('push/'+A.uid).set(Object.assign({uid:A.uid,lang:LANG==='en'?'en':'fr',prefs:NF.prefs,updated:new Date().toISOString()},extra||{}),{merge:true});}
function notifEnable(){
  var vapid=window.POOL_VAPID,A=window.POOL_AUTH||{};
  if(!vapid){toast(L('Les notifications ne sont pas encore configurées par le commissaire.','Notifications are not configured yet by the commissioner.'),true);return;}
  if(NF.busy)return;NF.busy=true;sched();
  Notification.requestPermission().then(function(p){
    if(p!=='granted')throw new Error(L('Notifications refusées dans le navigateur.','Notifications blocked in the browser.'));
    return navigator.serviceWorker.register('firebase-messaging-sw.js');
  }).then(function(reg){
    return navigator.serviceWorker.ready.then(function(){return firebase.messaging().getToken({vapidKey:vapid,serviceWorkerRegistration:reg});}).then(function(tok){
      if(!tok)throw new Error(L('Aucun jeton reçu.','No token received.'));
      NF.token=tok;
      return notifSave({tokens:firebase.firestore.FieldValue.arrayUnion(tok)}).then(function(){
        NF.has=true;try{reg.showNotification(L('Notifications activées','Notifications enabled'),{body:L('Tu recevras les alertes que tu as cochées.','You will get the alerts you ticked.'),icon:'icon-192.png'});}catch(e){}
        try{firebase.messaging().onMessage(function(m){var n=m.notification||{};toast((n.title||'')+(n.body?' — '+n.body:''));});}catch(e){}
      });
    });
  }).then(function(){toast(L('Notifications activées sur cet appareil.','Notifications enabled on this device.'));}).catch(function(e){toast(String(e&&e.message||e),true);}).then(function(){NF.busy=false;sched();});
}
function notifDisable(){
  if(NF.busy)return;NF.busy=true;sched();
  var m=firebase.messaging();
  m.getToken({vapidKey:window.POOL_VAPID,serviceWorkerRegistration:undefined}).catch(function(){return null;}).then(function(tok){
    return Promise.resolve(tok?notifSave({tokens:firebase.firestore.FieldValue.arrayRemove(tok)}):null).then(function(){return m.deleteToken().catch(function(){});});
  }).then(function(){NF.has=false;toast(L('Notifications désactivées sur cet appareil.','Notifications disabled on this device.'));}).catch(function(e){toast(String(e&&e.message||e),true);}).then(function(){NF.busy=false;sched();});
}
function notifCard(){
  var A=window.POOL_AUTH||{};
  if(!A.signedIn)return null;
  notifLoad();
  if(!NF.fg&&notifSupported()&&Notification.permission==='granted'){NF.fg=true;try{firebase.messaging().onMessage(function(m){var n=m.notification||{};toast((n.title||'')+(n.body?' — '+n.body:''));});}catch(e){}}
  var perm=('Notification' in window)?Notification.permission:'denied';
  var ok=notifSupported();
  var head=h('h2',null,'🔔 '+L('Notifications','Notifications'));
  if(!ok){
    return h('div',{class:'card'},head,h('p',{class:'mute',style:'font-size:13px'},notifIOSNeedsInstall()?L('Sur iPhone, ajoute d\'abord le site à ton écran d\'accueil (Partager > Sur l\'écran d\'accueil), puis ouvre-le depuis l\'icône.','On iPhone, first add the site to your home screen (Share > Add to Home Screen), then open it from the icon.'):L('Ce navigateur ne permet pas les notifications.','This browser does not support notifications.')));
  }
  var on=perm==='granted'&&NF.has;
  var rows=notifTypes().map(function(t){
    return h('label',{style:'display:flex;flex-direction:row;align-items:flex-start;gap:8px;margin:7px 0;font-size:14px;font-weight:400;color:var(--ink)'},
      h('input',{type:'checkbox',checked:!!(NF.prefs&&NF.prefs[t[0]]),disabled:!NF.loaded||!on,style:'margin-top:3px',onchange:function(e){NF.prefs[t[0]]=e.target.checked;notifSave().catch(function(){toast(L('Enregistrement impossible.','Could not save.'),true);});}}),
      h('span',null,t[1]));
  });
  return h('div',{class:'card'},head,
    !window.POOL_VAPID?h('p',{class:'mute',style:'font-size:13px'},L('Pas encore disponible : le commissaire doit terminer la configuration.','Not available yet: the commissioner still has to finish the setup.')):null,
    perm==='denied'?h('p',{class:'bad',style:'font-size:13px'},L('Les notifications sont bloquées pour ce site dans le navigateur : autorise-les dans les réglages du navigateur, puis recharge la page.','Notifications are blocked for this site: allow them in the browser settings, then reload the page.')):null,
    h('div',{class:'row',style:'margin-bottom:6px'},on?h('button',{class:'btn sec sm',disabled:NF.busy,onclick:notifDisable},L('Désactiver sur cet appareil','Disable on this device')):h('button',{class:'btn sm',disabled:NF.busy||perm==='denied',onclick:notifEnable},L('Activer sur cet appareil','Enable on this device')),
      on?h('span',{class:'ok',style:'font-size:13px'},'✓ '+L('Activé sur cet appareil','Enabled on this device')):null),
    h('p',{class:'mute',style:'font-size:12px;margin:4px 0 8px'},L('Choisis les alertes que tu veux recevoir. Les réglages valent pour tous tes appareils ; l\'activation se fait appareil par appareil. Les alertes peuvent arriver avec quelques minutes de retard.','Choose the alerts you want. Settings apply to all your devices; enabling is done per device. Alerts can be a few minutes late.')),
    rows);
}
