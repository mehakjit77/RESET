
'use strict';
/* RESET v3.1 — all information stays in this browser. The only network request is for Google Fonts. */
const KEY='reset.personal.v1:'+location.pathname.replace(/index\.html$/,'');
const MODES=['RISE','LIVE','UNWIND','REST'];
const DAY=1440;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mod=(n,m=DAY)=>((n%m)+m)%m;
const isTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const clock=n=>{n=mod(Math.round(n));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`};
const pretty=t=>{if(t==null)return '—';const n=typeof t==='number'?mod(Math.round(t)):mins(t);return `${Math.floor(n/60)%12||12}:${String(n%60).padStart(2,'0')} ${n>=720?'PM':'AM'}`};
const dateKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function dayShift(k,n){const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d)}
const validDate=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&!Number.isNaN(new Date(k+'T12:00:00').getTime())&&dateKey(new Date(k+'T12:00:00'))===k;
const niceDate=k=>new Date(k+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
const today=()=>dateKey(new Date());
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const defaultItems={morning:[{id:'m1',text:'Open the curtains'},{id:'m2',text:'Drink some water'},{id:'m3',text:'Get daylight and begin the day'}],evening:[{id:'e1',text:'Close operations'},{id:'e2',text:'Prepare your room'},{id:'e3',text:'Skincare and hygiene'},{id:'e4',text:'Put devices away'}]};
function defaults(){return {version:1,schedule:{bedtime:'03:30',riseBy:'12:00',windDown:60,caffeineHours:8},sleep:[],weekly:[],templates:JSON.parse(JSON.stringify(defaultItems)),routines:[],handovers:[],inBed:[],sessions:[]}}
let status='',isError=false,storageBlocked=false,unsaved=false;
function fail(message){throw new Error(message)}
function obj(v){return v&&typeof v==='object'&&!Array.isArray(v)}
function string(v,max=10000){if(typeof v!=='string'||v.length>max)fail('Invalid text in backup.');return v}
function number(v,min,max){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Invalid number in backup.');return v}
function integer(v,min,max){number(v,min,max);if(!Number.isInteger(v))fail('Expected a whole number.');return v}
function nullable(v,min,max){return v===null?null:number(v,min,max)}
function arr(v,max=20000){if(!Array.isArray(v)||v.length>max)fail('Invalid record list.');return v}
function date(v){if(!validDate(v))fail('Invalid date.');return v}
function time(v){if(!isTime(v))fail('Invalid clock time.');return v}
function unique(a,key){if(new Set(a.map(x=>x[key])).size!==a.length)fail('Duplicate records in backup.');return a}
function schedule(v){if(!obj(v))fail('Invalid schedule.');const s={bedtime:time(v.bedtime),riseBy:time(v.riseBy),windDown:integer(v.windDown,15,180),caffeineHours:number(v.caffeineHours,0,16)};const opportunity=mod(mins(s.riseBy)-mins(s.bedtime));const awake=DAY-opportunity;if(opportunity<60||opportunity>20*60||s.windDown>=awake)fail('Choose different rise-by and bedtime times with a usable wind-down window.');return s}
function item(v,done=false){if(!obj(v))fail('Invalid checklist item.');const i={id:string(v.id,100),text:string(v.text,160)};if(!i.id||!i.text.trim())fail('Empty checklist item.');if(done){if(typeof v.done!=='boolean')fail('Invalid completion state.');i.done=v.done}return i}
function itemList(v,done=false){return unique(arr(v,100).map(x=>item(x,done)),'id')}
const REASONS=['unspecified','couldnt','chose','obligation'];
function sleepRecord(v){if(!obj(v)||!REASONS.includes(v.reason))fail('Invalid sleep record.');return {date:date(v.date),bedtime:time(v.bedtime),wakeTime:time(v.wakeTime),totalMinutes:v.totalMinutes===null?null:integer(v.totalMinutes,0,1440),ouraScore:v.ouraScore===null?null:integer(v.ouraScore,0,100),reason:v.reason}}
function normalize(v){if(!obj(v)||v.version!==1)fail('Not a RESET v1 backup.');if(!obj(v.templates))fail('Missing checklist templates.');return {version:1,schedule:schedule(v.schedule),sleep:unique(arr(v.sleep).map(sleepRecord),'date'),weekly:unique(arr(v.weekly).map(x=>({date:date(x.date),text:string(x.text)})),'date'),templates:{morning:itemList(v.templates.morning),evening:itemList(v.templates.evening)},routines:unique(arr(v.routines).map(x=>({date:date(x.date),morning:itemList(x.morning,true),evening:itemList(x.evening,true)})),'date'),handovers:unique(arr(v.handovers).map(x=>({date:date(x.date),unfinished:string(x.unfinished),priority:string(x.priority,1000)})),'date'),inBed:unique(arr(v.inBed).map(x=>({date:date(x.date),at:string(x.at,100)})),'date'),sessions:unique(arr(v.sessions??[]).map(x=>({date:date(x.date),stage:integer(x.stage,0,5),started:string(x.started,100),closed:x.closed==null?null:string(x.closed,100),finished:x.finished==null?null:string(x.finished,100)})),'date')}}
function load(){try{const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):defaults()}catch(e){storageBlocked=true;status='Saved data could not be read. RESET will not overwrite it automatically. Export or import a backup, or use a different browser.';isError=true;return defaults()}}
let state=load();
function persist(message='Saved on this device.'){try{if(storageBlocked)throw new Error('Storage recovery required');localStorage.setItem(KEY,JSON.stringify(state));status=message;isError=false;unsaved=false;return true}catch(e){unsaved=true;status='Changes are only in memory. Export JSON now to avoid losing them. Browser storage is unavailable or protected.';isError=true;return false}}
function say(message,error=false){status=message;isError=error;render()}
function upsert(a,v){const i=a.findIndex(x=>x.date===v.date);if(i<0)a.push(v);else a[i]=v}
