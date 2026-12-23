/* Service worker des notifications push (Firebase Cloud Messaging). */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: "AIzaSyCdRJAhWivdz7NEuPXJprBThqcdYVD4-hs",
  authDomain: "pool-gardien-de-piscine.firebaseapp.com",
  projectId: "pool-gardien-de-piscine",
  messagingSenderId: "349226075430",
  appId: "1:349226075430:web:34d7f39e35f80ac20cade7"
});
/* Les messages envoyés avec un bloc « notification » sont affichés par le navigateur ; le lien s'ouvre au clic. */
firebase.messaging();
