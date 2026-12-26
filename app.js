'use strict'
const $ = id => document.getElementById(id)
const site = 'https://qfjhkgjscxjademgaaqr.supabase.co/rest/v1/afcm_studio'
const key = 'sb_publishable_Sdy6YR4PZU5epWLeNbGcmA_U6-z39zx'
const storageKey = 'afcm-prayer-v1:'+new URL('./',location.href).pathname
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const validDay = n => Number.isInteger(n) && n>=1 && n<=30
let view='today', date=today(), day=1, prayed='', done=new Set(), request, persistent=true
const fallback = [
  ['Make room to listen','Luke 10:38–42','luke/10','Picture Mary sitting near Jesus. What keeps pulling your attention away? Bring that distraction into your prayer.','Jesus, I want to hear your voice in the middle of my day. Stay with me as I learn to listen. Amen.','Spend one minute in silence before you pick up your next task.'],
  ['On the road home','Luke 24:13–35','luke/24','As two disciples walked away from Jerusalem, Jesus joined their conversation. Imagine him walking beside you. What part of your week would you like to tell him about?','Jesus, walk beside me and help me recognize you in the people I meet. Amen.','Take a few quiet steps and name one thing you’re grateful for.']
]
const tabs = [...document.querySelectorAll('[data-view]')]
for(let i=1;i<=30;i++)$('days').add(new Option('Day '+i,i))
try{
  const data=JSON.parse(localStorage.getItem(storageKey)||'{}')
  if(validDay(data.day)) day=data.day
  if(data.prayed===date) prayed=date
  if(Array.isArray(data.done)) done=new Set(data.done.filter(validDay))
}catch{persistent=false}
function status(){
  const journey=view==='journey', checked=journey?done.has(day):prayed===date
  $('days').value=day
  $('back').disabled=day===1
  $('next').disabled=day===30
  $('progress').value=done.size
  $('total').textContent=done.size+' of 30 prayed'
  $('mark').setAttribute('aria-pressed',String(checked))
  $('mark').textContent=checked?'✓ Prayed · undo':journey?'Mark day '+day+' prayed':'I prayed today'
  $('local').textContent=persistent?'Your prayer progress stays on this device. No account needed.':'This browser can’t save progress. It will last for this session.'
}
function save(){
  try{localStorage.setItem(storageKey,JSON.stringify({day,prayed,done:[...done]}));persistent=true}catch{persistent=false}
  status()
}
function display(values,label,message){
  const [title,reference,path,reflection,prayer,practice]=values
  $('kind').textContent=label
  $('title').textContent=title
  $('scripture').textContent=reference
  $('scripture').href='https://bible.usccb.org/bible/'+path
  $('reflection').textContent=reflection
  $('prayer').textContent=prayer
  $('practice').textContent=practice
  $('notice').textContent=message
}
function validate(row){
  const p=row?.payload
  return row?.published===true && ['title','scripture','reflection','prayer','practice'].every(k=>typeof p?.[k]==='string' && p[k].trim() && p[k].length<6000)
}
async function render(){
  request?.abort()
  date=today()
  $('date').textContent=new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'America/Chicago',weekday:'long',month:'long',day:'numeric',year:'numeric'})+' · Central'
  const journey=view==='journey'
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.view===view))
  $('journey').hidden=!journey
  $('retreats').hidden=view!=='retreats'
  $('reader').hidden=view==='retreats'
  status()
  if(view==='retreats')return
  const simple=msg=>display(fallback[+journey], journey?'Day '+day+' · Sample prayer':'Gospel meditation · Sample prayer',msg)
  if(!navigator.onLine)return simple('Offline · Built-in prayer')
  simple('Checking for a published reflection…')
  const weekday=new Date(date+'T12:00:00Z').getUTCDay()+1
  const query=journey?'channel=eq.journey&slug=eq.'+day:'or=(and(channel.eq.daily,slug.eq.'+date+'),and(channel.eq.meditation,slug.eq.'+weekday+'))'
  const ctrl=request=new AbortController(), timeout=setTimeout(()=>ctrl.abort(),9000)
  try{
    const res=await fetch(site+'?published=eq.true&select=published,channel,slug,payload&'+query,{headers:{apikey:key},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:ctrl.signal})
    if(!res.ok)throw Error()
    const rows=(await res.json()).filter(validate)
    if(request!==ctrl||ctrl.signal.aborted)return
    const match=(channel,slug)=>rows.find(r=>r.channel===channel&&r.slug===String(slug))
    const row=journey?match('journey',day):match('daily',date)||match('meditation',weekday)
    if(!row)return simple('Built-in prayer · No published entry yet')
    const p=row.payload
    const gospel=p.scripture.match(/^(Matthew|Mark|Luke|John)\s+(\d+):/i)
    const bible=typeof p.url==='string'&&p.url.match(/^https:\/\/bible\.usccb\.org\/bible\/([a-z0-9-]+\/\d+)$/i)
    const path=gospel?gospel[1].toLowerCase()+'/'+gospel[2]:bible?.[1]
    if(!path)return simple('Built-in prayer')
    display([p.title,p.scripture,path,p.reflection,p.prayer,p.practice],journey?'Day '+day+' · After the Retreat':row.channel==='daily'?'Daily Bread · Mass Gospel':'Gospel meditation · Separate from the Mass readings','')
  }catch{if(ctrl===request)simple('Built-in prayer · Live reading unavailable')}
  finally{clearTimeout(timeout)}
}
tabs.forEach(tab=>tab.onclick=()=>{view=tab.dataset.view;render()})
function change(n){if(validDay(n)){day=n;save();render()}}
$('days').onchange=()=>change(Number($('days').value))
$('back').onclick=()=>change(day-1)
$('next').onclick=()=>change(day+1)
$('mark').onclick=()=>{
  if(date!==today()){render();return}
  if(view==='today')prayed=prayed===date?'':date
  if(view==='journey'){if(done.has(day))done.delete(day);else done.add(day)}
  save()
}
$('clear').onclick=()=>{
  if(!confirm('Clear your prayer progress on this device?'))return
  done.clear();prayed='';day=1;save();render()
}
window.addEventListener('online',render)
window.addEventListener('offline',render)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()})
setInterval(()=>{if(!document.hidden&&today()!==date)render()},60000)
render()
if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready)
    .then(()=>$('ready').textContent='Offline prayers are ready. Scripture and event links open online.')
    .catch(()=>$('ready').textContent='Offline setup failed. Refresh when you’re online.')
}else $('ready').textContent='Use HTTPS in a supported browser to set up offline access.'
