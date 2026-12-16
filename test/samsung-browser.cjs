// Uses the local browser fixture and a dedicated Chrome profile with DevTools enabled.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

const origin = 'http://127.0.0.1:8766';
const debuggerUrl = 'http://127.0.0.1:9266';
const userAgent = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.146 TV Safari/537.36';

async function main() {
  const manifest = require('../package.json');
  assert.equal(manifest.evaluateScriptOnDocumentStart, false, 'Il launcher deve aprire direttamente il sito');
  const tabs = await (await fetch(debuggerUrl + '/json/list')).json();
  const tab = tabs.find(item => item.type === 'page' && (item.url === 'about:blank' || item.url.startsWith(origin + '/')));
  assert.ok(tab, 'Apri about:blank nel profilo Chrome dedicato al banco');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  try {
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, {once:true});
      socket.addEventListener('error', reject, {once:true});
    });
    await runSamsungChecks(socket,manifest.version);
  } finally {
    socket.close();
  }
}

async function runSamsungChecks(socket, version) {
  let nextId = 0;
  const pending = new Map();
  const contexts = new Map();
  socket.addEventListener('message', ({data}) => {
    const message = JSON.parse(data);
    if(message.method==='Runtime.executionContextCreated'){
      const {id,auxData}=message.params.context;
      if(auxData?.isDefault)contexts.set(auxData.frameId,id);
    }
    const callback = pending.get(message.id);
    if (callback) {
      pending.delete(message.id);
      callback(message);
    }
  });
  function command(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Timeout CDP ' + method));
      }, 10000);
      pending.set(id, response => {
        clearTimeout(timer);
        if (response.error) reject(new Error(response.error.message));
        else resolve(response.result);
      });
      socket.send(JSON.stringify({id, method, params}));
    });
  }
  let contextId;
  async function evaluate(expression) {
    const data = await command('Runtime.evaluate', {expression, contextId, returnByValue:true, awaitPromise:true});
    if (data.exceptionDetails) throw new Error(data.exceptionDetails.exception?.description || data.exceptionDetails.text);
    return data.result.value;
  }
  async function waitFor(expression) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error('Condizione non raggiunta: ' + expression);
  }
  async function remoteKey(code, key) {
    await command('Input.dispatchKeyEvent', {type:'keyDown', key, windowsVirtualKeyCode:code});
    await command('Input.dispatchKeyEvent', {type:'keyUp', key, windowsVirtualKeyCode:code});
  }
  async function checkResults(pathname, minimum) {
    const url = origin + pathname + '?samsung=' + Date.now();
    await command('Page.navigate', {url});
    await waitFor(`location.href === ${JSON.stringify(url)} && document.querySelectorAll('#results li').length >= ${minimum}`);
    const results = await evaluate("Array.from(document.querySelectorAll('#results li'), item => item.textContent)");
    assert.ok(results.every(item => item.startsWith('PASS')), results.join('\n'));
    return results.length;
  }

  await command('Page.enable');
  await command('Runtime.enable');
  await command('Emulation.setDeviceMetricsOverride', {width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  await command('Network.setUserAgentOverride', {userAgent});
  await command('Page.addScriptToEvaluateOnNewDocument',{source:
    "Object.defineProperty(window,'navigation',{value:undefined,configurable:true});"});
  const source = await fs.readFile(path.join(__dirname, '.browser/saturn-bridge-test.js'), 'utf8');
  // Standard TizenBrew launch can inject after loading, including on a cold CDN cache.
  await command('Page.navigate',{url:origin+'/redirect-blank.html'});
  await waitFor("location.pathname==='/redirect-blank.html' && document.readyState==='complete'");
  await evaluate("window.fetch=()=>Promise.reject(new Error('offline')); void 0");
  await evaluate(source);
  await remoteKey(406,'ColorF3Blue');
  await waitFor("document.activeElement?.dataset.saturnAction==='adShortcut'");
  assert.equal(await evaluate('window.__saturnTV.version'),version);
  console.log('Avvio diretto · modulo caricato a pagina pronta, barra raggiungibile con Blu');
  // Also exercise early injection when TizenBrew already has the source in memory.
  assert.equal(await evaluate(`(() => {
    const meta=document.createElement('meta');
    meta.httpEquiv='refresh';
    meta.content='60;url=https://unknown-banner.invalid/';
    document.head.appendChild(meta);
    return !meta.isConnected;
  })()`),true);
  const injection = await command('Page.addScriptToEvaluateOnNewDocument', {source:`
    if (window === window.top && location.origin === '${origin}') {
      window.fixtureDocumentStart = !document.head && !document.body;
      if (location.pathname.startsWith('/anime/recovery/')) {
        localStorage.setItem('saturn-ad-domains-v1', JSON.stringify(['fixture-ads.net']));
        localStorage.removeItem('saturn-ad-domains-v1-checked');
        window.fetch = () => Promise.reject(new TypeError('GitHub offline nel banco'));
        window.addEventListener('message', event => {
          if (event.origin === 'http://localhost:8766' &&
              event.source === document.getElementById('watch-iframe')?.contentWindow &&
              typeof event.data?.fixtureFullscreen === 'boolean') window.fixtureFullscreen = event.data.fixtureFullscreen;
        });
      }
      if (location.pathname.startsWith('/anime/easylist/')) {
        localStorage.removeItem('saturn-easylist-v1');
        localStorage.removeItem('saturn-easylist-v1-check');
        localStorage.removeItem('saturn-easylist-italy-v1');
        localStorage.removeItem('saturn-easylist-italy-v1-check');
        const header = '[Adblock Plus 2.0]\\n! Version: 202612030001\\n';
        const globalRules = [
          'animesaturn.net##.fixture-sponsor', 'animesaturn.net##.fixture-exception',
          '||fixture-collector.net^$xmlhttprequest'
        ];
        const localRules = [
          'animesaturn.net#@#.fixture-exception',
          '@@||fixture-collector.net/info|$xmlhttprequest'
        ];
        window.fetch = url => Promise.resolve(new Response(
          url === 'https://easylist.to/easylist/easylist.txt' ? header + globalRules.join('\\n') :
          url === 'https://easylist-downloads.adblockplus.org/easylistitaly.txt' ? header + localRules.join('\\n') : 'ok'
        ));
      }
      ${source}
    }
  `});
  try {
    const episode = '/anime/recovery/ep-71/';
    for (let attempt = 1; attempt <= 3; attempt++) {
      const checks = await checkResults(episode, 12);
      assert.deepEqual(await evaluate('({documentStart:window.fixtureDocumentStart,width:innerWidth,height:innerHeight,userAgent:navigator.userAgent})'),
        {documentStart:true,width:1920,height:1080,userAgent});
      console.log(`Recupero Samsung ${attempt}/3 · ${checks} controlli superati`);
    }

    await command('Input.dispatchMouseEvent',{type:'mousePressed',x:100,y:100,button:'left',clickCount:1});
    await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:100,y:100,button:'left',clickCount:1});
    await waitFor('window.fixtureFullscreen === true');
    await remoteKey(10009, 'BrowserBack');
    await waitFor('window.fixtureFullscreen === false');
    await remoteKey(406, 'ColorF3Blue');
    await waitFor("document.activeElement?.dataset.saturnAction === 'adShortcut'");
    await evaluate("document.querySelector('[data-saturn-action=nextEpisode]').focus()");
    await remoteKey(13, 'Enter');
    await waitFor(`document.getElementById('saturn-episode-host')?.contentWindow?.location.pathname === '/anime/recovery/ep-72/'`);
    assert.equal(await evaluate(`(() => {
      const host=document.getElementById('saturn-episode-host');
      return host.hasAttribute('sandbox') && !/allow-popups|allow-top-navigation/.test(host.sandbox.value);
    })()`),true);
    // Evaluate in the episode's own realm so postMessage has the correct sender.
    const tree=await command('Page.getFrameTree');
    const episodeFrame=tree.frameTree.childFrames.find(item=>item.frame.url===origin+'/anime/recovery/ep-72/');
    contextId=contexts.get(episodeFrame.frame.id);
    assert.ok(contextId);
    await waitFor(`window.__saturnTV?.version === ${JSON.stringify(version)}`);
    await waitFor('window.fixturePopupBlocked === true');
    console.log('Telecomando Samsung · Indietro da fullscreen, Blu, OK e puntata successiva');

    await waitFor("document.readyState === 'complete'");
    // Start in the player, then simulate echoes in both the host and the episode.
    await evaluate("document.getElementById('watch-iframe').focus()");
    await remoteKey(10009,'BrowserBack');
    await waitFor("!!document.getElementById('saturn-toolbar')");
    await evaluate(`parent.dispatchEvent(new KeyboardEvent('keydown',{keyCode:10009,bubbles:true,cancelable:true}))`);
    await delay(320);
    await evaluate(`document.dispatchEvent(Object.assign(new Event('tizenhwkey',{cancelable:true}),{keyName:'back'}))`);
    await delay(650);
    assert.equal(await evaluate("!!document.getElementById('saturn-toolbar')"),true);
    await remoteKey(10009,'BrowserBack');
    await waitFor("!document.getElementById('saturn-toolbar')");
    console.log('Indietro · menu stabile dopo segnali da lettore, pagina e Tizen, seconda pressione chiude');
    assert.equal(await evaluate(`(() => {
      const trap = document.createElement('div');
      trap.className = 'delayed-cover';
      trap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;opacity:0';
      document.body.appendChild(trap);
      window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}));
      return !trap.isConnected && !!document.querySelector('#watch-iframe');
    })()`), true);
    await evaluate(`(() => {
      const layer = document.createElement('div');
      layer.id = 'delayed-ad';
      layer.style.cssText = 'display:none;position:fixed;inset:0;z-index:2147483647';
      layer.innerHTML = '<iframe style="width:100%;height:100%" srcdoc="banner"></iframe>';
      document.body.appendChild(layer);
      requestAnimationFrame(() => { layer.style.display = 'block'; });
    })()`);
    await waitFor("!document.getElementById('delayed-ad')");
    await remoteKey(406, 'ColorF3Blue');
    await waitFor("document.activeElement?.dataset.saturnAction === 'adShortcut'");
    console.log('Ripresa · copertura trasparente, iframe tardivo e telecomando');

    assert.equal(await evaluate("typeof window.navigation"),'undefined');
    await remoteKey(10009,'BrowserBack');
    await evaluate(`(() => {
      const frame=document.getElementById('watch-iframe');
      frame.focus();
      window.addEventListener('message',e=>{
        if(e.source===frame.contentWindow && e.data?.fixtureStalled)window.fixtureStalled=true;
      });
      frame.contentWindow.postMessage({fixtureStall:true},'http://localhost:8766');
    })()`);
    await waitFor('window.fixtureStalled && document.activeElement.id==="watch-iframe"');
    await remoteKey(406,'ColorF3Blue');
    await remoteKey(10009,'BrowserBack');
    await waitFor("document.activeElement?.dataset.saturnAction==='retryPlayer'");
    await remoteKey(13,'Enter');
    await waitFor("!document.getElementById('saturn-toolbar')");
    await evaluate(`(() => {
      const layer=document.createElement('div');
      layer.id='small-frame-takeover';
      layer.style.cssText='position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;background:white';
      layer.innerHTML='<iframe srcdoc="annuncio"></iframe>';
      document.body.appendChild(layer);
      layer.firstChild.focus();
    })()`);
    await waitFor("document.getElementById('small-frame-takeover').style.display==='none' && document.activeElement?.dataset.saturnAction==='adShortcut'");
    console.log('Samsung senza Navigation API · tasti assorbiti, recupero automatico e annuncio con iframe piccolo');

    contextId=undefined;
    const suite = [
      ['/anime/easylist/ep-73/',9],
      ['/anime/test/ep-71/',6],
      ['/bridge.html',7],
      ['/',20]
    ];
    for (const [pathname, minimum] of suite) {
      const checks = await checkResults(pathname, minimum);
      console.log(`${pathname} · ${checks} controlli superati`);
    }
  } finally {
    await command('Page.removeScriptToEvaluateOnNewDocument', {identifier:injection.identifier});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
