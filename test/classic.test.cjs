const {test}=require('node:test');
const assert=require('node:assert/strict');
const {install,hostBlocked}=require('../saturn.js');
// Distinct taps include release and a realistic interval. Tests for duplicate
// signals dispatch the individual events directly.
function backPress(t){
 let now=1000;t.mock.method(Date,'now',()=>now);
 return f=>{
  now+=230;
  const handled=f.key(10009);
  f.events.keyup({keyCode:10009,preventDefault(){},stopImmediatePropagation(){}});
  return handled;
 };
}
function fixture(host='www.animesaturn.net',child=false,options={}){
 const events={},docEvents={},sent=[],changes=[],storage=new Map(options.storage);let doc;
 class El{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attrs={};this.style={};this.handlers={};this.nodeType=1;}
  appendChild(n){this.children.push(n);n.parentNode=this;return n;}insertBefore(n){return this.appendChild(n);}removeChild(n){this.children=this.children.filter(x=>x!==n);n.parentNode=null;}
  removeAttribute(k){delete this.attrs[k];}setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]||null;}hasAttribute(k){return k in this.attrs;}
  addEventListener(k,f){this.handlers[k]=f;}querySelectorAll(){return [];}querySelector(){return null;}
  focus(options){doc.activeElement=this;this.focusOptions=options;}click(){if(this.handlers.click)this.handlers.click.call(this,{preventDefault(){},stopPropagation(){}});}dispatchEvent(e){if(this.handlers[e.type])this.handlers[e.type].call(this,e);return true;}
 }
 doc={body:new El('body'),documentElement:{},activeElement:null,createElement(tag){changes.push(['create',tag]);return new El(tag);},querySelectorAll(){return [];},querySelector(){return null;},addEventListener(k,f){docEvents[k]=f;}};
 const parent={postMessage(data,origin){sent.push({data,origin});}};
 const win={document:doc,Node:El,URL,Promise,innerWidth:1280,innerHeight:720,location:{hostname:host,href:'https://'+host+(options.path||'/'),replace(url){changes.push(['replace',url]);},assign(url){changes.push(['navigate',url]);},reload(){changes.push(['reload']);}},localStorage:{getItem(k){return storage.get(k);},setItem(k,v){storage.set(k,v);}},sessionStorage:{getItem(k){return storage.get(k);},setItem(k,v){storage.set(k,v);},removeItem(k){storage.delete(k);}},open(){changes.push(['open']);return 1;},fetch(input){changes.push(['fetch',input]);return Promise.resolve('ok');},setTimeout(){},addEventListener(k,f){events[k]=f;},MouseEvent:function(type,data){this.type=type;Object.assign(this,data);}};
 win.top=child?{}:win;win.parent=parent;
 if(options.hosted){win.top=parent;parent.__saturnTV={};win.frameElement={id:'saturn-episode-host'};}
 if(options.fetch)win.fetch=options.fetch;if(options.observer)win.MutationObserver=options.observer;
 if(options.navigation)win.navigation={addEventListener(type,fn){events[type]=fn;}};
 if(options.referrer)doc.referrer=options.referrer;
 if(options.onTimeout)win.setTimeout=options.onTimeout;
 if(options.noBody)doc.body=null;
 if(options.readyState)doc.readyState=options.readyState;
 const api=install(win);sent.length=0;
 function key(code,target){let stopped=false;events.keydown({keyCode:code,target:target||doc.activeElement,preventDefault(){stopped=true;},stopImmediatePropagation(){}});return stopped;}
 function message(data,origin='https://www.animesaturn.net',source=parent){events.message({data:{saturnTV:1,...data},origin,source});}
 return{api,win,doc,events,docEvents,sent,changes,storage,key,message,El};
}
test('only exact official domains activate and ad host matching rejects lookalikes',()=>{
 assert.equal(install({location:{hostname:'animesaturn.at'}}),null);assert.equal(hostBlocked('a.acscdn.com'),true);assert.equal(hostBlocked('acscdn.com.evil.test'),false);assert.equal(hostBlocked('play.saturncdn.net'),false);
});
test('installation never creates/replaces video or touches provider APIs',()=>{
 const f=fixture('play.saturncdn.net',true);let calls=0;f.win.jwplayer=()=>{calls++;throw Error('Must leave provider alone');};
 for(const type of ['play','toggle','seek','fullscreen','status'])f.message({type,value:20});
 assert.equal(calls,0);assert.ok(!f.changes.some(c=>c[0]==='create'&&/video|iframe|input/i.test(c[1])));assert.equal(f.doc.body.children.length,0);assert.equal(f.api.actions.playVideo,undefined);
});
test('original Play/fullscreen clicks are untouched by the advertising guard',()=>{
 const f=fixture('play.saturncdn.net',true);let prevented=0;
 for(const name of ['Riproduci','Schermo intero','Cerca nel video'])f.events.click({target:{tagName:'DIV',getAttribute(k){return k==='aria-label'?name:null;}},preventDefault(){prevented++;},stopImmediatePropagation(){}});
 assert.equal(prevented,0);
});
test('new windows and advertising requests are blocked, source requests pass unchanged',async()=>{
 const f=fixture();assert.equal(f.win.open('https://ad.example'),null);await assert.rejects(f.win.fetch('https://acscdn.com/script/aclib.js'));
 assert.equal(await f.win.fetch('https://play.saturncdn.net/assets/js/embed/embed.js'),'ok');assert.equal(await f.win.fetch('https://media.example/video.mp4'),'ok');assert.equal(f.api.popups,1);
});
test('disabled filter preserves ordinary open/fetch',async()=>{
 const f=fixture();f.api.enabled=false;assert.equal(f.win.open('https://ad.example'),1);assert.equal(await f.win.fetch('https://acscdn.com/code'),'ok');
});
test('dynamic ad resources are rejected without blocking the player iframe',()=>{
 const f=fixture(),parent=new f.El('div'),ad=new f.El('script'),frame=new f.El('iframe');ad.setAttribute('src','https://acscdn.com/code');frame.setAttribute('src','https://play.saturncdn.net/embed/176');parent.appendChild(ad);parent.appendChild(frame);assert.deepEqual(parent.children,[frame]);
});
test('Back restores the complete quick menu without a custom playback panel',t=>{
 const back=backPress(t);
 const f=fixture();assert.ok(!f.doc.body.children.some(e=>e.id==='saturn-toolbar'||e.id==='saturn-cinema-controls'||e.id==='saturn-menu'));
 back(f);const bar=f.doc.body.children.find(e=>e.id==='saturn-toolbar');assert.ok(bar);const labels=bar.children.filter(e=>e.tagName==='BUTTON').map(e=>e.textContent);assert.deepEqual(labels,['Play / Pausa','Schermo intero','Puntata prec.','Puntata succ.','Ultima puntata','Altro','Nascondi annuncio']);back(f);assert.ok(!f.doc.body.children.some(e=>e.id==='saturn-toolbar'));
});
test('first OK inside the player forwards a pointer click before playback',()=>{
 const f=fixture('play.saturncdn.net',true);assert.equal(f.key(13),true);assert.equal(f.sent[0].data.type,'key');assert.equal(f.sent[0].data.code,13);
});
test('unidentified slider keeps its original mouse controls',()=>{
 const f=fixture('play.saturncdn.net',true),received=[];const target={tagName:'DIV',getAttribute(k){return k==='role'?'slider':null;},focus(options){assert.equal(options.preventScroll,true);},dispatchEvent(e){received.push(e);}};f.doc.elementFromPoint=()=>target;
 f.message({type:'click',x:210,y:50});assert.deepEqual(received.map(e=>e.type),['mousedown','mouseup','click']);assert.ok(received.every(e=>e.clientX===210&&e.clientY===50));
});
test('foreign origins, windows and invalid coordinates cannot click the player',()=>{
 const f=fixture('play.saturncdn.net',true);let clicks=0;f.doc.elementFromPoint=()=>({click(){clicks++;}});
 f.message({type:'click',x:10,y:10},'https://evil.test');f.message({type:'click',x:10,y:10},'https://www.animesaturn.net',{});for(const x of [-1,Infinity,NaN,'10',1281])f.message({type:'click',x,y:20});assert.equal(clicks,0);
});
test('original keyboard controls keep arrows/Enter/media keys in native fullscreen',()=>{
 const f=fixture('play.saturncdn.net',true);f.doc.fullscreenElement={};for(const code of [37,39,13,415,10252])assert.equal(f.key(code),false);assert.equal(f.sent.length,0);
});
test('Back exits native fullscreen without replacing the player or opening a playback panel',()=>{
 const f=fixture('play.saturncdn.net',true);let exited=0;f.doc.fullscreenElement={};f.doc.exitFullscreen=()=>{exited++;f.doc.fullscreenElement=null;};assert.equal(f.key(10009),true);assert.equal(exited,1);assert.equal(f.doc.body.children.length,0);
});
test('typing and search Enter remain available to the site',()=>{
 const f=fixture();let input={tagName:'INPUT'};assert.equal(f.key(39,input),false);assert.equal(f.key(13,input),false);assert.equal(f.key(10252),false);
});
test('shortcut and reload preserve the requested episode and browser navigation',()=>{
 const f=fixture();f.api.actions.blackClover50();f.api.actions.reload();assert.deepEqual(f.changes.filter(c=>/navigate|reload/.test(c[0])),[['navigate','https://www.animesaturn.net/anime/black-clover-67Dip/ep-50'],['reload']]);
});
test('cursor taps are four pixels, holds accelerate smoothly, and release stops motion',t=>{
 let now=1000;t.mock.method(Date,'now',()=>now);const f=fixture(),frames=[];
 f.doc.elementFromPoint=()=>null;f.win.requestAnimationFrame=fn=>{frames.push(fn);return frames.length;};
 function x(){const p=f.doc.body.children.find(e=>e.id==='saturn-pointer');return Number(p.style.transform.match(/translate3d\(([-.\d]+)/)[1]);}
 assert.equal(x(),640);f.key(39);assert.equal(x(),644);
 const positions=[];for(let i=0;i<55;i++){now+=16;if(i%8===0)f.key(39);frames.shift()(i*16+100);positions.push(x());}
 const early=positions[8]-positions[3],late=positions[52]-positions[47];assert.ok(late>early*2);assert.ok(positions.every((v,i)=>i===0||v-positions[i-1]<11));
 f.events.keyup({keyCode:39,preventDefault(){},stopImmediatePropagation(){}});const final=x();frames.shift()(1100);assert.equal(x(),final);
});
test('pointer events reach the original control and temporary capture handling is restored',()=>{
 const f=fixture('play.saturncdn.net',true),seen=[];f.win.PointerEvent=function(type,data){this.type=type;Object.assign(this,data);};
 function capture(){const e=Error('No hardware pointer');e.name='NotFoundError';throw e;}
 const target={tagName:'DIV',getAttribute(k){return k==='role'?'slider':null;},setPointerCapture:capture,releasePointerCapture:capture,dispatchEvent(e){if(e.type==='pointerdown')this.setPointerCapture(e.pointerId);if(e.type==='pointerup')this.releasePointerCapture(e.pointerId);seen.push(e.type);}};
 f.doc.elementFromPoint=()=>target;f.message({type:'click',x:120,y:80});
 assert.deepEqual(seen,['pointerdown','pointerup','click']);assert.equal(target.setPointerCapture,capture);assert.equal(target.releasePointerCapture,capture);assert.throws(()=>target.setPointerCapture(2147483000),/hardware/);
});
test('site fullscreen fallback keeps native keys and Back uses the original exit button',()=>{
 const f=fixture('play.saturncdn.net',true);let active=true,clicks=0;
 const control={tagName:'DIV',getAttribute(k){return k==='role'?'button':null;},getBoundingClientRect(){return{left:10,top:20,width:30,height:30};},dispatchEvent(e){if(e.type==='click'){clicks++;active=false;}}};
 f.doc.querySelector=selector=>selector==='.jw-flag-fullscreen,media-player[data-fullscreen]'?(active?{}:null):selector==='.jw-flag-fullscreen .jw-icon-fullscreen'?control:null;
 assert.equal(f.key(39),false);assert.equal(f.key(10009),true);assert.equal(clicks,1);assert.equal(active,false);
});
test('key names preserve press/release when a browser reports keyCode zero',()=>{
 const f=fixture('play.saturncdn.net',true);f.events.keydown({keyCode:0,key:'ArrowRight',preventDefault(){},stopImmediatePropagation(){}});f.events.keyup({keyCode:0,key:'ArrowRight',preventDefault(){},stopImmediatePropagation(){}});assert.deepEqual(f.sent.map(m=>[m.data.type,m.data.code]),[['key',39],['keyup',39]]);
});
function barButtons(f){const bar=f.doc.body.children.find(e=>e.id==='saturn-toolbar');return bar?bar.children.filter(e=>e.tagName==='BUTTON'):[];}
test('settings, favorites and tools are restored and Back returns to the main bar',t=>{
 const back=backPress(t);
 const f=fixture();back(f);f.api.actions.settings();assert.ok(barButtons(f).some(b=>b.getAttribute('data-saturn-action')==='resume'));assert.ok(barButtons(f).some(b=>b.getAttribute('data-saturn-action')==='favorites'));f.api.actions.tools();assert.ok(barButtons(f).some(b=>b.getAttribute('data-saturn-action')==='undoOverlay'));back(f);assert.equal(barButtons(f)[0].getAttribute('data-saturn-action'),'toggleVideo');back(f);assert.ok(!f.doc.body.children.some(e=>e.id==='saturn-toolbar'));
});
test('existing favorites and the last episode survive the restored menu',()=>{
 const f=fixture();f.storage.set('saturn-favorites',JSON.stringify([{url:'https://www.animesaturn.net/anime/old/ep-3',title:'Salvato prima'},{url:'javascript:alert(1)',title:'Unsafe'}]));f.api.actions.favorites();assert.ok(barButtons(f).some(b=>b.textContent==='Salvato prima'));assert.ok(!barButtons(f).some(b=>b.textContent==='Unsafe'));
 f.win.location.href='https://www.animesaturn.net/anime/current/ep-50';f.api.actions.addFavorite();assert.equal(JSON.parse(f.storage.get('saturn-favorites'))[0].url,f.win.location.href);
 f.storage.set('saturn-last',JSON.stringify({url:'https://www.animesaturn.net/anime/old/ep-3'}));f.api.actions.resume();assert.deepEqual(f.changes.at(-1),['navigate','https://www.animesaturn.net/anime/old/ep-3']);
});
test('episode navigation uses real adjacent links from the current series',()=>{
 const f=fixture();f.win.location.href='https://www.animesaturn.net/anime/show/ep-50';f.doc.querySelectorAll=selector=>selector==='a[href]'?['/anime/show/ep-49','/anime/show/ep-51','/anime/other/ep-50'].map(url=>({getAttribute(){return url;}})):[];
 f.api.actions.previousEpisode();f.api.actions.nextEpisode();assert.deepEqual(f.changes.filter(c=>c[0]==='navigate'),[['navigate','https://www.animesaturn.net/anime/show/ep-49'],['navigate','https://www.animesaturn.net/anime/show/ep-51']]);
});
test('speed preferences and filter state use the existing storage keys',()=>{
 const f=fixture();f.api.actions.speed();assert.equal(JSON.parse(f.storage.get('saturn-speed')),700);f.api.actions.autoOverlay();assert.equal(f.storage.get('saturn-auto-overlay'),'0');f.api.actions.filter();assert.equal(f.storage.get('saturn-disabled'),'1');assert.deepEqual(f.changes.at(-1),['reload']);
});
test('quick Play uses native video and fullscreen still uses the original control',()=>{
 const f=fixture('play.saturncdn.net',true),received=[];let apiCalls=0;f.win.jwplayer=()=>{apiCalls++;throw Error('Not allowed');};
 const control={tagName:'DIV',getAttribute(k){return k==='role'?'button':null;},getBoundingClientRect(){return{left:20,top:30,width:40,height:20};},dispatchEvent(e){received.push(e.type);}};
 let plays=0;
 const video={paused:true,play(){plays++;}};
 f.doc.querySelector=selector=>selector==='video'?video:/jw-icon/.test(selector)?control:null;
 f.message({type:'uiControl',action:'toggleVideo'});f.message({type:'uiControl',action:'fullscreen'});assert.equal(apiCalls,0);assert.equal(plays,1);assert.equal(received.filter(t=>t==='click').length,1);assert.equal(f.sent.filter(m=>m.data.type==='playResult'&&m.data.success).length,1);
 received.length=0;f.message({type:'uiControl',action:'toggleVideo'},'https://evil.test');assert.equal(received.length,0);
});
test('overlay hiding and undo protect every element inside the original player',()=>{
 const f=fixture(),jw=new f.El('div'),legitimate=new f.El('div'),ad=new f.El('div');jw.id='jw-player';jw.appendChild(legitimate);ad.id='learned-ad';ad.setAttribute('style','position:fixed;z-index:9000');
 for(const el of [legitimate,ad]){el.getBoundingClientRect=()=>({width:1200,height:700});el.style.setProperty=(name,value)=>{el.style[name]=value;};}
 f.win.getComputedStyle=el=>({position:'fixed',display:el.style.display||'block',visibility:'visible',opacity:'1',pointerEvents:'auto',zIndex:el===legitimate?'999999':'9000'});
 f.doc.querySelectorAll=selector=>selector==='div,section,aside,iframe,dialog'?[legitimate,ad]:[];
 f.api.actions.main();const shortcut=barButtons(f).find(b=>b.getAttribute('data-saturn-action')==='adShortcut');assert.equal(shortcut.textContent,'Nascondi annuncio');shortcut.click();assert.equal(shortcut.textContent,'Annulla rimozione');assert.equal(ad.style.display,'none');assert.equal(legitimate.style.display,undefined);assert.equal(JSON.parse(f.storage.get('saturn-overlay-rules')).length,1);
 shortcut.click();assert.equal(shortcut.textContent,'Nascondi annuncio');assert.equal(ad.getAttribute('style'),'position:fixed;z-index:9000');assert.equal(JSON.parse(f.storage.get('saturn-overlay-rules')).length,0);
});

test('Samsung IME Done and Cancel release editable focus without cancelling native keyboard actions',()=>{
 for(const code of [65376,65385])for(const tag of ['input','textarea','div']){
  const f=fixture(),input=new f.El(tag);if(tag==='div')input.isContentEditable=true;
  input.blur=()=>{if(f.doc.activeElement===input)f.doc.activeElement=f.doc.body;};input.focus();
  assert.equal(f.key(39),false);assert.equal(f.key(code),false);assert.equal(f.doc.activeElement,f.doc.body);
  f.doc.elementFromPoint=()=>null;assert.equal(f.key(39),true);
 }
});
test('Back first leaves search, then opens and closes the complete bar without refocusing search',t=>{
 const back=backPress(t);
 const f=fixture(),input=new f.El('input');input.blur=()=>{f.doc.activeElement=f.doc.body;};input.focus();
 assert.equal(back(f),true);assert.equal(f.doc.activeElement,f.doc.body);assert.equal(barButtons(f).length,0);
 back(f);assert.equal(barButtons(f).length,7);back(f);assert.equal(barButtons(f).length,0);assert.notEqual(f.doc.activeElement,input);
 // Opening the bar directly from a focused field must not restore the keyboard on close.
 input.focus();f.api.actions.main();f.api.actions.close();assert.notEqual(f.doc.activeElement,input);
});
test('search Enter allows native form submission before releasing focus and preserves composition',()=>{
 const f=fixture(),timers=[],input=new f.El('input');f.win.setTimeout=fn=>{timers.push(fn);return timers.length;};input.blur=()=>{f.doc.activeElement=f.doc.body;};input.focus();
 f.events.keydown({keyCode:13,target:input,isComposing:true,preventDefault(){throw Error('Do not cancel composition');}});assert.equal(timers.length,0);assert.equal(f.doc.activeElement,input);
 assert.equal(f.key(13),false);assert.equal(f.doc.activeElement,input);timers.shift()();assert.equal(f.doc.activeElement,f.doc.body);
 input.focus();f.key(13);const newer=new f.El('input');newer.focus();timers.shift()();assert.equal(f.doc.activeElement,newer);
});
test('IME completion uses active input even when the keyboard targets body',()=>{
 const f=fixture(),input=new f.El('input');input.blur=()=>{f.doc.activeElement=f.doc.body;};input.focus();assert.equal(f.key(65385,f.doc.body),false);assert.equal(f.doc.activeElement,f.doc.body);
});
test('the search shortcut selects the visible field and never focuses a hidden desktop copy',()=>{
 const f=fixture(),hidden=new f.El('input'),shown=new f.El('input');hidden.getBoundingClientRect=()=>({width:0,height:0});shown.getBoundingClientRect=()=>({width:300,height:40});
 f.doc.querySelectorAll=selector=>selector.indexOf('input[type=search]')===0?[hidden,shown]:[];
 f.api.actions.main();f.api.actions.search();assert.equal(f.doc.activeElement,shown);assert.equal(barButtons(f).length,0);
});
test('a site autofocus cannot trap toolbar navigation inside its input',()=>{
 const f=fixture(),input=new f.El('input');input.blur=()=>{f.doc.activeElement=f.doc.body;};f.api.actions.main();input.focus();assert.equal(f.key(39),true);assert.ok(barButtons(f).includes(f.doc.activeElement));
});

test('Done returns OK to the series under the cursor, without treating Done as a click',()=>{
 const f=fixture(),input=new f.El('input'),series=new f.El('a');let selected=0;input.blur=()=>{f.doc.activeElement=f.doc.body;};series.addEventListener('click',()=>{selected++;});series.setAttribute('href','https://www.animesaturn.net/anime/black-clover-67Dip');f.doc.elementFromPoint=()=>series;input.focus();
 f.key(65376);assert.equal(selected,0);f.key(40);f.events.keyup({keyCode:40,preventDefault(){},stopImmediatePropagation(){}});f.key(13);assert.equal(selected,1);
});
test('Blue escapes text entry to the full bar and closing never opens the keyboard again',()=>{
 const f=fixture(),input=new f.El('input');input.blur=()=>{f.doc.activeElement=f.doc.body;};input.focus();f.key(406);assert.equal(barButtons(f).length,7);assert.notEqual(f.doc.activeElement,input);f.key(10009);assert.notEqual(f.doc.activeElement,input);
});

test('stop cancels pending requestAnimationFrame to prevent cursor drift',t=>{
 let now=1000,cancelled=[];t.mock.method(Date,'now',()=>now);const f=fixture();
 f.doc.elementFromPoint=()=>null;f.win.requestAnimationFrame=fn=>{return 42;};f.win.cancelAnimationFrame=id=>{cancelled.push(id);};
 f.key(39);f.events.blur({});assert.deepEqual(cancelled,[42]);
});
test('hit returns safe fallback when elementFromPoint is missing',()=>{
 const f=fixture();delete f.doc.elementFromPoint;
 // activate() calls hit() internally; it should not crash
 assert.doesNotThrow(()=>{f.key(13);});
});
test('readJSON preserves falsy stored values like zero without falling back',()=>{
 const f=fixture();f.storage.set('saturn-speed','350');
 // Reinstall to read the stored speed
 delete f.win.__saturnTV;const api2=install(f.win);
 api2.actions.speed();// 350->500
 assert.equal(JSON.parse(f.storage.get('saturn-speed')),500);
 api2.actions.speed();// 500->700
 assert.equal(JSON.parse(f.storage.get('saturn-speed')),700);
});
test('XHR ad blocking aborts without throwing an exception into caller code',()=>{
 const f=fixture();let aborted=false,thrown=false;
 f.win.XMLHttpRequest={prototype:{open:function(){},send:function(){}}};
 // Reinstall to pick up XHR
 delete f.win.__saturnTV;const api2=install(f.win);
 const xhr=Object.create(f.win.XMLHttpRequest.prototype);
 xhr.abort=()=>{aborted=true;};
 xhr.__saturnURL='https://acscdn.com/evil.js';
 try{f.win.XMLHttpRequest.prototype.send.call(xhr);}catch(e){thrown=true;}
 assert.equal(aborted,true);assert.equal(thrown,false);
});

test('remote media keys forward toggleVideo to player iframe',()=>{
 const f=fixture();const frame=new f.El('iframe');frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/123';
 const sent=[];frame.contentWindow={postMessage(d,o){sent.push({data:d,origin:o});}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.key(415);// MediaPlay
 assert.equal(sent.length,1);assert.equal(sent[0].data.type,'uiControl');assert.equal(sent[0].data.action,'toggleVideo');
});
test('a missing video never triggers a click on the container with filtering enabled',()=>{
 const f=fixture('play.saturncdn.net',true),received=[];
 const videoContainer={tagName:'DIV',getBoundingClientRect(){return{left:0,top:0,width:1280,height:720};},dispatchEvent(e){received.push(e.type);}};
 f.doc.querySelector=selector=>selector==='.jw-media'?videoContainer:null;
 f.message({type:'uiControl',action:'toggleVideo'});
 assert.deepEqual(received,[]);
 assert.equal(f.sent.filter(m=>m.data.type==='playResult'&&!m.data.success).length,1);
});
test('pending UI controls are queued and flushed once player signals ready',()=>{
 const f=fixture();const sent=[];
 f.api.actions.toggleVideo();// Frame not ready yet
 const frame=new f.El('iframe');frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/123';
 frame.contentWindow={postMessage(d,o){sent.push({data:d,origin:o});}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.message({type:'ready'},'https://play.saturncdn.net',frame.contentWindow);
 assert.ok(sent.some(m=>m.data.type==='uiControl'&&m.data.action==='toggleVideo'));
});
test('fullscreen state sync hides pointer and forwards OK and seek keys',()=>{
 const f=fixture();const frame=new f.El('iframe');frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/123';
 const sent=[];frame.contentWindow={postMessage(d,o){sent.push({data:d,origin:o});}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.message({type:'fullscreen',active:true},'https://play.saturncdn.net',frame.contentWindow);
 const pointer=f.doc.body.children.find(e=>e.id==='saturn-pointer');
 assert.equal(pointer.style.display,'none');
 f.key(13);// OK in fullscreen triggers toggleVideo
 assert.ok(sent.some(m=>m.data.type==='uiControl'&&m.data.action==='toggleVideo'));
 f.key(39);// Right arrow forwards seek
 assert.ok(sent.some(m=>m.data.type==='key'&&m.data.code===39));
});

test('vidstack player is preferred by default on animesaturn',()=>{
 const f=fixture();
 assert.equal(f.win.localStorage.getItem('watch:player'),'vidstack');
});
test('main shortcut follows playback across restarts, not merely visiting another episode',()=>{
 const f=fixture(undefined,false,{path:'/anime/a/ep-4'});
 f.api.actions.main();
 const resume=barButtons(f)[4];
 assert.equal(resume.disabled,true);
 f.docEvents.playing({target:new f.El('video')});
 assert.equal(resume.disabled,false);
 const next=fixture(undefined,false,{path:'/anime/b/ep-23',storage:f.storage});
 next.docEvents.DOMContentLoaded();
 assert.equal(JSON.parse(next.storage.get('saturn-last')).url,f.win.location.href);
 const frame=new next.El('iframe');
 frame.id='watch-iframe';
 frame.setAttribute('src','https://play.saturncdn.net/embed/23');
 frame.contentWindow={};
 next.doc.querySelector=selector=>selector==='iframe#watch-iframe'?frame:null;
 const child=fixture('play.saturncdn.net',true);
 child.docEvents.playing({target:new child.El('video')});
 const signal=child.sent.at(-1).data;
 next.message(signal,'https://ads.example.org',frame.contentWindow);
 next.message(signal,'https://play.saturncdn.net',{});
 assert.equal(JSON.parse(next.storage.get('saturn-last')).url,f.win.location.href);
 next.message(signal,'https://play.saturncdn.net',frame.contentWindow);
 const home=fixture(undefined,false,{storage:next.storage});
 home.api.actions.main();
 barButtons(home)[4].click();
 assert.deepEqual(home.changes.at(-1),['navigate',next.win.location.href]);
});
test('local video controls operate without cross-origin iframe',()=>{
 const f=fixture();let played=0,paused=0;
 const video=new f.El('video');video.paused=true;video.play=()=>{played++;video.paused=false;};video.pause=()=>{paused++;video.paused=true;};
 f.doc.querySelector=s=>s==='video'?video:null;
 f.api.actions.toggleVideo();
 assert.equal(played,1);
 f.api.actions.toggleVideo();
 assert.equal(paused,1);
});
test('exitNative restores pointer display after fullscreen exit',()=>{
 const f=fixture();
 const pointer=f.doc.body.children.find(e=>e.id==='saturn-pointer');
 pointer.style.display='none';
 f.doc.fullscreenElement={};
 f.doc.exitFullscreen=()=>{f.doc.fullscreenElement=null;};
 f.key(10009);// Back in fullscreen exits
 assert.equal(f.doc.fullscreenElement,null);
});

test('repeated Play while loading runs once, and old or other-page commands expire',t=>{
 let now=1000;t.mock.method(Date,'now',()=>now);
 for(const scenario of ['duplicate','expired','other-page']){
  const f=fixture(),sent=[];for(let i=0;i<20;i++)f.api.actions.toggleVideo();
  if(scenario==='expired')now+=6000;if(scenario==='other-page')f.win.location.href+='anime/another/ep-1';
  const frame=new f.El('iframe');frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/123';frame.contentWindow={postMessage(data){sent.push(data);}};f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
  f.message({type:'ready'},'https://play.saturncdn.net',frame.contentWindow);f.message({type:'ready'},'https://play.saturncdn.net',frame.contentWindow);
  assert.equal(sent.filter(d=>d.type==='uiControl').length,scenario==='duplicate'?1:0);
 }
});
test('favorite details open, pin to the main bar, remove and undo without losing other entries',()=>{
 const f=fixture(),a={url:'https://www.animesaturn.net/anime/a/ep-5',title:'Serie A'},b={url:'https://www.animesaturn.net/anime/b',title:'Serie B'};
 f.storage.set('saturn-favorites',JSON.stringify([a,b,null]));f.api.actions.favorites();f.api.actions.favorite0();
 assert.deepEqual(barButtons(f).map(b=>b.textContent),['Torna ai preferiti','Apri','Mostra nella barra','Rimuovi dai preferiti']);
 f.api.actions.openFavorite();assert.deepEqual(f.changes.at(-1),['navigate',a.url]);
 f.api.actions.pinFavorite();assert.equal(barButtons(f).length,8);assert.ok(barButtons(f).some(b=>b.textContent==='Serie A'));f.api.actions.openShortcut();assert.deepEqual(f.changes.at(-1),['navigate',a.url]);
 f.api.actions.favorites();f.api.actions.favorite0();f.key(10009);assert.ok(barButtons(f).some(b=>b.textContent==='Aggiungi questa pagina'));
 f.api.actions.favorite0();f.api.actions.removeFavorite();assert.deepEqual(JSON.parse(f.storage.get('saturn-favorites')),[b]);assert.ok(barButtons(f).some(b=>b.textContent==='Annulla rimozione'));
 f.api.actions.restoreFavorite();assert.deepEqual(JSON.parse(f.storage.get('saturn-favorites')),[a,b]);
});
test('invalid shortcuts fall back safely and adding favorites tolerates malformed saved entries',()=>{
 const f=fixture();f.storage.set('saturn-shortcut',JSON.stringify({url:'javascript:alert(1)',title:'Invalid'}));f.api.actions.openShortcut();assert.ok(!f.changes.some(c=>c[0]==='navigate'));
 f.storage.set('saturn-favorites',JSON.stringify([null,{url:'javascript:alert(1)'}]));f.api.actions.addFavorite();assert.equal(JSON.parse(f.storage.get('saturn-favorites')).length,1);
});

test('new observed ad loader is blocked while official player resources pass',()=>{
 const f=fixture(),container=new f.El('div');for(const url of ['https://aqle3.com/btag.min.js','https://sootoarathus.net/ad.js']){const s=new f.El('script');s.setAttribute('src',url);container.appendChild(s);}assert.equal(container.children.length,0);assert.equal(hostBlocked('aqle3.com.evil.test'),false);
});
test('toolbar pointer events cannot propagate to advertising handlers and its action runs once',()=>{
 const f=fixture();f.storage.set('saturn-last',JSON.stringify({url:'https://www.animesaturn.net/anime/a/ep-1'}));f.api.actions.main();const button=barButtons(f).find(b=>b.getAttribute('data-saturn-action')==='resume');let stopped=0;
 for(const type of ['pointerdown','pointerup','mousedown','mouseup','click'])f.events[type]({type,target:button,preventDefault(){},stopImmediatePropagation(){stopped++;}});
 assert.equal(stopped,5);assert.equal(f.changes.filter(c=>c[0]==='navigate').length,1);
});
test('Amazon escape screen returns to the site with Back, without enabling the full module there',()=>{
 const f=fixture('www.amazon.it');assert.equal(f.api.recovery,true);let dest;f.win.location.replace=url=>{dest=url;};assert.ok(f.doc.body.children.some(e=>e.id==='saturn-recovery'));f.key(10009);assert.equal(dest,'https://www.animesaturn.net/');assert.equal(f.api.actions,undefined);
 const child=fixture('www.amazon.it',true);assert.equal(child.api,null);
});

test('recovery handles a new redirect domain and leaves the local launcher and ordinary Enter alone',()=>{
 const f=fixture('shop-redirect.com');assert.equal(f.api.recovery,true);
 const input=new f.El('input');input.focus();assert.equal(f.key(13),false);
 let dest;f.win.location.replace=url=>{dest=url;};f.events.keydown({key:'BrowserBack',preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(dest,'https://www.animesaturn.net/');
 for(const host of ['127.0.0.1','localhost','tv.local'])assert.equal(fixture(host).api,null);
 assert.equal(fixture('shop-redirect.com',true).api,null);
});
test('downloaded ad rules extend the filter and a failed refresh keeps the last valid copy',async()=>{
 const key='saturn-ad-domains-v1',listUrl='https://raw.githubusercontent.com/Mattia-testlab/saturn-tv/main/ad-domains.json';
 const request=(input,options)=>{
  if(input!==listUrl)return Promise.resolve('allowed');
  assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
  return Promise.resolve({ok:true,text:()=>Promise.resolve('{"schema":1,"domains":["new-ad.com"]}')});
 };
 const f=fixture(undefined,false,{fetch:request});await new Promise(setImmediate);
 assert.equal(f.storage.get(key),'["new-ad.com"]');
 for(const href of ['https://cdn.new-ad.com/ad.js','https://aqle3.com/btag.min.js'])await assert.rejects(f.win.fetch(href),/pubblicitaria/);
 assert.equal(await f.win.fetch('https://new-ad.com.fake.net/video'),'allowed');
 const invalidLists=['saturncdn.net','jwplayer.com','google.com','cloudflare.com'].map(domain=>
  ()=>Promise.resolve({ok:true,text:()=>Promise.resolve(JSON.stringify({schema:1,domains:[domain]}))}));
 for(const fail of [()=>Promise.reject(new Error('offline')),...invalidLists]){
  const cached=fixture(undefined,false,{storage:[[key,f.storage.get(key)]],fetch:(url)=>url===listUrl?fail():Promise.resolve('allowed')});
  await new Promise(setImmediate);assert.equal(cached.storage.get(key),'["new-ad.com"]');
  await assert.rejects(cached.win.fetch('https://new-ad.com/ad.js'),/pubblicitaria/);
  assert.equal(await cached.win.fetch('https://play.saturncdn.net/player.js'),'allowed');
  assert.equal(await cached.win.fetch('https://cdn.jwplayer.com/player.js'),'allowed');
  assert.equal(await cached.win.fetch('https://www.google.com/recaptcha/api.js'),'allowed');
 }
});
test('player uses validated ad domains only from the trusted parent',async()=>{
 const f=fixture('play.saturncdn.net',true);
 f.message({type:'settings',adDomains:['other-ad.net']},'https://fake.net');assert.equal(await f.win.fetch('https://other-ad.net/tag.js'),'ok');
 f.message({type:'settings',adDomains:['other-ad.net']});await assert.rejects(f.win.fetch('https://other-ad.net/tag.js'),/pubblicitaria/);
 f.message({type:'settings',adDomains:['*.saturncdn.net']});assert.equal(await f.win.fetch('https://play.saturncdn.net/player.js'),'ok');
});

test('changing episode uses canonical watch links directly, without triggering site click handlers',()=>{
 const f=fixture(),anchor=new f.El('a'),button=new f.El('button');let siteClicks=0;
 f.win.location.href='https://www.animesaturn.net/anime/black-clover-67Dip/ep-70';
 const watch=new f.El('div');watch.setAttribute('x-data','watchPage('+JSON.stringify({currentUrl:'/anime/black-clover-FvRae/ep-70',next:'/anime/black-clover-FvRae/ep-71',prev:'https://outside.invalid/anime/black-clover-FvRae/ep-69'})+')');
 anchor.setAttribute('href','/anime/black-clover-FvRae/ep-74');anchor.addEventListener('click',()=>siteClicks++);
 button.setAttribute('title','Episodio successivo (L)');button.addEventListener('click',()=>siteClicks++);
 f.doc.querySelector=selector=>selector.startsWith('[x-data^=')?watch:null;
 f.api.actions.nextEpisode();f.api.actions.previousEpisode();
 f.doc.elementFromPoint=()=>anchor;f.key(13);
 f.doc.elementFromPoint=()=>button;f.key(13);
 assert.equal(siteClicks,0);
 assert.deepEqual(f.changes.filter(row=>row[0]==='navigate').map(row=>row[1]),[71,74,71].map(n=>'https://www.animesaturn.net/anime/black-clover-FvRae/ep-'+n));
});
test('Back requests an explicit iframe fullscreen exit and remains usable after iframe replacement',t=>{
 const back=backPress(t);
 const f=fixture(),sent=[],frame=new f.El('iframe');frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/123';frame.contentWindow={postMessage(data){sent.push(data);}};
 f.doc.querySelector=selector=>selector==='iframe#watch-iframe'?frame:null;
 f.message({type:'fullscreen',active:true},'https://play.saturncdn.net',frame.contentWindow);
 assert.equal(back(f),true);assert.deepEqual(sent.map(d=>d.type),['exitFullscreen']);
 f.message({type:'fullscreen',active:true},'https://play.saturncdn.net',frame.contentWindow);
 frame.contentWindow={postMessage(data){sent.push(data);}};
 assert.equal(back(f),true);assert.ok(barButtons(f).some(b=>b.textContent==='Nascondi annuncio'));
});
test('foreign fullscreen overlay iframe loses focus to the reachable ad control',t=>{
 const back=backPress(t);
 const f=fixture(),frame=new f.El('iframe');frame.setAttribute('src','https://unknown-ad.com/view');
 frame.getBoundingClientRect=()=>({width:1280,height:720});
 f.win.getComputedStyle=()=>({position:'fixed',display:'block',visibility:'visible',opacity:'1',pointerEvents:'auto'});
 frame.focus();f.docEvents.load({target:frame});
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'adShortcut');
 back(f);assert.notEqual(f.doc.activeElement,frame);back(f);assert.ok(barButtons(f).length);
});

test('episode shield rejects an unknown foreign frame while permitting the player and CAPTCHA frame',()=>{
 const f=fixture(undefined,false,{path:'/anime/test/ep-71'}),container=new f.El('div');
 const sources=['https://unknown-banners.com/view','https://play.saturncdn.net/embed/71','https://www.google.com/recaptcha/api2/anchor','https://www.google.com/unrelated'];
 for(const src of sources){const node=new f.El('iframe');node.setAttribute('src',src);container.appendChild(node);}
 assert.deepEqual(container.children.map(el=>el.getAttribute('src')),sources.slice(1,3));
 f.api.enabled=false;const unfiltered=new f.El('iframe');unfiltered.setAttribute('src',sources[0]);container.appendChild(unfiltered);assert.equal(container.children[2],unfiltered);
});
test('Blue opens the ad command after leaving fullscreen, and works on an external recovery page',()=>{
 const f=fixture();f.doc.fullscreenElement={};f.doc.exitFullscreen=()=>{f.doc.fullscreenElement=null;};
 assert.equal(f.key(406),true);assert.equal(f.doc.fullscreenElement,null);assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'adShortcut');
 const foreign=fixture('unknown-ad.net');let dest;foreign.win.location.replace=url=>{dest=url;};foreign.key(406);assert.equal(dest,'https://www.animesaturn.net/');
});
test('an unexpected iframe cannot hold browser fullscreen even without a Back key',()=>{
 const f=fixture(),frame=new f.El('iframe');frame.setAttribute('src','https://new-popup.net/banner');
 f.doc.fullscreenElement=frame;f.doc.exitFullscreen=()=>{f.doc.fullscreenElement=null;};
 f.docEvents.fullscreenchange();assert.equal(f.doc.fullscreenElement,null);assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'adShortcut');
});
test('hardware Back dismisses and remembers the full screen cover in one press',()=>{
 const f=fixture(),ad=new f.El('div');ad.id='campaign';ad.getBoundingClientRect=()=>({width:1280,height:720});
 f.doc.body.appendChild(ad);ad.style.setProperty=(k,v)=>{ad.style[k]=v;};
 f.win.getComputedStyle=el=>({position:'fixed',display:el.style.display||'block'});
 f.doc.elementsFromPoint=()=>[ad];
 f.docEvents.tizenhwkey({keyName:'back',preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(ad.style.display,'none');
 assert.deepEqual(JSON.parse(f.storage.get('saturn-overlay-rules')),['DIV|campaign||']);
 f.key(10009);assert.equal(barButtons(f).length,0);
});
test('external dismissal remembers the origin and returns to the referring episode',()=>{
 const f=fixture('new-ad.net');f.doc.referrer='https://www.animesaturn.net/anime/test/ep-71';
 let dest;f.win.location.replace=url=>{dest=url;};f.key(10009);
 assert.equal(dest,f.doc.referrer);assert.equal(f.storage.get('saturn-dismissed-redirect'),'1');
 const next=fixture('new-ad.net',false,{storage:f.storage});assert.deepEqual(next.changes,[['replace','https://www.animesaturn.net/']]);
});

test('late blocking removes the empty root click cover while preserving page UI',()=>{
 let observe;
 const f=fixture(undefined,false,{path:'/anime/test/ep-71',observer:class { constructor(callback){observe=callback;} observe(){} }});
 function overlay(){
  const el=new f.El('div');
  el.getBoundingClientRect=()=>({left:0,top:0,width:1265,height:720});
  el.style={position:'fixed',zIndex:'2147483647'};
  f.doc.body.appendChild(el);
  return el;
 }
 const cover=overlay(),dialog=overlay(),content=overlay();
 dialog.setAttribute('role','dialog');
 content.firstChild=new f.El('button');
 f.win.getComputedStyle=()=>({position:'fixed',pointerEvents:'auto'});
 observe([{type:'childList',addedNodes:[cover,dialog,content]}]);
 assert.equal(cover.parentNode,null);
 assert.equal(dialog.parentNode,f.doc.body);
 assert.equal(content.parentNode,f.doc.body);
});

test('the original player stays mounted when its known click cover appears',()=>{
 let observe;
 const f=fixture('play.saturncdn.net',true,{observer:class { constructor(callback){observe=callback;} observe(){} }});
 const cover=new f.El('div'),video=new f.El('video');
 cover.id='dontfoid';cover.style={position:'fixed',zIndex:'2147483647'};
 f.doc.body.appendChild(cover);f.doc.body.appendChild(video);
 observe([{type:'childList',addedNodes:[cover,video]}]);
 assert.equal(cover.parentNode,null);
 assert.equal(video.parentNode,f.doc.body);
});

test('player iframe supports playback without permission to open windows or navigate the TV page',()=>{
 const f=fixture(),frame=new f.El('iframe');
 frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/71';
 frame.setAttribute('allowfullscreen','');
 f.doc.body.appendChild(frame);
 assert.equal(frame.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-presentation');
 assert.equal(frame.hasAttribute('allowfullscreen'),true);
});

test('document-start boot waits for head and body before mounting episode UI',()=>{
 const observers=[];
 const f=fixture(undefined,false,{path:'/anime/test/ep-71',noBody:true,observer:class {
  constructor(callback){this.callback=callback;observers.push(this);}
  observe(){}
  disconnect(){this.disconnected=true;}
 }});
 assert.equal(f.api.version,require('../package.json').version);
 f.doc.head=new f.El('head');
 observers[0].callback();
 assert.equal(f.doc.head.children[0].id,'saturn-episode-policy');
 assert.equal(observers[0].disconnected,true);
 f.doc.body=new f.El('body');
 f.docEvents.DOMContentLoaded();
 assert.ok(f.doc.body.children.some(el=>el.id==='saturn-pointer'));
});

test('a late iframe load rejects stale and foreign replies and restores the remote after two seconds',()=>{
 const f=fixture(undefined,false,{path:'/anime/test/ep-71'});
 const messages=[],timers=new Map();
 let timer=0;
 f.win.setTimeout=(callback,delay)=>{timers.set(++timer,{callback,delay});return timer;};
 f.win.clearTimeout=id=>timers.delete(id);
 const frame=new f.El('iframe');
 frame.id='watch-iframe';
 frame.setAttribute('src','https://play.saturncdn.net/embed/71');
 frame.contentWindow={postMessage(data){messages.push(data);}};
 f.doc.querySelector=selector=>selector==='iframe#watch-iframe'?frame:null;
 f.doc.body.appendChild(frame);
 frame.focus();
 f.docEvents.load({target:frame});
 const first=messages.find(item=>item.type==='probe');
 f.message({type:'probeReply',id:first.id},'https://play.saturncdn.net',frame.contentWindow);
 assert.ok(!Array.from(timers.values()).some(item=>item.delay===2000));

 f.docEvents.load({target:frame});
 const next=messages.filter(item=>item.type==='probe').at(-1);
 f.message({type:'probeReply',id:first.id},'https://play.saturncdn.net',frame.contentWindow);
 f.message({type:'probeReply',id:next.id},'https://ads.example.org',frame.contentWindow);
 f.message({type:'probeReply',id:next.id},'https://play.saturncdn.net',{});
 Array.from(timers.values()).find(item=>item.delay===2000).callback();
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'retryPlayer');
 assert.ok(barButtons(f).some(button=>button.textContent==='Torna a Saturn TV'));
 assert.equal(f.key(10009),true);
 assert.notEqual(f.doc.activeElement,frame);
 assert.equal(f.key(406),true);
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'adShortcut');
});

const easySource='https://easylist.to/easylist/easylist.txt';
const italySource='https://easylist-downloads.adblockplus.org/easylistitaly.txt';
const easyKey='saturn-easylist-v1';
const italyKey='saturn-easylist-italy-v1';
const easyFeed=lines=>({ok:true,text:()=>Promise.resolve('[Adblock Plus 2.0]\n! Version: 202612030001\n'+lines.join('\n'))});
const drainUpdates=()=>new Promise(setImmediate);

test('daily EasyList downloads check URL, type, scope and exceptions while preserving media',async()=>{
 const networkRules=[
  '||tracker-source.net/ads/collector^$xmlhttprequest,third-party',
  '||tracker-source.net^$xmlhttprequest',
  '||tracker-source.net/redirect^$popup',
  '||tracker-source.net/frame^$subdocument',
  '||animesaturn.net/assets/ad.js^$script,domain=animesaturn.net',
  '||animesaturn.net^$script',
  '||www.animesaturn.net/assets/other.js|$script,domain=unrelated-site.net',
  '||unsupported-ads.net^$rewrite=abp-resource:blank-js',
  '||cdn.jwplayer.com^',
  '||captcha-source.net^$domain=~animesaturn.net'
 ];
 const italyRules=['@@||tracker-source.net/ads/collector-good^$xmlhttprequest,domain=animesaturn.net',
  '@@||tracker-source.net/media/api|$xmlhttprequest'];
 const downloads=[];
 function fetch(url){
  if(url===easySource || url===italySource){
   downloads.push(url);
   return Promise.resolve(easyFeed(url===easySource?networkRules:italyRules));
  }
  return Promise.resolve('passa');
 }
 const f=fixture(undefined,false,{readyState:'complete',fetch});
 await drainUpdates();
 assert.deepEqual(downloads,[easySource,italySource]);
 assert.ok(JSON.parse(f.storage.get(easyKey)).lines.includes(networkRules[0]));
 assert.ok(JSON.parse(f.storage.get(italyKey)).lines.includes(italyRules[0]));
 await assert.rejects(f.win.fetch('https://tracker-source.net/ads/collector?video=1'),/pubblicitaria/);
 for(const url of [
  'https://tracker-source.net/ads/collector-good',
  'https://tracker-source.net/media/api',
  'https://tracker-source.net/master.m3u8?episode=71',
  'https://cdn.jwplayer.com/site.js',
  'https://unsupported-ads.net/file',
  'https://captcha-source.net/file',
  'https://cdn.saturncdn.net/video-api'
 ])assert.equal(await f.win.fetch(url),'passa',url);
 const holder=new f.El('div');
 function append(tag,url){const el=new f.El(tag);el.setAttribute('src',url);holder.appendChild(el);return holder.children.includes(el);}
 assert.equal(append('script','/assets/ad.js?episode=71'),false);
 assert.equal(append('script','/assets/ad.js-extra'),true);
 assert.equal(append('script','/assets/other.js'),true);
 assert.equal(append('iframe','https://tracker-source.net/frame'),false);
 assert.equal(append('script','https://tracker-source.net/frame'),true);
 assert.equal(f.win.open('https://tracker-source.net/redirect'),null);
 assert.equal(f.api.easyListPopups,1);
 const cached=fixture(undefined,false,{readyState:'complete',storage:f.storage,fetch});
 await drainUpdates();
 assert.deepEqual(downloads,[easySource,italySource]);
 await assert.rejects(cached.win.fetch('https://tracker-source.net/ads/collector'),/pubblicitaria/);
 cached.api.enabled=false;
 assert.equal(await cached.win.fetch('https://tracker-source.net/ads/collector'),'passa');
 assert.equal(cached.win.open('https://tracker-source.net/redirect'),1);
});

test('an oversized response, invalid response, and offline refresh preserve independent snapshots',async()=>{
 const snapshot=JSON.stringify({updatedAt:123,lines:['||cached-list.net^$xmlhttprequest']});
 const storage=[[easyKey,snapshot],[italyKey,snapshot]];
 const attempts=[];
 let readOversized=false;
 const f=fixture(undefined,false,{readyState:'complete',storage,fetch(url){
  if(url===easySource){
   attempts.push(url);
   return Promise.resolve({ok:true,headers:{get:()=>String(7*1024*1024)},text(){
    readOversized=true;
    return Promise.resolve('');
   }});
  }
  if(url===italySource){
   attempts.push(url);
   return Promise.resolve({ok:true,text:()=>Promise.resolve('<html>Errore</html>')});
  }
  return Promise.resolve('ok');
 }});
 await drainUpdates();
 assert.equal(readOversized,false);
 assert.equal(f.storage.get(easyKey),snapshot);
 assert.equal(f.storage.get(italyKey),snapshot);
 assert.equal(JSON.parse(f.storage.get(easyKey+'-check')).failed,true);
 const cached=fixture(undefined,false,{readyState:'complete',storage:f.storage,fetch(url){
  if(url===easySource||url===italySource)attempts.push(url);
  return Promise.reject(new Error('offline'));
 }});
 await drainUpdates();
 assert.deepEqual(attempts,[easySource,italySource]);
 await assert.rejects(cached.win.fetch('https://cached-list.net/tag'),/pubblicitaria/);
 cached.storage.set(easyKey+'-check',JSON.stringify({at:Date.now()-3600001,failed:true}));
 const retry=fixture(undefined,false,{readyState:'complete',storage:cached.storage,fetch(url){
  if(url===easySource||url===italySource)attempts.push(url);
  return Promise.reject(new Error('offline'));
 }});
 await drainUpdates();
 assert.deepEqual(attempts,[easySource,italySource,easySource]);
 assert.equal(retry.storage.get(easyKey),snapshot);
});

test('a later successful refresh replaces old EasyList rules without a new app version',async()=>{
 const yesterday=Date.now()-86400001;
 const first={updatedAt:yesterday,lines:['||old-collector.net^$xmlhttprequest']};
 const storage=[[easyKey,JSON.stringify(first)],[easyKey+'-check',JSON.stringify({at:yesterday,failed:false})],
  [italyKey+'-check',JSON.stringify({at:Date.now(),failed:false})]];
 let deliver;
 const response=new Promise(resolve=>{deliver=resolve;});
 const downloads=[];
 const f=fixture(undefined,false,{readyState:'complete',storage,fetch(url){
  if(url===easySource||url===italySource){downloads.push(url);return response;}
  return Promise.resolve('ok');
 }});
 await assert.rejects(f.win.fetch('https://old-collector.net/beacon'),/pubblicitaria/);
 assert.equal(await f.win.fetch('https://new-collector.net/beacon'),'ok');
 deliver(easyFeed(['||new-collector.net^$xmlhttprequest']));
 await drainUpdates();
 assert.deepEqual(downloads,[easySource]);
 assert.equal(await f.win.fetch('https://old-collector.net/beacon'),'ok');
 await assert.rejects(f.win.fetch('https://new-collector.net/beacon'),/pubblicitaria/);
 assert.equal(f.api.version,require('../package.json').version);
});

test('the official player accepts and retains EasyList updates only from the trusted parent',async()=>{
 const payload={type:'easyList',index:0,snapshot:{updatedAt:123,lines:['||child-ad.net/pixels^$xmlhttprequest,domain=play.saturncdn.net']}};
 const f=fixture('play.saturncdn.net',true);
 f.message(payload,'https://impostor.net');
 f.message(payload,'https://www.animesaturn.net',{});
 assert.equal(await f.win.fetch('https://child-ad.net/pixels'),'ok');
 f.message(payload);
 await assert.rejects(f.win.fetch('https://child-ad.net/pixels'),/pubblicitaria/);
 const next=fixture('play.saturncdn.net',true,{storage:f.storage});
 await assert.rejects(next.win.fetch('https://child-ad.net/pixels'),/pubblicitaria/);
 f.message({type:'settings',enabled:false,autoOverlay:true});
 assert.equal(await f.win.fetch('https://child-ad.net/pixels'),'ok');
});

test('resume rechecks focused player even if it answered before suspension',()=>{
 const f=fixture(undefined,false,{path:'/anime/test/ep-71'});
 const frame=new f.El('iframe'), probes=[], timers=[];
 frame.id='watch-iframe';
 frame.setAttribute('src','https://play.saturncdn.net/embed/71');
 frame.contentWindow={postMessage(data){if(data.type==='probe')probes.push(data.id);}};
 f.doc.querySelector=selector=>selector==='iframe#watch-iframe'?frame:null;
 f.win.setTimeout=(fn,delay)=>{if(delay===2000)timers.push(fn);return timers.length;};
 f.doc.body.appendChild(frame);
 frame.focus();
 f.docEvents.load({target:frame});
 f.message({type:'probeReply',id:probes[0]},'https://play.saturncdn.net',frame.contentWindow);
 f.doc.visibilityState='hidden';
 f.docEvents.visibilitychange();
 assert.equal(probes.length,1);
 f.doc.visibilityState='visible';
 f.docEvents.visibilitychange();
 assert.equal(probes.length,2);
 assert.notEqual(probes[0],probes[1]);
 f.message({type:'probeReply',id:probes[0]},'https://play.saturncdn.net',frame.contentWindow);
 timers.at(-1)();
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'retryPlayer');
});

test('restoring the catalogue clears transparent click traps before OK',()=>{
 const f=fixture(), cover=new f.El('div'), link=new f.El('a');
 link.setAttribute('href','/anime/test/ep-71');
 cover.id='random-layer';
 cover.getBoundingClientRect=()=>({left:0,top:0,width:1280,height:720});
 f.win.getComputedStyle=()=>({position:'fixed',zIndex:'2147483647',opacity:'0',pointerEvents:'auto'});
 f.doc.body.appendChild(cover);
 f.doc.elementFromPoint=()=>cover.parentNode?cover:link;
 f.events.pageshow({persisted:true});
 assert.equal(cover.parentNode,null);
 f.key(13);
 assert.deepEqual(f.changes.filter(([action])=>action==='navigate'),[['navigate','https://www.animesaturn.net/anime/test/ep-71']]);
});

test('episode gestures are isolated until the single native click',()=>{
 const f=fixture(), link=new f.El('a');
 link.setAttribute('href','/anime/test/ep-71');
 for(const type of ['pointerdown','mousedown','pointerup','mouseup','click']){
  let stopped=false;
  f.events[type]({type,target:link,stopImmediatePropagation(){stopped=true;},preventDefault(){assert.equal(type,'click');}});
  assert.equal(stopped,true);
  assert.equal(f.changes.filter(([action])=>action==='navigate').length,type==='click'?1:0);
 }
});

function episodeFixture(next='/anime/show/ep-4'){
 const f=fixture(undefined,false,{path:'/anime/show/ep-3'});
 const video=new f.El('video'),link=new f.El('a'),timers=[];
 video.currentTime=10;video.duration=1400;video.ended=true;
 link.setAttribute('href',next);
 f.doc.querySelector=s=>s==='video'?video:null;
 f.doc.querySelectorAll=s=>s==='a[href]'?[link]:[];
 f.win.setTimeout=(fn,ms)=>{if(ms===1000)timers.push(fn);return timers.length;};
 return {...f,video,link,timers,end:()=>f.docEvents.ended({target:video}),
  button:()=>f.doc.body.children.find(el=>el.id==='saturn-next'),
  navigations:()=>f.changes.filter(([action])=>action==='navigate')};
}

test('countdown waits ten full seconds, starts only once and hands off to the next page',()=>{
 const f=episodeFixture();
 f.end();f.end();
 assert.match(f.button().textContent,/10 s/);
 for(let i=0;i<9;i++)f.timers.shift()();
 assert.equal(f.navigations().length,0);
 assert.match(f.button().textContent,/1 s/);
 f.timers.shift()();
 assert.equal(f.timers.length,0);
 assert.equal(f.button(),undefined);
 assert.deepEqual(f.navigations(),[['navigate','https://www.animesaturn.net/anime/show/ep-4']]);
 const next=fixture(undefined,false,{path:'/anime/show/ep-4',storage:f.storage});
 let plays=0;
 next.doc.querySelector=selector=>selector==='video'?{readyState:4,play(){plays++;}}:null;
 next.docEvents.canplay();next.docEvents.canplay();
 assert.equal(plays,1);
});

test('OK, Back, suspension, replay and changing destination invalidate late callbacks',()=>{
 for(const cancel of [f=>f.key(13),f=>f.key(10009),f=>f.events.pagehide(),
  f=>{f.doc.visibilityState='hidden';f.docEvents.visibilitychange();},
  f=>f.docEvents.playing({target:f.video}),f=>f.link.setAttribute('href','/anime/show/ep-8')]){
  const f=episodeFixture();
  f.end();cancel(f);
  for(let i=0;i<10&&f.timers.length;i++)f.timers.shift()();
  assert.equal(f.button(),undefined);
  assert.deepEqual(f.navigations(),[]);
 }
});
test('no automatic navigation when disabled, on the last episode or for another series',()=>{
 for(const link of ['/anime/show/ep-2','/anime/other/ep-4','https://ad.test/anime/show/ep-4']){
  const f=episodeFixture(link);f.end();assert.equal(f.button(),undefined);
 }
 const f=episodeFixture();f.api.actions.autoNext();f.end();
 assert.equal(f.button(),undefined);
 assert.equal(f.storage.get('saturn-next-enabled'),'false');
});
test('only the current official player may signal completion and native Autonext cannot race',()=>{
 const f=episodeFixture(),frame=new f.El('iframe');
 frame.id='watch-iframe';frame.setAttribute('src','https://play.saturncdn.net/embed/3');
 frame.contentWindow={postMessage(){}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.message({type:'ended'},'https://unknown.example',frame.contentWindow);
 f.message({type:'ended'},'https://play.saturncdn.net',{});
 assert.equal(f.button(),undefined);
 let stopped=false;
 f.events.message({data:{as:'as-embed',type:'ended'},source:frame.contentWindow,
  origin:'https://play.saturncdn.net',stopImmediatePropagation(){stopped=true;}});
 assert.equal(stopped,true);
 assert.ok(f.button());
 f.key(13);
 f.message({type:'ended'},'https://play.saturncdn.net',frame.contentWindow);
 assert.equal(f.button(),undefined);
});
test('intro duration is persisted, bounded and never jumps to the end',()=>{
 const f=episodeFixture();
 f.api.actions.skipIntro();assert.equal(f.video.currentTime,100);
 f.api.actions.introDuration();assert.equal(f.storage.get('saturn-intro-seconds'),'105');
 f.api.actions.skipIntro();assert.equal(f.video.currentTime,205);
 f.video.currentTime=1390;f.api.actions.skipIntro();assert.equal(f.video.currentTime,1390);
 const child=fixture('play.saturncdn.net',true);
 child.doc.querySelector=s=>s==='video'?f.video:null;
 f.video.currentTime=1;
 for(const seconds of [-30,1e9,'90'])child.message({type:'skipIntro',seconds});
 assert.equal(f.video.currentTime,1);
 child.message({type:'skipIntro',seconds:105});
 assert.equal(f.video.currentTime,106);
});
test('new redirect domains are blocked without breaking episode navigation or history',()=>{
 const f=fixture(undefined,false,{navigation:true});
 const unknown='https://new-banner.example/visit';
 function navigate(url,kind){
  let stopped=false;
  f.events.navigate({destination:{url},navigationType:kind,cancelable:true,preventDefault(){stopped=true;}});
  return stopped;
 }
 assert.equal(navigate(unknown,'replace'),true);
 assert.equal(navigate('/anime/show/ep-3','push'),false);
 assert.equal(navigate(unknown,'traverse'),false);
 const meta=new f.El('meta');
 meta.setAttribute('http-equiv','Refresh');
 meta.setAttribute('content','0; URL="'+unknown+'"');
 f.doc.body.appendChild(meta);assert.ok(!meta.parentNode);
 meta.setAttribute('content','3; url=/anime/show/ep-3');
 f.doc.body.appendChild(meta);assert.equal(meta.parentNode,f.doc.body);
 f.api.enabled=false;assert.equal(navigate(unknown,'replace'),false);
});

test('shared plain EasyList rules preserve host-specific exceptions and official resources',async()=>{
 const snapshot={updatedAt:Date.now(),lines:['||one-ads.net^','||two-ads.net^',
  '@@||one-ads.net/ok|$xmlhttprequest','||animesaturn.net^']};
 const f=fixture(undefined,false,{storage:[[easyKey,JSON.stringify(snapshot)]]});
 assert.equal(await f.win.fetch('https://one-ads.net/ok'),'ok');
 await assert.rejects(f.win.fetch('https://two-ads.net/ok'));
 await assert.rejects(f.win.fetch('https://sub.one-ads.net/ad'));
 assert.equal(await f.win.fetch('https://www.animesaturn.net/home'),'ok');
});

test('one synchronous batch of changes to the same parent needs one iframe scan',()=>{
 let changes,scans=0;
 const f=fixture(undefined,false,{observer:class{constructor(handler){changes=handler;}observe(){}}});
 const target=new f.El('main');
 target.querySelectorAll=selector=>{if(selector==='iframe')scans++;return [];};
 changes(Array.from({length:100},(_,i)=>({type:'attributes',attributeName:i%2?'style':'class',target})));
 assert.equal(scans,1);
});

test('a silent takeover after an acknowledged probe returns focus without remote events',()=>{
 const f=fixture(undefined,false,{path:'/anime/test/ep-4'});
 const frame=new f.El('iframe'),timers=new Map(),probes=[];
 let id=0;
 f.win.setTimeout=(fn,delay)=>{timers.set(++id,{fn,delay});return id;};
 f.win.clearTimeout=n=>timers.delete(n);
 function advance(delay){
  const [key,job]=Array.from(timers).find(([,job])=>job.delay===delay);
  timers.delete(key);job.fn();
 }
 frame.id='watch-iframe';
 frame.setAttribute('src','https://play.saturncdn.net/embed/4');
 frame.contentWindow={postMessage(data){if(data.type==='probe')probes.push(data.id);}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.doc.body.appendChild(frame);frame.focus();
 f.docEvents.load({target:frame});
 f.message({type:'probeReply',id:probes[0]},'https://play.saturncdn.net',frame.contentWindow);
 advance(1500);advance(1500);
 assert.equal(probes.length,2);
 advance(2000);
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'retryPlayer');
 advance(1500);
 assert.ok(!Array.from(timers.values()).some(job=>job.delay===1500));
});

test('redirect recovery needs no key and returns only once to the verified episode',()=>{
 const referrer='https://www.animesaturn.net/anime/test/ep-14';
 let timeout;
 const f=fixture('redirect-ad.net',false,{referrer,onTimeout(fn,delay){if(delay===2000)timeout=fn;}});
 timeout();f.key(406);
 assert.deepEqual(f.changes.filter(([action])=>action==='replace'),[['replace',referrer]]);
 const unknown=fixture('redirect-ad.net',false,{referrer:'https://www.animesaturn.net.unknown.net/',onTimeout(){assert.fail('unrelated referrer');}});
 assert.equal(unknown.changes.some(([action])=>action==='replace'),false);
});

test('OK on a transparent overlay above the player uses video.play without clicking the ad',async()=>{
 const f=fixture('play.saturncdn.net',true);
 const video=new f.El('video'),ad=new f.El('div');
 let plays=0,clicks=0;
 ad.closest=()=>null;ad.dispatchEvent=()=>{clicks++;};
 video.paused=true;video.play=()=>{plays++;return Promise.resolve();};
 f.doc.querySelector=s=>s==='video'?video:null;
 f.doc.elementFromPoint=()=>ad;
 f.doc.elementsFromPoint=()=>[ad,video];
 f.message({type:'click',x:400,y:310,playId:9});
 await drainUpdates();
 assert.equal(plays,1);assert.equal(clicks,0);
 assert.deepEqual(f.sent.at(-1).data,{saturnTV:1,type:'playResult',playId:9,success:true});
 video.play=()=>Promise.reject(new Error('play failed'));
 f.message({type:'uiControl',action:'toggleVideo',playId:10});
 await drainUpdates();
 assert.equal(clicks,0);assert.equal(f.sent.at(-1).data.success,false);
});

test('a missing Play result recovers without iframe focus even when probes are answered',()=>{
 const f=fixture(undefined,false,{path:'/anime/a/ep-4'}),frame=new f.El('iframe');
 const sent=[],timers=[];
 frame.id='watch-iframe';frame.setAttribute('src','https://play.saturncdn.net/embed/4');
 frame.contentWindow={postMessage(data){sent.push(data);}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.win.setTimeout=(fn,ms)=>{if(ms===4000)timers.push(fn);return timers.length;};
 f.doc.body.appendChild(frame);
 f.docEvents.load({target:frame});
 f.key(415);
 const id=sent.find(data=>data.type==='uiControl').playId;
 f.message({type:'probeReply',id:sent.find(data=>data.type==='probe').id},'https://play.saturncdn.net',frame.contentWindow);
 f.message({type:'playResult',playId:id-1,success:true},'https://play.saturncdn.net',frame.contentWindow);
 assert.notEqual(f.doc.activeElement,frame);
 timers[0]();
 assert.equal(f.doc.activeElement.getAttribute('data-saturn-action'),'retryPlayer');
});

test('OK on a top-page click catcher over the middle of the iframe never clicks the catcher',()=>{
 const f=fixture(undefined,false,{path:'/anime/a/ep-4'}),frame=new f.El('iframe'),ad=new f.El('div');
 const sent=[];
 frame.id='watch-iframe';frame.setAttribute('src','https://play.saturncdn.net/embed/4');
 frame.contentWindow={postMessage(data){sent.push(data);}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.doc.body.appendChild(frame);f.doc.body.appendChild(ad);
 ad.closest=()=>null;
 ad.style.setProperty=(name,value)=>{ad.style[name]=value;};
 ad.dispatchEvent=()=>assert.fail('cover received a gesture');
 frame.getBoundingClientRect=ad.getBoundingClientRect=()=>({width:1280,height:720,left:0,top:0});
 f.win.getComputedStyle=()=>({position:'fixed',display:'block'});
 f.doc.elementFromPoint=()=>ad;
 f.doc.elementsFromPoint=()=>[ad,frame];
 f.key(13);
 assert.equal(ad.style.display,'none');
 assert.equal(sent.at(-1).action,'toggleVideo');
});
test('the episode gets a popup-restricted host before loading and reuses it on subsequent selections',()=>{
 const f=fixture();
 f.win.HTMLIFrameElement=f.El;
 const link=new f.El('a');
 link.setAttribute('href','/anime/series/ep-83');
 const select=()=>f.events.click({type:'click',target:link,preventDefault(){},stopImmediatePropagation(){}});
 select();
 select();
 const frames=f.doc.body.children.filter(el=>el.id==='saturn-episode-host');
 assert.equal(frames.length,1);
 assert.equal(frames[0].src,'https://www.animesaturn.net/anime/series/ep-83');
 assert.ok(frames[0].hasAttribute('sandbox'));
 assert.doesNotMatch(frames[0].getAttribute('sandbox'),/allow-popups|allow-top-navigation/);
 assert.equal(f.changes.some(([type])=>type==='navigate'),false);
});
test('OK and pointer seek under a cover without triggering advertising listeners',()=>{
 const f=fixture('play.saturncdn.net',true);
 const track={closest:selector=>selector.includes('media-time-slider')?track:null,
  getBoundingClientRect:()=>({left:20,width:800,height:40})};
 const cover={closest:()=>null,dispatchEvent:()=>assert.fail('unexpected click')};
 const video={duration:1200,currentTime:0};
 f.doc.elementFromPoint=()=>cover;
 f.doc.elementsFromPoint=()=>[cover,track];
 f.doc.querySelector=selector=>selector==='video'?video:null;
 f.message({type:'click',x:220,y:50});
 assert.equal(video.currentTime,300);
 for(const type of ['pointerdown','mousedown','mouseup','click']){
  let stopped=false;
  f.events[type]({type,target:cover,clientX:620,clientY:50,preventDefault(){},stopImmediatePropagation(){stopped=true;}});
  assert.equal(stopped,true);
  assert.equal(video.currentTime,type==='click'?900:300);
 }
 video.duration=NaN;
 f.message({type:'click',x:220,y:50});
 assert.equal(video.currentTime,900);
});
test('hosted episode uses site keys until the CDN module acknowledges the probe',()=>{
 const f=fixture(undefined,true,{hosted:true,path:'/anime/a/ep-83'});
 const frame=new f.El('iframe'),sent=[],origin='https://play.saturncdn.net';
 frame.id='watch-iframe';frame.setAttribute('src',origin+'/embed/83');
 frame.contentWindow={postMessage(data,destination){assert.equal(destination,origin);sent.push(data);}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 frame.getBoundingClientRect=()=>({left:0,top:0,width:1280,height:400});
 f.doc.elementFromPoint=()=>frame;
 f.doc.body.appendChild(frame);
 f.docEvents.load({target:frame});
 const id=sent.find(data=>data.type==='probe').id;
 assert.equal(frame.style.pointerEvents,'none');
 let prevented=false;
 f.events.click({type:'click',target:f.doc.body,clientX:256,clientY:359,
   preventDefault(){prevented=true;},stopImmediatePropagation(){}});
 assert.equal(prevented,true);
 assert.equal(sent.at(-1).code,'Digit2');
 f.key(415);
 assert.deepEqual(sent.at(-1),{as:'as-watch',type:'key',key:'k',code:'KeyK'});
 f.key(13);
 assert.equal(sent.at(-1).code,'Digit5');
 f.message({type:'probeReply',id},origin,{});
 f.key(415);
 assert.equal(sent.at(-1).key,'k');
 f.message({type:'probeReply',id},origin,frame.contentWindow);
 f.key(415);
 assert.equal(sent.at(-1).action,'toggleVideo');
 assert.equal(frame.style.pointerEvents,'');
 assert.equal(sent.filter(data=>data.as==='as-watch').length,4);
});

test('one Back from the remote, player and hardware stays open until the next press',t=>{
 let now=1000;t.mock.method(Date,'now',()=>now);
 const f=fixture(),frame=new f.El('iframe');
 frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/83';frame.contentWindow={postMessage(){}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 const back={keyCode:10009,preventDefault(){},stopImmediatePropagation(){}};
 f.events.keydown(back);
 assert.ok(barButtons(f).length);
 now+=30;f.events.keydown(back);
 assert.ok(barButtons(f).length,'duplicate keydown closed menu');
 f.events.keyup(back);
 now+=30;f.message({type:'key',code:10009},'https://play.saturncdn.net',frame.contentWindow);
 assert.ok(barButtons(f).length,'player echo closed menu');
 now+=260;f.docEvents.tizenhwkey({...back,keyName:'back'});
 assert.ok(barButtons(f).length,'delayed hardware echo closed menu');
 now+=350;f.key(10009);assert.equal(barButtons(f).length,0);
});
test('a late Play confirmation cannot dismiss a newly opened menu',()=>{
 const f=fixture(undefined,false,{path:'/anime/a/ep-83'}),frame=new f.El('iframe'),sent=[];
 frame.id='watch-iframe';frame.src='https://play.saturncdn.net/embed/83';frame.contentWindow={postMessage(d){sent.push(d);}};
 f.doc.querySelector=s=>s==='iframe#watch-iframe'?frame:null;
 f.key(415);const {playId}=sent.at(-1);
 f.key(10009);
 f.message({type:'playResult',success:true,playId},'https://play.saturncdn.net',frame.contentWindow);
 assert.ok(barButtons(f).length);
});
test('a second tap before the next animation frame starts at fine speed',t=>{
 let now=1000;t.mock.method(Date,'now',()=>now);
 const f=fixture(),frames=new Map();let id=0;
 f.doc.elementFromPoint=()=>null;
 f.win.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
 f.win.cancelAnimationFrame=i=>frames.delete(i);
 function step(){now+=16;const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn(now));}
 const x=()=>parseFloat(f.doc.body.children.find(e=>e.id==='saturn-pointer').style.transform.split('(')[1]);
 for(let i=0;i<60;i++){if(i%6===0)f.key(39);step();}
 f.events.keyup({keyCode:39,preventDefault(){},stopImmediatePropagation(){}});
 const start=x();f.key(37);step();step();
 assert.equal(x(),start-4);
});
test('a late local play promise preserves a reopened menu',async()=>{
 const f=fixture(undefined,false,{path:'/anime/a/ep-83'});
 let resolve;
 const video={paused:true,play(){return new Promise(done=>{resolve=done;});}};
 f.doc.querySelector=s=>s==='video'?video:null;
 f.api.actions.main();f.api.actions.toggleVideo();
 f.api.actions.close();f.key(10009);
 const button=barButtons(f)[0];
 resolve();await Promise.resolve();
 assert.ok(button);assert.equal(barButtons(f)[0],button);
});
test('hardware-only duplicate and held Back do not toggle the menu',t=>{
 let now=1000;t.mock.method(Date,'now',()=>now);
 const f=fixture(),hardware={keyName:'back',preventDefault(){},stopImmediatePropagation(){}};
 f.docEvents.tizenhwkey(hardware);
 now+=225;f.docEvents.tizenhwkey(hardware);
 assert.ok(barButtons(f).length);
 now+=500;f.events.keydown({...hardware,keyCode:10009,repeat:true});
 assert.ok(barButtons(f).length);
 now+=250;f.docEvents.tizenhwkey(hardware);
 assert.equal(barButtons(f).length,0);
});
