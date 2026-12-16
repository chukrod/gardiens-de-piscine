'use strict';
var DEF={name:'Gardiens de piscine',cap:104,maxPlayers:30,maxTeams:13,maxDrops:2,scGoal:1,scAssist:1,scGGoal:1,scGAssist:1,scWin:1.5,otWin:1,scSO:3,scHat:0,deadline:'2027-03-01T15:00:00-05:00',keepers:8,keeperDeadline:'2027-08-15T23:59:00-04:00',seasonStart:'2026-09-29',seasonEnd:'2027-04-16',tradesOpen:true,rosterOpen:true,requireApproval:false};
var LIM={F:10,D:4,G:1};
var WEEKS=[];
/* Semaines du pool : la date de début, puis chaque lundi jusqu'à la fin de la saison (dates saisies dans Bettman). Mis à jour sur place. */
function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
/* données du robot (points, derniers matchs) : lues sur la branche « data » (toujours fraîche), sinon sur la copie du site */
function fetchData(name){
  return fetch('https://raw.githubusercontent.com/chukrod/gardiens-de-piscine/data/'+name+'?t='+Math.floor(Date.now()/60000),{cache:'no-cache'})
    .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r;})
    .catch(function(){return fetch(name,{cache:'no-cache'});});
}
function buildWeeks(start,end){
  var out=[],ok=/^\d{4}-\d{2}-\d{2}$/;if(!ok.test(start||'')||!ok.test(end||'')||start>end)return false;
  var d=new Date(start+'T12:00:00');out.push(start);d.setDate(d.getDate()+1);
  while(d.getDay()!==1)d.setDate(d.getDate()+1);
  while(ymd(d)<=end){out.push(ymd(d));d.setDate(d.getDate()+7);}
  WEEKS.length=0;out.forEach(function(w){WEEKS.push(w);});return true;
}
buildWeeks(DEF.seasonStart,DEF.seasonEnd);
var STL={DTD:'J-à-J',OUT:'Absent',IR:'RB',LT:'RBLD',MIN:'Mineures'},STT={DTD:'Day-to-day',OUT:'Absent au prochain match',IR:'Réserve des blessés',LT:'Blessé longue durée',MIN:'Dans les mineures'};
var S={sd:{},archive:{seasons:[]},games:[],locks:{},hist:{},upd:'',cfg:Object.assign({},DEF),catalog:new Map(),meta:{updated:'',season:''},ov:{cap:{},sal:{},col:{}},teams:new Map(),rosters:new Map(),rx:new Map(),draft:{},picks:{o:{},n:{}},trades:[],log:[]};
var me={id:null,tid:null,admin:false,canWrite:true};
var db=null,busy=false,armed=null,deferred=false,pointerDown=false,toastT=null,OWN=new Map(),DUPS=[],loadErr='';
var HIST=null;
var ui={season:'cur',sTeam:'',week:null,givePk:new Set(),getPk:new Set(),inj:'',tab:'classement',team:null,q:'',pos:'',nhl:'',status:'libres',sort:'pts',page:1,give:new Set(),get:new Set(),ret:{},ca:'',cb:'',cg:new Set(),cr:new Set(),cgp:new Set(),crp:new Set(),to:'',note:'',importMsg:'',assignQ:'',assignTeam:'',ovQ:'',per:'all',sd:'desc',dy:2027,dr:'',dq:'',dslot:null};
var TABS=[['classement','Classement'],['equipes','Alignement'],['direct','En direct'],['joueurs','Joueurs'],['echanges','Transactions'],['repechage','Repêchage'],['commissaire','Ligue'],['bettman','Bettman']];


