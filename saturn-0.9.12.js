/* Saturn TV 0.9.21 — player del sito (Vidstack/JW) · protezione, sigla e puntata successiva */
(function saturnModule(root){
  'use strict';
  var version='0.9.21';
  var adHosts=['subsignsodaic.com','doubleclick.net','googlesyndication.com','adsterra.com','popads.net','popcash.net','073m.com','a-ads.com','wingsmob.com','sowve.com','chagnougroalry.net','acscdn.com','viowrel.com','aqle3.com','sootoarathus.net'];
  var rulesUrl = 'https://raw.githubusercontent.com/Mattia-testlab/saturn-tv/main/ad-domains.json';
  var rulesKey = 'saturn-ad-domains-v1';
  var homeUrl = 'https://www.animesaturn.net/';
  var playerOrigin = 'https://play.saturncdn.net';
  var playerCdns = ['https://cdn.jwplayer.com', 'https://ssl.p.jwpcdn.com'];
  var captchaOrigins = [
    'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/',
    'https://www.recaptcha.net/recaptcha/', 'https://challenges.cloudflare.com'
  ];
  var easyListSources = [
    {key:'saturn-easylist-v1', name:'EasyList', url:'https://easylist.to/easylist/easylist.txt'},
    {key:'saturn-easylist-italy-v1', name:'EasyList Italy', url:'https://easylist-downloads.adblockplus.org/easylistitaly.txt'}
  ];
  var feedByteLimit = 6 * 1024 * 1024;
  var snapshotCharLimit = 2200000;
  var supportedTypes = ['script', 'subdocument', 'xmlhttprequest', 'popup'];
  var filterContexts = ['animesaturn.net', 'www.animesaturn.net', 'play.saturncdn.net'];
  function domainMatches(host, domain) {
    return host === domain || host.slice(-domain.length - 1) === '.' + domain;
  }
  function hostBlocked(host, extraDomains) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    function matches(domain) { return domainMatches(host, domain); }
    return adHosts.some(matches) || (extraDomains || []).some(matches);
  }
  function publicDomain(host) {
    return host.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(host) &&
      !/\.(?:local|localhost|lan|home|internal|test|example|invalid)$/.test(host);
  }
  function validateDomains(domains) {
    if (!Array.isArray(domains) || domains.length > 250) return null;
    var protectedDomains = ['animesaturn.net', 'saturncdn.net', 'githubusercontent.com', 'github.com', 'jsdelivr.net',
      'cdn.jwplayer.com', 'ssl.p.jwpcdn.com', 'www.google.com', 'www.gstatic.com', 'www.recaptcha.net', 'challenges.cloudflare.com'];
    var result = [];
    for (var i = 0; i < domains.length; i++) {
      if (typeof domains[i] !== 'string') return null;
      var domain = domains[i].trim().toLowerCase().replace(/\.$/, '');
      if (!publicDomain(domain) || protectedDomains.some(function(protectedDomain) {
        return domainMatches(domain, protectedDomain) || domainMatches(protectedDomain, domain);
      })) return null;
      if (result.indexOf(domain) === -1) result.push(domain);
    }
    return result;
  }
  function siteHost(host){return /^(www\.)?animesaturn\.net$/.test(String(host).toLowerCase());}
  function filterScope(value, separator) {
    if (!value) return null;
    var listed = value.toLowerCase().split(separator);
    if (!listed.every(function(name){return publicDomain(name.replace(/^~/,''));})) return false;
    var include = listed.filter(function(name){return name.charAt(0)!=='~';});
    var exclude = listed.filter(function(name){return name.charAt(0)==='~';}).map(function(name){return name.slice(1);});
    return {include:include, exclude:exclude};
  }
  function scopeMatches(scope, host) {
    if (!scope) return true;
    function matches(name){return domainMatches(host,name);}
    return (!scope.include.length || scope.include.some(matches)) && !scope.exclude.some(matches);
  }
  function parseEasyRule(line) {
    if (typeof line!=='string' || line.length>512) return null;
    var cosmetic = /^([^#]+)(#@#|##)(.+)$/.exec(line);
    if (cosmetic) {
      var scope = filterScope(cosmetic[1],',');
      var selector = cosmetic[3];
      // Permit simple compound selectors, with neither pseudo-classes nor executable snippets.
      if (!scope || !scope.include.length ||
          !/^(?:[a-z][\w-]*)?(?:(?:[.#][a-z_][\w-]*)|(?:\[data-[\w-]+(?:=(?:"[\w-]+"|'[\w-]+'|[\w-]+))?\]))+$/i.test(selector)) return null;
      return {scope:scope, selector:selector, exception:cosmetic[2]==='#@#'};
    }
    var match = /^(@@)?\|\|([a-z0-9.-]+)(\^|\/[\w%/?.&=+,:;@~-]*(?:[\^|])?)(?:\$([^$]+))?$/i.exec(line);
    if (!match || !publicDomain(match[2].toLowerCase())) return null;
    var path = match[3]==='^' ? '' : match[3];
    var rule = {domain:match[2].toLowerCase(), path:path.replace(/[\^|]$/,'').toLowerCase(),
      end:path.slice(-1), types:[], scope:null, party:null, exception:!!match[1]};
    if (!match[4]) return rule;
    var options = match[4].toLowerCase().split(',');
    for (var i=0;i<options.length;i++) {
      var option=options[i];
      if (supportedTypes.indexOf(option)!==-1) rule.types.push(option);
      else if (option==='third-party' || option==='~third-party') {
        if (rule.party!==null) return null;
        rule.party=option==='third-party';
      } else if (option.indexOf('domain=')===0) {
        if (rule.scope) return null;
        rule.scope=filterScope(option.slice(7),'|');
        if (!rule.scope) return null;
      } else return null;
    }
    return rule;
  }
  // Unqualified domain rules all have identical matching semantics. Share their
  // bucket until a second rule for the same host requires a private copy.
  var plainDomainBucket=[{path:'',types:[],scope:null,party:null,exception:false}];
  function compileEasyRules(lines, fromFeed) {
    if (!Array.isArray(lines) || lines.length>150000) return null;
    var retained=[], network=Object.create(null), cosmetic=[];
    var used=0;
    for (var i=0;i<lines.length;i++) {
      var line=lines[i];
      if(typeof line==='string' && line.length<=256 && line.slice(0,2)==='||' && line.slice(-1)==='^'){
        var domain=line.slice(2,-1).toLowerCase();
        if(publicDomain(domain) && !network[domain]){
          used+=line.length+6;
          if(used>snapshotCharLimit)return null;
          retained.push(line);
          network[domain]=plainDomainBucket;
          continue;
        }
      }
      var rule=parseEasyRule(line);
      if (!rule || (rule.scope&&!filterContexts.some(function(host){return scopeMatches(rule.scope,host);}))) {
        if (!rule && !fromFeed) return null;
        continue;
      }
      used+=line.length+6;
      if (used>snapshotCharLimit) return null;
      retained.push(line);
      if (rule.selector) cosmetic.push(rule);
      else {
        if (!network[rule.domain]) network[rule.domain]=[];
        if(network[rule.domain]===plainDomainBucket)network[rule.domain]=plainDomainBucket.slice();
        network[rule.domain].push(rule);
      }
    }
    if (!retained.length) return null;
    return {lines:retained, network:network, cosmetic:cosmetic};
  }
  function compileEasySnapshot(snapshot) {
    if (!snapshot || typeof snapshot.updatedAt!=='number' || !isFinite(snapshot.updatedAt) || snapshot.updatedAt<=0) return null;
    var compiled=compileEasyRules(snapshot.lines,false);
    if (!compiled) return null;
    compiled.updatedAt=snapshot.updatedAt;
    return compiled;
  }
  function easyNetworkMatch(rule, url, type, host, thirdParty) {
    if (rule.types.length && rule.types.indexOf(type)===-1) return false;
    if (!rule.types.length && type==='popup') return false;
    if (rule.party!==null && rule.party!==thirdParty) return false;
    if (!scopeMatches(rule.scope,host)) return false;
    if (!rule.path) return true;
    var path=url.pathname.toLowerCase();
    var resource=path+url.search.toLowerCase();
    if (rule.end==='|') return resource===rule.path;
    if (resource.indexOf(rule.path)!==0) return false;
    return rule.end!=='^' || !/[\w.%~-]/.test(resource.charAt(rule.path.length));
  }
  function easyResourceBlocked(snapshots, url, type, host) {
    if (!snapshots.some(Boolean) || (url.protocol!=='http:' && url.protocol!=='https:')) return false;
    var target=url.hostname.toLowerCase().replace(/\.$/,'');
    if (!publicDomain(target)) return false;
    if (captchaOrigins.some(function(source){return sourceMatches(url,source);})) return false;
    if (target==='easylist.to'||target==='easylist-downloads.adblockplus.org') return false;
    var official=domainMatches(target,'animesaturn.net') || domainMatches(target,'saturncdn.net') ||
      playerCdns.some(function(source){return domainMatches(target,source.slice(8));});
    if (official && type!=='script') return false;
    if (type==='xmlhttprequest' && /\.(?:m3u8?|mpd|m4[asv]|mp4|mov|ts|aac|mp3|webm|vtt|srt|key)$/i.test(url.pathname)) return false;
    var thirdParty=!domainMatches(target, siteHost(host) ? 'animesaturn.net' : 'saturncdn.net');
    var block=false, exception=false;
    for (var domain=target; domain.indexOf('.')!==-1; domain=domain.slice(domain.indexOf('.')+1)) {
      snapshots.forEach(function(snapshot){
        if (!snapshot || !snapshot.network[domain]) return;
        snapshot.network[domain].forEach(function(rule){
          if (!easyNetworkMatch(rule,url,type,host,thirdParty)) return;
          if (rule.exception) exception=true;
          else if (!official || ((domain===target || (domain==='animesaturn.net' && siteHost(target))) &&
              rule.path && (rule.end==='|' || rule.end==='^') &&
              rule.types.indexOf('script')!==-1 && rule.scope && rule.scope.include.length)) block=true;
        });
      });
    }
    return block&&!exception;
  }
  function readEasyFeed(win, response) {
    var length=response.headers&&Number(response.headers.get('content-length'));
    if (!response.ok || length>feedByteLimit) throw new Error('Feed non disponibile');
    if (!response.body || !response.body.getReader || !win.TextDecoder) {
      return response.text().then(function(text){
        if (typeof text!=='string' || text.length>feedByteLimit) throw new Error('Feed troppo grande');
        return text;
      });
    }
    var reader=response.body.getReader(), size=0, chunks=[];
    var decoder=new win.TextDecoder('utf-8',{fatal:true});
    function read() {
      return reader.read().then(function(part){
        if (part.done) return chunks.join('')+decoder.decode();
        size+=part.value.byteLength;
        if (size>feedByteLimit) {
          reader.cancel().catch(function(){});
          throw new Error('Feed troppo grande');
        }
        chunks.push(decoder.decode(part.value,{stream:true}));
        return read();
      });
    }
    return read();
  }
  function installRecovery(win) {
    var button, returning=false;
    var memoryKey = 'saturn-dismissed-redirect';
    function returnToSite() {
      if(returning)return;
      returning=true;
      try { win.localStorage.setItem(memoryKey, '1'); } catch (e) {}
      var destination = homeUrl;
      try {
        var from = new win.URL(win.document.referrer);
        if (from.origin === new win.URL(homeUrl).origin && /^\/(?:anime|episode)\/[^/]+\/ep-\d+\/?$/.test(from.pathname)) destination = from.href;
      } catch (e) {}
      win.location.replace(destination);
    }
    try {
      if (win.localStorage.getItem(memoryKey) === '1') {
        win.location.replace(homeUrl);
        return {version:version, recovery:true};
      }
    } catch (e) {}
    win.document.addEventListener('tizenhwkey', function(event) {
      if (event.keyName === 'back') {
        event.preventDefault();
        event.stopImmediatePropagation();
        returnToSite();
      }
    }, true);
    function mount() {
      if (button || !win.document.body) return;
      button = win.document.createElement('button');
      button.id = 'saturn-recovery';
      button.textContent = 'Torna a Saturn TV · Indietro, Blu o OK';
      button.style.cssText = 'position:fixed;top:20px;left:20px;z-index:2147483647;padding:20px;background:#101820;color:white;border:3px solid #8cdeff;font:24px sans-serif';
      button.addEventListener('click', returnToSite);
      win.document.body.appendChild(button);
      button.focus();
    }
    win.addEventListener('keydown', function(event) {
      var back = event.keyCode === 10009 || event.keyCode === 27 || event.keyCode === 406 ||
        /^(Escape|Back|BrowserBack|XF86Back|ColorF3Blue)$/.test(event.key);
      var enter = event.keyCode === 13 || event.key === 'Enter';
      if (!back && !(enter && button && win.document.activeElement === button)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) returnToSite();
    }, true);
    win.document.addEventListener('DOMContentLoaded', mount);
    // A redirect can put keyboard focus inside its own cross-origin ad frame.
    function escapeTrappedRedirect(){
      var active=win.document.activeElement;
      if(active && active.tagName==='IFRAME')returnToSite();
    }
    win.addEventListener('blur',function(){win.setTimeout(escapeTrappedRedirect,0);});
    escapeTrappedRedirect();
    try{
      var referrer=new win.URL(win.document.referrer);
      if(siteHost(referrer.hostname) || referrer.origin===playerOrigin)win.setTimeout(returnToSite,2000);
    }catch(e){}
    var recovery = {version:version, recovery:true};
    win.__saturnTV = recovery;
    mount();
    return recovery;
  }
  function sourceMatches(url, source) {
    return url.origin === source || (source.slice(-1) === '/' && url.href.indexOf(source) === 0);
  }
  function installPageShield(win) {
    var doc = win.document;
    var observer;
    function mount() {
      if (!doc.head) return;
      var policy = doc.createElement('meta');
      policy.id = 'saturn-episode-policy';
      policy.setAttribute('http-equiv', 'Content-Security-Policy');
      policy.setAttribute('content', [
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' " + [playerOrigin].concat(playerCdns,captchaOrigins).join(' '),
        "frame-src 'self' " + [playerOrigin].concat(captchaOrigins).join(' '),
        "worker-src 'self' blob:",
        "base-uri 'self'",
        "form-action 'self'"
      ].join('; '));
      doc.head.insertBefore(policy, doc.head.firstChild);
      if (observer) observer.disconnect();
    }
    if (doc.head) mount();
    else if (win.MutationObserver) {
      observer = new win.MutationObserver(mount);
      observer.observe(doc, {childList:true,subtree:true});
    }
  }
  function install(win){
    var host = win.location.hostname.toLowerCase();
    if(!siteHost(host)&&host!=='play.saturncdn.net'){
      if (win !== win.top || !win.document || !publicDomain(host) || !/^https?:\/\//.test(win.location.href)) return null;
      return win.__saturnTV || installRecovery(win);
    }
    if(win.__saturnTV)return win.__saturnTV;
    var doc=win.document,top=win===win.top,player=host==='play.saturncdn.net';
    var episodeHost=null;
    // The same-origin episode document owns the remote, even when it is
    // running in our popup-restricted frame. The CDN player remains a child.
    if(!top && siteHost(host)){
      try{top=!!(win.frameElement && win.frameElement.id==='saturn-episode-host' &&
          win.parent===win.top && win.parent.__saturnTV);}catch(e){}
    }
    var pageUrl = new win.URL(win.location.href);
    var api={version:version,enabled:true,popups:0,easyListPopups:0,resources:0};win.__saturnTV=api;
    try{api.enabled=win.sessionStorage.getItem('saturn-disabled')!=='1';}catch(e){}
    var episodePage = top && siteHost(host) && /^\/(?:anime|episode)\/[^/]+\/ep-\d+\/?$/.test(pageUrl.pathname);
    if ((top || player) && api.enabled) installPageShield(win);
    try{if(siteHost(host)&&win.localStorage.getItem('watch:player')!=='vidstack')win.localStorage.setItem('watch:player','vidstack');}catch(e){}
    function easyBlocked(url,type){
      if(!api.enabled || !type || !url) return false;
      try{return easyResourceBlocked(easySnapshots,new win.URL(String(url),win.location.href),type,host);}catch(e){return false;}
    }
    function blocked(url,type){try{return api.enabled&&(hostBlocked(new win.URL(String(url),win.location.href).hostname,extraDomains)||easyBlocked(url,type));}catch(e){return false;}}
    function allowed(url){try{var u=new win.URL(url,win.location.href);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&(siteHost(u.hostname)||(player&&u.hostname===host));}catch(e){return false;}}
    function externalDestination(value){
      try{
        var url=new win.URL(value,win.location.href);
        return url.origin!==pageUrl.origin && !allowed(url.href);
      }catch(e){return true;}
    }
    function externalRefresh(el){
      if(!el || el.tagName!=='META' || !/^refresh$/i.test(el.getAttribute('http-equiv')||''))return false;
      var match=(el.getAttribute('content')||'').match(/^[^;,]*[;,]\s*(?:url\s*=\s*)?['"]?(.+?)['"]?\s*$/i);
      return !!match && externalDestination(match[1]);
    }
    // Older Tizen engines rely on the DOM guards and the recovery page.
    if(top && win.navigation && win.navigation.addEventListener){
      win.navigation.addEventListener('navigate',function(event){
        if(!api.enabled || !event.cancelable || event.navigationType==='traverse' ||
           !event.destination || !externalDestination(event.destination.url))return;
        event.preventDefault();
        recordPopup(event.destination.url,true);
      });
    }
    function own(el){for(;el&&el!==doc;el=el.parentNode)if(/^saturn-/.test(el.id||''))return true;return false;}
    var open=win.open;
    function recordPopup(url, isPopup) {
      api.popups++;
      if(isPopup&&easyBlocked(url,'popup')) api.easyListPopups++;
    }
    try{Object.defineProperty(win,'open',{configurable:true,get:function(){return function(){if(!api.enabled)return open.apply(win,arguments);recordPopup(arguments[0],true);return null;};},set:function(){}});}catch(e){}
    function guard(event){
      if(own(event.target)){
        for(var control=event.target;control&&control!==doc;control=control.parentNode){var action=control.getAttribute&&control.getAttribute('data-saturn-action');if(action&&buttons&&buttons.indexOf(control)!==-1&&typeof api.actions[action]==='function'){
          event.preventDefault();event.stopImmediatePropagation();if(event.type==='click'&&!control.disabled){lastAction[view]=action;api.actions[action]();}return;
        }}return;
      }
      if(!api.enabled)return;
      if(event.type==='click' && guardPlay(event))return;
      if(top&&event.type==='click'&&openEpisodeTarget(event.target,event))return;
      for(var n=event.target;n&&n!==doc;n=n.parentNode){
        if(n.tagName!=='A'&&n.tagName!=='FORM')continue;
        var href=n.getAttribute(n.tagName==='A'?'href':'action')||'',target=String(n.getAttribute('target')||'').toLowerCase();
        var isPopup=event.type==='auxclick'||event.ctrlKey||event.metaKey||event.shiftKey||!!(target&&target!=='_self');
        if((href&&!allowed(href))||blocked(href,isPopup?'popup':null)){event.preventDefault();event.stopImmediatePropagation();recordPopup(href,isPopup);}
        else if(target&&target!=='_self'&&n.setAttribute)n.setAttribute('target','_self');
        return;
      }
    }
    var events=win.addEventListener?win:doc;
    events.addEventListener('click',guard,true);['pointerdown','pointerup','mousedown','mouseup'].forEach(function(type){events.addEventListener(type,function(e){if(own(e.target))guard(e);else if(!guardPlay(e)&&top&&api.enabled)openEpisodeTarget(e.target,e);},true);});doc.addEventListener('submit',guard,true);doc.addEventListener('auxclick',guard,true);
    if(win.HTMLFormElement){var fp=win.HTMLFormElement.prototype,submit=fp.submit;fp.submit=function(){
      var url=this.getAttribute('action')||win.location.href;
      var target=String(this.getAttribute('target')||'').toLowerCase();
      var isPopup=!!(target&&target!=='_self');
      if(api.enabled&&(!allowed(url)||blocked(url,isPopup?'popup':null))){recordPopup(url,isPopup);return;}
      if(api.enabled&&isPopup)this.setAttribute('target','_self');
      return submit.apply(this,arguments);
    };}
    function frameSource(el) {
      if (!el || el.tagName !== 'IFRAME' || el.hasAttribute('srcdoc')) return null;
      var src = el.getAttribute('src') || el.src;
      if (!src) return null;
      try { return new win.URL(src, win.location.href); } catch (e) { return null; }
    }
    function verificationFrame(el) {
      var url = frameSource(el);
      return !!url && captchaOrigins.some(function(source) { return sourceMatches(url, source); });
    }
    function foreignFrame(el) {
      var url = frameSource(el);
      if (!url || url.href === 'about:blank') return false;
      return url.origin !== pageUrl.origin && url.origin !== playerOrigin && !verificationFrame(el);
    }
    function adResource(el) {
      if(!api.enabled || !el)return false;
      if(el.tagName==='META')return externalRefresh(el);
      if(!/^(SCRIPT|IFRAME)$/.test(el.tagName))return false;
      var kind=el.tagName==='SCRIPT'?'script':'subdocument';
      return blocked(el.getAttribute('src') || '',kind) || ((episodePage || player) && foreignFrame(el));
    }
    if(win.Node){['appendChild','insertBefore'].forEach(function(name){var original=win.Node.prototype[name];if(!original)return;win.Node.prototype[name]=function(el){if(adResource(el)){api.resources++;return el;}protectPlayerFrame(el,false);return original.apply(this,arguments);};});}
    var nativeFetch=win.fetch;
    if(nativeFetch)win.fetch=function(input){if(blocked(input&&input.url?input.url:input,'xmlhttprequest')){api.resources++;return win.Promise.reject(new Error('Risorsa pubblicitaria bloccata'));}return nativeFetch.apply(win,arguments);};
    if(win.XMLHttpRequest){var xp=win.XMLHttpRequest.prototype,xopen=xp.open,xsend=xp.send;xp.open=function(method,url){this.__saturnURL=url;return xopen.apply(this,arguments);};xp.send=function(){if(blocked(this.__saturnURL,'xmlhttprequest')){api.resources++;this.abort();return;}return xsend.apply(this,arguments);};}
    var playerSandbox = 'allow-scripts allow-same-origin allow-presentation';
    var originalPlayer = null;
    function protectPlayerFrame(frame, reload) {
      if (!top || !trustedFrame(frame)) return;
      originalPlayer = {frame:frame, page:win.location.href, url:frameSource(frame).href};
      if (!api.enabled) return;
      if(episodePage && win!==win.top && frame.style && frame.__saturnPointer===undefined &&
         !(playerProbe && playerProbe.frame===frame && playerProbe.ready)){
        frame.__saturnPointer=frame.style.pointerEvents||'';
        frame.style.pointerEvents='none';
      }
      var current = frame.getAttribute('sandbox');
      var permissions = frame.hasAttribute('sandbox') ? (current || '').split(/\s+/).filter(function(permission) {
        return permission && !/^(allow-popups(?:-to-escape-sandbox)?|allow-top-navigation(?:-.*)?)$/i.test(permission);
      }).join(' ') : playerSandbox;
      if ((current || '') === permissions && frame.hasAttribute('sandbox')) return;
      frame.setAttribute('sandbox', permissions);
      // Permissions for a document that already loaded change on its next navigation.
      if (reload) frame.setAttribute('src', frame.getAttribute('src') || frame.src);
    }
    function scan(scope){
      if(!scope||!scope.querySelectorAll||own(scope))return;
      var nodes=Array.prototype.slice.call(scope.querySelectorAll('script[src],iframe,meta[http-equiv],[data-ad-unit],#dl-banner-728x90,#dontfoid'));
      if(scope.tagName)nodes.unshift(scope);
      nodes.forEach(function(el){
        if(el.tagName==='IFRAME'){
          if(api.enabled && originalPlayer && originalPlayer.frame===el && originalPlayer.page===win.location.href &&
             (el.hasAttribute('srcdoc') || foreignFrame(el))){
            el.setAttribute('src',originalPlayer.url);
            el.removeAttribute('srcdoc');
            api.resources++;
          }
          protectPlayerFrame(el,true);
          if(api.enabled && el.parentNode && (top || player) && unverifiedCoverFrame(el)){
            var wasFocused = doc.activeElement === el;
            var wrapper = el.parentNode;
            wrapper.removeChild(el);
            scanEmptyClickCovers(wrapper);
            api.resources++;
            if(wasFocused) recoverFrameFocus(el);
            return;
          }
        }
        if(!api.enabled||!el.parentNode||own(el))return;
        var playerClickCover = player && el.id === 'dontfoid' && el.tagName === 'DIV' &&
          el.style && el.style.position === 'fixed' && el.style.zIndex === '2147483647';
        var explicit=playerClickCover||el.hasAttribute&&el.hasAttribute('data-ad-unit')||el.id==='dl-banner-728x90';
        if(!adResource(el)&&!explicit)return;
        if(el.querySelector&&el.querySelector('video,audio,#watch-iframe,#jw-player,media-player'))return;
        el.parentNode.removeChild(el);api.resources++;
      });
      scanEmptyClickCovers(scope);
      scanOverlays(scope);
      scanCosmetics(scope);
    }
    if(win.MutationObserver)new win.MutationObserver(function(records){
      // Merge synchronous changes without postponing ad removal to another frame.
      var changes=new Map();
      records.forEach(function(record){
        if(record.type!=='attributes'){
          Array.prototype.forEach.call(record.addedNodes||[],function(node){
            if(node.nodeType===1 && !own(node))changes.set(node,3);
          });
          return;
        }
        var el=record.target;
        if(own(el))return;
        var name=record.attributeName;
        var full=el.tagName==='META'||name==='src'||name==='srcdoc'||el.tagName==='IFRAME'||(player&&el.id==='dontfoid');
        var level=full?3:(name==='class'||name==='id'?2:1);
        if(level>(changes.get(el)||0))changes.set(el,level);
      });
      changes.forEach(function(level,target){
        if(target.isConnected===false)return;
        if(level===3){scan(target);return;}
        scanEmptyClickCovers(target);
        if(level===2)scanCosmetics(target);
        // A hidden parent can expose an iframe without changing its src.
        if(api.enabled && target.querySelectorAll){
          Array.prototype.forEach.call(target.querySelectorAll('iframe'),function(frame){
            if(unverifiedCoverFrame(frame))scan(frame);
          });
        }
      });
    }).observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['src','srcdoc','sandbox','style','class','id','http-equiv','content']});

    function ensureVidstack(){
      if(!top||!siteHost(host))return;
      var btn=doc.querySelector&&doc.querySelector('button[title*="Cambia player" i],button[x-show="canSwitch"]');
      if(btn){var span=btn.querySelector('span');if(span&&/JW/i.test(span.textContent)&&btn.click)btn.click();}
    }
    doc.addEventListener('DOMContentLoaded',function(){scan(doc);ensureVidstack();ensurePointer();startEasyListRefresh();});
    if(win.setTimeout){win.setTimeout(ensureVidstack,600);win.setTimeout(ensureVidstack,1600);}

    var bar=null,buttons=[],previousFocus=null,pointer=null,cursorX=0,cursorY=0,held={},raf=null,lastTick=0,lastKey=0,motionStarted=0,idle=null,lastMove=0,playerFullscreen=false;
    function focus(el){if(el&&el.focus)try{el.focus({preventScroll:true});}catch(e){el.focus();}}
    function playerFullscreenFrame(){
      var frame=playerFullscreen&&doc.querySelector('iframe#watch-iframe');
      return trustedFrame(frame)&&frame.contentWindow===playerFullscreen?frame:null;
    }
    function fullscreen(){
      var video=doc.querySelector&&doc.querySelector('video');
      var siteFs=!!(doc.querySelector&&doc.querySelector('.jw-flag-fullscreen,media-player[data-fullscreen]'));
      var nativeFs=!!(doc.fullscreenElement||doc.webkitFullscreenElement||doc.webkitCurrentFullScreenElement||(video&&video.webkitDisplayingFullscreen));
      return !!(playerFullscreenFrame()||nativeFs||siteFs);
    }
    function stop(){held={};lastTick=0;motionStarted=0;if(raf!==null&&win.cancelAnimationFrame){win.cancelAnimationFrame(raf);raf=null;}}
    function ensurePointer(){
      if(!top||episodeHost||!doc.body||!win.innerWidth)return false;
      if(!pointer){cursorX=Math.round(win.innerWidth/2);cursorY=Math.round(win.innerHeight/2);pointer=doc.createElement('div');pointer.id='saturn-pointer';pointer.setAttribute('aria-hidden','true');pointer.innerHTML='<svg width="28" height="34" viewBox="0 0 28 34" xmlns="http://www.w3.org/2000/svg"><path d="M2 2V28L9 21L15 32L21 29L15 18H26Z" fill="white" stroke="#101820" stroke-width="2"/></svg>';pointer.style.cssText='position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;will-change:transform';doc.body.appendChild(pointer);}
      pointer.style.transform='translate3d('+cursorX+'px,'+cursorY+'px,0)';pointer.style.display=bar||fullscreen()?'none':'block';return true;
    }
    function wake(){if(!ensurePointer())return;if(pointer&&!bar)pointer.style.display=fullscreen()?'none':'block';if(idle&&win.clearTimeout)win.clearTimeout(idle);idle=win.setTimeout(function(){if(pointer&&!bar)pointer.style.display='none';},3500);}
    var view='main',lastAction={},message=null,hiddenOverlays=[],autoOverlay=true,selectedFavorite=null,removedFavorite=null,undoInFrame=false;
    function readJSON(key,fallback){try{var raw=win.localStorage.getItem(key);if(raw===null)return fallback;var val=JSON.parse(raw);return val!==null&&val!==undefined?val:fallback;}catch(e){return fallback;}}
    function writeJSON(key,value){try{win.localStorage.setItem(key,JSON.stringify(value));return true;}catch(e){report('Memoria non disponibile.');return false;}}
    var extraDomains = validateDomains(readJSON(rulesKey, [])) || [];
    var easySnapshots=easyListSources.map(function(source){return compileEasySnapshot(readJSON(source.key,null));});
    var easyChecks=easyListSources.map(function(source){return readJSON(source.key+'-check',{})||{};});
    var easyPending=[], easyMemoryOnly=[], easySelectors='';
    function updateEasySelectors() {
      var hidden=Object.create(null), allowed=Object.create(null);
      easySnapshots.forEach(function(snapshot){
        if (!snapshot) return;
        snapshot.cosmetic.forEach(function(rule){
          if (scopeMatches(rule.scope,host)) (rule.exception?allowed:hidden)[rule.selector]=true;
        });
      });
      easySelectors=Object.keys(hidden).filter(function(selector){return !allowed[selector];}).join(',');
    }
    function saveEasySnapshot(index, snapshot) {
      easySnapshots[index]=snapshot;
      var payload={updatedAt:snapshot.updatedAt,lines:snapshot.lines};
      try{
        win.localStorage.setItem(easyListSources[index].key,JSON.stringify(payload));
        easyMemoryOnly[index]=false;
      }catch(e){easyMemoryOnly[index]=true;}
      updateEasySelectors();
      scan(doc);
    }
    function syncEasyLists(versions) {
      easySnapshots.forEach(function(snapshot,index){
        if (!snapshot || (versions&&versions[index]===snapshot.updatedAt)) return;
        sendPlayer({saturnTV:1,type:'easyList',index:index,
          snapshot:{updatedAt:snapshot.updatedAt,lines:snapshot.lines}});
      });
    }
    function startEasyListRefresh() {
      if (!top || !siteHost(host) || !api.enabled || !nativeFetch) return;
      // Fetch one feed at a time to keep memory use low on the TV.
      if (easyPending.some(Boolean)) return;
      var now=Date.now();
      var index=easyListSources.findIndex(function(source,i){
        var check=easyChecks[i];
        var delay=check.failed?3600000:86400000;
        return !(typeof check.at==='number' && now>=check.at && now-check.at<delay);
      });
      if (index===-1) return;
      easyPending[index]=true;
      var source=easyListSources[index], failed=true;
      var options={credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
      var controller=win.AbortController&&new win.AbortController();
      var timeout;
      if (controller) {
        options.signal=controller.signal;
        timeout=win.setTimeout(function(){controller.abort();},15000);
      }
      win.Promise.resolve().then(function(){return nativeFetch.call(win,source.url,options);})
        .then(function(response){return readEasyFeed(win,response);})
        .then(function(text){
          if (!/^\uFEFF?\[Adblock Plus [\d.]+\]\r?\n/i.test(text) || !/^! Version:\s*\d+/mi.test(text)) return;
          var snapshot=compileEasyRules(text.split(/\r?\n/),true);
          if (!snapshot) return;
          var previous=easySnapshots[index];
          if (previous && previous.lines.length>=100 && snapshot.lines.length<previous.lines.length/2) return;
          snapshot.updatedAt=Date.now();
          saveEasySnapshot(index,snapshot);
          sendPlayer({saturnTV:1,type:'easyList',index:index,
            snapshot:{updatedAt:snapshot.updatedAt,lines:snapshot.lines}});
          failed=false;
        }).catch(function(){}).then(function(){
          if (controller&&win.clearTimeout)win.clearTimeout(timeout);
          easyChecks[index]={at:Date.now(),failed:failed||easyMemoryOnly[index]===true};
          try{win.localStorage.setItem(source.key+'-check',JSON.stringify(easyChecks[index]));}catch(e){}
          easyPending[index]=false;
          startEasyListRefresh();
        });
    }
    function easyListStatus() {
      report(easyListSources.map(function(source,index){
        var snapshot=easySnapshots[index];
        if (!snapshot) return source.name+' · '+(easyPending[index]?'aggiornamento in corso':'filtro integrato attivo');
        var state=easyMemoryOnly[index]?'copia in memoria':easyChecks[index].failed?'ultima copia valida':'aggiornata';
        return source.name+' · '+state+' '+new Date(snapshot.updatedAt).toLocaleString('it-IT');
      }).join(' / '));
    }
    updateEasySelectors();
    function updateAdRules() {
      if (!win.fetch || !api.enabled) return;
      var now = Date.now();
      var lastAttempt = readJSON(rulesKey + '-checked', 0);
      if (lastAttempt > 0 && now >= lastAttempt && now - lastAttempt < 60 * 60 * 1000) return;
      try { win.localStorage.setItem(rulesKey + '-checked', String(now)); } catch (e) {}
      win.fetch(rulesUrl, {credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'})
        .then(function(response) { return response.ok ? response.text() : ''; })
        .then(function(text) {
          if (!text || text.length > 32768) return;
          var payload = JSON.parse(text);
          var domains = payload && payload.schema === 1 ? validateDomains(payload.domains) : null;
          if (!domains) return;
          extraDomains = domains;
          try { win.localStorage.setItem(rulesKey, JSON.stringify(domains)); } catch (e) {}
          scan(doc);
          settingsSync();
        }).catch(function() {}); // Keep using the last valid rules on download or parse failure.
    }
    var learned=readJSON('saturn-overlay-rules',[]);if(!Array.isArray(learned))learned=[];
    var cursorSpeed=readJSON('saturn-speed',500);if([350,500,700].indexOf(cursorSpeed)===-1)cursorSpeed=500;
    try{autoOverlay=win.sessionStorage.getItem('saturn-auto-overlay')!=='0';}catch(e){}
    function report(text){if(message)message.textContent=text;}
    function safePage(page){try{var u=new win.URL(page.url);return u.protocol==='https:'&&siteHost(u.hostname)&&!u.username&&!u.password;}catch(e){return false;}}
    function favoritePages(){var list=readJSON('saturn-favorites',[]);return Array.isArray(list)?list.filter(safePage).slice(0,12):[];}
    function shortcutPage(){var saved=readJSON('saturn-shortcut',null);return safePage(saved)?saved:null;}
    function latestPage(){
      var saved=readJSON('saturn-last',null);
      return safePage(saved) && episodeUrl(saved.url) ? saved : null;
    }
    var skipChoices=[30,45,60,75,90,105,120,150,180];
    var skipSeconds=readJSON('saturn-intro-seconds',90);
    if(skipChoices.indexOf(skipSeconds)===-1)skipSeconds=90;
    var autoNext=readJSON('saturn-next-enabled',true)!==false;
    var countdown=null, finished=false, autoStartUntil=0;
    // A one-use handoff avoids enabling autoplay globally for unrelated visits.
    if(top)try{
      var handoff=JSON.parse(win.sessionStorage.getItem('saturn-next-start')||'null');
      if(handoff)win.sessionStorage.removeItem('saturn-next-start');
      if(autoNext && episodePage && handoff && handoff.url===win.location.href &&
         handoff.expires>Date.now() && handoff.expires<=Date.now()+60000)autoStartUntil=handoff.expires;
    }catch(e){}
    function tryAutoStart(){
      if(!autoStartUntil || Date.now()>autoStartUntil || doc.visibilityState==='hidden')return;
      var video=doc.querySelector('video');
      if(!video || video.readyState<2 || !video.play || (top && currentPlayer()))return;
      autoStartUntil=0;
      try{
        var result=video.play();
        if(result && result.catch)result.catch(function(){ /* Native Play remains available. */ });
      }catch(e){}
    }
    doc.addEventListener('canplay',tryAutoStart,true);
    function handOffPlayback(){
      if(autoStartUntil>Date.now() && sendPlayer({saturnTV:1,type:'autoStart',expires:autoStartUntil})){
        autoStartUntil=0;
      }
    }
    function seekIntro(seconds){
      var video=doc.querySelector('video');
      if(skipChoices.indexOf(seconds)===-1 || !video || !isFinite(video.duration) ||
         !isFinite(video.currentTime) || video.duration-video.currentTime<=seconds)return false;
      try{video.currentTime+=seconds;return true;}catch(e){return false;}
    }
    function cancelNext(){
      if(!countdown)return;
      var state=countdown;
      countdown=null;
      if(win.clearTimeout)win.clearTimeout(state.timer);
      if(state.button.parentNode)state.button.parentNode.removeChild(state.button);
      wake();
    }
    function startNext(){
      if(!episodePage || finished || !autoNext || !doc.body || doc.visibilityState==='hidden')return;
      finished=true;
      var next=episodeLinks().next;
      if(!next)return;
      stop();
      close();
      if(fullscreen())exitNative();
      var button=doc.createElement('button');
      button.id='saturn-next';
      button.type='button';
      button.style.cssText='position:fixed;bottom:7vh;right:5vw;z-index:2147483647;padding:24px 32px;background:#101820;color:white;border:3px solid #8cdeff;border-radius:12px;font:26px sans-serif';
      button.addEventListener('click',cancelNext);
      var state={button:button,page:win.location.href,frame:currentPlayer(),remaining:10};
      countdown=state;
      doc.body.appendChild(button);
      focus(button);
      function tickNext(){
        if(countdown!==state)return;
        if(!autoNext || state.page!==win.location.href || currentPlayer()!==state.frame ||
           doc.visibilityState==='hidden' || !button.parentNode){cancelNext();return;}
        if(state.remaining>0){
          button.textContent='Prossima puntata tra '+state.remaining+' s · OK o Indietro per annullare';
          state.remaining--;
          state.timer=win.setTimeout(tickNext,1000);
          return;
        }
        cancelNext();
        if(episodeLinks().next!==next)return;
        try{win.sessionStorage.setItem('saturn-next-start',JSON.stringify({url:next,expires:Date.now()+60000}));}catch(e){}
        navigatePage(next);
      }
      tickNext();
    }
    doc.addEventListener('ended',function(event){
      var video=event.target;
      if(!video || video.tagName!=='VIDEO' || !video.ended || video!==doc.querySelector('video'))return;
      if(top && !currentPlayer())startNext();
      else if(player && !top)win.parent.postMessage({saturnTV:1,type:'ended'},'https://www.animesaturn.net');
    },true);
    events.addEventListener('pagehide',function(){finishPlaybackRequest();stopFocusChecks();cancelNext();autoStartUntil=0;});
    function rememberPlayback(){
      cancelNext();
      finished=false;
      autoStartUntil=0;
      if(!top || !episodeUrl(win.location.href))return;
      if(writeJSON('saturn-last',{url:win.location.href,title:doc.title||'Ultima puntata'})){
        buttons.forEach(function(button){
          if(button.getAttribute('data-saturn-action')==='resume')button.disabled=false;
        });
      }
    }
    // 'playing' does not bubble. Capture it in the document that owns the video.
    doc.addEventListener('playing',function(event){
      if(!event.target || event.target.tagName!=='VIDEO')return;
      if(top && !currentPlayer())rememberPlayback();
      else if(player && !top)win.parent.postMessage({saturnTV:1,type:'playing'},'https://www.animesaturn.net');
    },true);
    function close(){if(!bar)return;if(doc.activeElement&&doc.activeElement.getAttribute){var action=doc.activeElement.getAttribute('data-saturn-action');if(action)lastAction[view]=action;}if(editing(doc.activeElement))leaveEditing(doc.activeElement);bar.parentNode.removeChild(bar);bar=null;buttons=[];message=null;if(previousFocus&&!editing(previousFocus)&&!own(previousFocus)&&previousFocus.isConnected!==false)focus(previousFocus);previousFocus=null;wake();}
    function switchView(next){close();view=next;navigation();}
    function visible(el){if(!el||el.disabled||!el.getBoundingClientRect)return false;var r=el.getBoundingClientRect();if(!r.width||!r.height)return false;var css=win.getComputedStyle&&win.getComputedStyle(el);return !css||(css.visibility!=='hidden'&&css.display!=='none');}
    function search(){var inputs=doc.querySelectorAll('input[type=search],input[name=key],input[name=keyword]'),input=Array.prototype.filter.call(inputs,visible)[0];if(input){close();if(input.scrollIntoView)input.scrollIntoView({block:'center'});focus(input);}else{var opener=doc.querySelector&&doc.querySelector('header button[aria-label="Cerca"]');if(visible(opener)){close();opener.click();}else report('Ricerca non presente: apri Home.');}}
    function episodeList(){var list=doc.querySelector&&doc.querySelector('#ep-list-scroll,.ep-list-scroll');if(!list){report('Lista puntate non trovata.');return;}close();if(list.scrollIntoView)list.scrollIntoView({block:'center'});focus(list.querySelector('a[href]'));}
    function episodeUrl(value){
      if(typeof value!=='string'||!value)return null;
      try{
        var url=new win.URL(value,win.location.href);
        var match=url.pathname.match(/^\/(?:anime|episode)\/([^/]+)\/ep-(\d+)\/?$/);
        if(!match||!safePage({url:url.href}))return null;
        return {url:url.href,series:match[1],number:Number(match[2])};
      }catch(e){return null;}
    }
    function navigatePage(destination){
      var page=episodeUrl(destination);
      if(!api.enabled || !page || win!==win.top || !win.HTMLIFrameElement ||
         !doc.body || new win.URL(page.url).origin!==pageUrl.origin){
        win.location.assign(destination);
        return;
      }
      // A late TizenBrew injection cannot retroactively revoke a popup.
      // Set sandbox BEFORE the first request. Descendant players inherit it.
      if(episodeHost)return;
      stop();
      close();
      finishPlaybackRequest();
      stopFocusChecks();
      if(fullscreen())exitNative();
      var previous=currentPlayer();
      if(previous && previous.parentNode)previous.parentNode.removeChild(previous);
      var localVideo=doc.querySelector('video');
      if(localVideo && localVideo.pause)localVideo.pause();
      if(pointer)pointer.style.display='none';
      var frame=doc.createElement('iframe');
      episodeHost=frame;
      frame.id='saturn-episode-host';
      frame.title='Saturn TV · Puntata';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
      frame.setAttribute('allow','autoplay; fullscreen; picture-in-picture; encrypted-media');
      frame.setAttribute('allowfullscreen','');
      frame.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;background:#101820;z-index:2147483647';
      function prepareEpisode(loaded){
        if(episodeHost!==frame)return;
        try{
          var child=frame.contentWindow;
          if(child.location.href==='about:blank')return;
          if(child.location.origin===pageUrl.origin){
            // Some launchers only see the initial about:blank context.
            // Start the same module in the episode's own realm so messages
            // to the player carry the episode window as their source.
            if(!child.__saturnTV && child.document.head){
              var script=child.document.createElement('script');
              script.textContent='('+saturnModule.toString()+')(window);';
              child.document.head.appendChild(script);
              script.parentNode.removeChild(script);
            }
            if(doc.activeElement!==frame)focus(frame);
            return;
          }
        }catch(e){}
        // An external redirect or a refused embed must not trap the remote.
        if(loaded)win.location.replace(homeUrl);
      }
      frame.addEventListener('load',function(){prepareEpisode(true);});
      // Don't wait for ads and video resources before installing the remote.
      var attempts=0;
      function prepareEarly(){
        prepareEpisode(false);
        try{if(frame.contentWindow.__saturnTV)return;}catch(e){return;}
        if(++attempts<40)win.setTimeout(prepareEarly,100);
      }
      win.setTimeout(prepareEarly,100);
      frame.src=page.url;
      doc.body.appendChild(frame);
      focus(frame);
    }
    function watchOptions(){
      var watch=doc.querySelector('[x-data^="watchPage("]');
      var data=watch&&watch.getAttribute('x-data');
      if(!data||!/^watchPage\([\s\S]*\)$/.test(data))return {};
      try{return JSON.parse(data.slice(10,-1))||{};}catch(e){return {};}
    }
    function episodeLinks(){
      var links={previous:null,next:null},current=episodeUrl(win.location.href);
      if(!current)return links;
      var options=watchOptions(),canonical=episodeUrl(options.currentUrl);
      if(canonical&&canonical.number!==current.number)canonical=null;
      function sameSeries(page){return page&&(page.series===current.series||(canonical&&page.series===canonical.series));}
      var previous=episodeUrl(options.prev),next=episodeUrl(options.next);
      if(sameSeries(previous)&&previous.number<current.number)links.previous=previous.url;
      if(sameSeries(next)&&next.number>current.number)links.next=next.url;
      var lower=-Infinity,higher=Infinity;
      Array.prototype.forEach.call(doc.querySelectorAll('a[href]'),function(link){
        var page=episodeUrl(link.getAttribute('href'));
        if(!sameSeries(page))return;
        if(!links.previous&&page.number<current.number&&page.number>lower){lower=page.number;previous=page;}
        if(!links.next&&page.number>current.number&&page.number<higher){higher=page.number;next=page;}
      });
      if(!links.previous&&lower>-Infinity)links.previous=previous.url;
      if(!links.next&&higher<Infinity)links.next=next.url;
      return links;
    }
    function openEpisodeTarget(target,event){
      for(var node=target;node&&node!==doc;node=node.parentNode){
        if(!node.getAttribute)continue;
        var url;
        if(node.tagName==='A'){
          var page=episodeUrl(node.getAttribute('href'));
          url=page&&page.url;
        }else if(node.tagName==='BUTTON'&&!node.disabled){
          var title=node.getAttribute('title')||'';
          if(/^Episodio precedente\b/i.test(title))url=episodeLinks().previous;
          else if(/^Episodio successivo\b/i.test(title))url=episodeLinks().next;
        }
        if(url){
          if(event && /^(pointer|mouse)/.test(event.type)){
            // Keep the native click, but do not expose the preceding gesture to popup handlers.
            event.stopImmediatePropagation();
            return true;
          }
          if(event)prevent(event);
          navigatePage(url);
          return true;
        }
      }
      return false;
    }
    var pendingPlayer=[], playerProbe=null, probeId=0;
    function currentPlayer() { return doc.querySelector && doc.querySelector('iframe#watch-iframe'); }
    function verifyPlayer(frame, loaded) {
      if (!top || !trustedFrame(frame) || !frame.contentWindow) return;
      if (loaded || !playerProbe || playerProbe.frame!==frame || playerProbe.source!==frame.contentWindow) {
        if (playerProbe && win.clearTimeout) win.clearTimeout(playerProbe.timer);
        playerProbe = {frame:frame, source:frame.contentWindow, id:++probeId, ready:false, timer:null};
        frame.contentWindow.postMessage({saturnTV:1,type:'probe',id:playerProbe.id},playerOrigin);
      }
      var probe = playerProbe;
      if (doc.activeElement!==frame || probe.ready || probe.timer!==null) return;
      probe.timer = win.setTimeout(function() {
        probe.timer = null;
        if (playerProbe!==probe || probe.ready || currentPlayer()!==frame ||
            probe.source!==frame.contentWindow || doc.activeElement!==frame) return;
        exitNative();
        playerFullscreen = false;
        recoverFrameFocus(frame,true);
      },2000);
    }
    // A frame can silently replace its document after it acknowledged a probe.
    // Check focus only, never rescan the entire page on this timer.
    var focusTimer=null;
    function stopFocusChecks(){
      if(focusTimer!==null && win.clearTimeout)win.clearTimeout(focusTimer);
      focusTimer=null;
    }
    function checkRemoteFocus(){
      focusTimer=null;
      if(!api.enabled || doc.visibilityState==='hidden')return;
      var frame=doc.activeElement;
      if(!frame || frame===episodeHost || frame.tagName!=='IFRAME' || verificationFrame(frame))return;
      if(top && trustedFrame(frame)){
        if(!playerProbe || playerProbe.ready || playerProbe.timer===null || playerProbe.frame!==frame)
          verifyPlayer(frame,true);
      }else{
        reclaimOverlayFocus(frame);
        if(doc.activeElement===frame && !trustedFrame(frame)){
          var url=frameSource(frame);
          if(!url || url.origin!==pageUrl.origin){
            if(fullscreen())exitNative();
            recoverFrameFocus(frame);
          }
        }
      }
      if(doc.activeElement===frame)scheduleFocusCheck();
    }
    function scheduleFocusCheck(){
      if(!episodeHost && focusTimer===null && api.enabled && doc.visibilityState!=='hidden' &&
         doc.activeElement && doc.activeElement.tagName==='IFRAME')
        focusTimer=win.setTimeout(checkRemoteFocus,1500);
    }
    function retryPlayer() {
      finishPlaybackRequest();
      var frame = currentPlayer();
      if (!originalPlayer || originalPlayer.page!==win.location.href || originalPlayer.frame!==frame) {
        report('Lettore non disponibile per questa puntata.');
        return;
      }
      previousFocus = null;
      close();
      playerFullscreen = false;
      frame.setAttribute('src',originalPlayer.url);
    }
    // Keep TV Play independent of page click listeners, including listeners
    // registered before TizenBrew finished loading the module.
    var playbackRequest=null, playbackSequence=0;
    function finishPlaybackRequest(){
      if(playbackRequest && win.clearTimeout)win.clearTimeout(playbackRequest.timer);
      playbackRequest=null;
    }
    function playbackFailure(frame){
      if(doc.visibilityState==='hidden')return;
      if(fullscreen())exitNative();
      recoverFrameFocus(frame,true);
      report('Riproduzione non avviata. Premi OK per riprovare il lettore.');
    }
    function watchPlaybackRequest(frame,data){
      finishPlaybackRequest();
      var request={menu:bar,id:++playbackSequence,source:frame.contentWindow,page:win.location.href};
      playbackRequest=request;
      data.playId=request.id;
      request.timer=win.setTimeout(function(){
        if(playbackRequest!==request)return;
        playbackRequest=null;
        if(request.page===win.location.href && currentPlayer()===frame && request.source===frame.contentWindow)
          playbackFailure(frame);
      },4000);
    }
    function playbackResult(id,success,menu){
      if(player && !top){
        win.parent.postMessage({saturnTV:1,type:'playResult',playId:id,success:success},'https://www.animesaturn.net');
      }else if(!success)playbackFailure(null);
      else if(bar && bar===menu)close();
    }
    function nativePlayback(id){
      var menu=bar,video=doc.querySelector('#vidstack-player video,.jw-media video')||doc.querySelector('video');
      if(!video){playbackResult(id,false);return;}
      try{
        if(!video.paused && !video.ended){
          video.pause();
          playbackResult(id,true,menu);
          return;
        }
        var started=video.play();
        if(started && started.then){
          started.then(function(){playbackResult(id,true,menu);},function(){playbackResult(id,false);});
        }else playbackResult(id,true,menu);
      }catch(e){playbackResult(id,false);}
    }
    function playSurface(el,x,y){
      if(!el || !api.enabled || (!player && !episodePage))return false;
      if(el.tagName==='VIDEO' || el.tagName==='MEDIA-PLAY-BUTTON')return true;
      if(!el.closest)return false;
      if(el.closest('media-play-button,.jw-icon-playback,.jw-icon-display,.jw-display-icon-display,button[aria-label="Riproduci"],button[aria-label="Play"],button[aria-label="Pausa"],button[aria-label="Pause"]'))return true;
      if(el.closest('input,select,textarea,[role=slider],media-controls,.jw-controls,media-fullscreen-button,media-mute-button,media-menu-button'))return false;
      if(el.closest('button,[role=button],a[href]') && insidePlayer(el))return false;
      if(el.closest('media-provider,.jw-media'))return true;
      // A transparent click catcher can be above the real video.
      if(!player || !doc.elementsFromPoint || typeof x!=='number' || typeof y!=='number')return false;
      return Array.prototype.some.call(doc.elementsFromPoint(x,y),function(node){return node.tagName==='VIDEO';});
    }
    function playBehindCover(el,x,y,event){
      if(!episodePage || !api.enabled || !el || !doc.elementsFromPoint || own(el) ||
         typeof x!=='number' || typeof y!=='number' || !el.closest)return false;
      var frame=currentPlayer();
      if(!trustedFrame(frame) || frame===el || el.closest('form,input,select,textarea,dialog,[role=dialog],[aria-modal=true]'))return false;
      if(Array.prototype.indexOf.call(doc.elementsFromPoint(x,y),frame)===-1)return false;
      var rect=frame.getBoundingClientRect();
      // Leave site controls at the edges and the timeline alone.
      if(Math.abs(x-rect.left-rect.width/2)>rect.width*.25 ||
         Math.abs(y-rect.top-rect.height/2)>rect.height*.25)return false;
      for(var layer=el;layer&&layer!==doc.body;layer=layer.parentNode){
        if(!layer.getBoundingClientRect || !win.getComputedStyle)continue;
        var css=win.getComputedStyle(layer);
        if(css.position!=='fixed' && css.position!=='absolute')continue;
        var bounds=layer.getBoundingClientRect();
        if(bounds.width<rect.width*.85 || bounds.height<rect.height*.85)continue;
        if(layer.contains && layer.contains(frame))return false;
        if(event){
          event.stopImmediatePropagation();
          if(event.type!=='click')return true;
          event.preventDefault();
        }
        if(overlayCandidate(layer))hideOverlay(false,layer,true);
        sendPlayer({saturnTV:1,type:'uiControl',action:'toggleVideo'});
        return true;
      }
      return false;
    }
    // Seeking is a media operation. Never replay a gesture into the site's
    // advertising listeners when the selected point is on a timeline.
    function seekSurface(el,x,y,commit){
      if(!api.enabled || (!player && !episodePage) || !el || !el.closest ||
         typeof x!=='number' || typeof y!=='number')return false;
      var selector='media-time-slider,.jw-slider-time,[role="slider"][aria-label*="timeline" i]';
      var track=el.closest(selector);
      if(!track && player && doc.elementsFromPoint){
        var stack=doc.elementsFromPoint(x,y);
        for(var i=0;i<stack.length && !track;i++)if(stack[i].closest)track=stack[i].closest(selector);
      }
      if(!track)return false;
      var rect=track.getBoundingClientRect();
      if(rect.width<=0 || rect.height<=0)return false;
      if(commit){
        var video=doc.querySelector('#vidstack-player video,.jw-media video')||doc.querySelector('video');
        if(video && isFinite(video.duration) && video.duration>0){
          var ratio=Math.max(0,Math.min(1,(x-rect.left)/rect.width));
          try{video.currentTime=ratio*video.duration;}catch(e){}
        }
      }
      return true;
    }
    function protectedPoint(x,y){
      if(!episodePage || !api.enabled || win===win.top || bar || countdown)return null;
      var frame=currentPlayer();
      if(!trustedFrame(frame) || frame.__saturnPointer===undefined || !frame.getBoundingClientRect)return null;
      var r=frame.getBoundingClientRect();
      if(!(x>=r.left && y>=r.top && x<r.left+r.width && y<r.top+r.height))return null;
      return {frame:frame,x:x-r.left,y:y-r.top};
    }
    function guardPlay(event){
      var point=protectedPoint(event.clientX,event.clientY);
      if(point){
        event.stopImmediatePropagation();
        if(event.type==='click'){
          event.preventDefault();
          sendPlayer({saturnTV:1,type:'click',x:point.x,y:point.y});
        }
        return true;
      }
      if(seekSurface(event.target,event.clientX,event.clientY,event.type==='click')){
        prevent(event);return true;
      }
      if(playBehindCover(event.target,event.clientX,event.clientY,event))return true;
      if(!playSurface(event.target,event.clientX,event.clientY))return false;
      event.stopImmediatePropagation();
      if(event.type==='click'){
        event.preventDefault();
        nativePlayback();
      }
      return true;
    }
    // A single TizenBrew debugging session may not reach a separate CDN
    // process. Use the site's own keyboard protocol only until a handshake.
    function embeddedKey(frame,data){
      if(!api.enabled || !episodePage || win===win.top || !top ||
         (playerProbe && playerProbe.frame===frame && playerProbe.ready))return false;
      var key='',code='';
      if(data.type==='click'){
        var rect=frame.getBoundingClientRect();
        if(!(rect.width>0 && rect.height>0))return false;
        if(data.y>=rect.height*.84 && data.y<=rect.height*.94){
          var digit=Math.min(9,Math.max(0,Math.round((data.x/rect.width-.02)/.96*10)));
          key=String(digit);code='Digit'+digit;
        }else if(data.y>=rect.height*.94 && data.x>rect.width*.85){
          key='f';code='KeyF';
        }else if(data.y<rect.height*.94 || data.x<rect.width*.12){
          key='k';code='KeyK';
        }else return false;
      }else if(data.type==='uiControl'){
        if(data.action==='toggleVideo'){key='k';code='KeyK';}
        else if(data.action==='fullscreen'){key='f';code='KeyF';}
        else if(data.action==='status'){
          report('Comandi del sito · barra del tempo a passi del 10%.');
          return true;
        }
      }else if(data.type==='key' && (data.code===37 || data.code===39)){
        key=code=data.code===37?'ArrowLeft':'ArrowRight';
      }
      if(!key)return false;
      finishPlaybackRequest();
      frame.contentWindow.postMessage({as:'as-watch',type:'key',key:key,code:code},playerOrigin);
      if(bar)close();
      return true;
    }
    function sendPlayer(data){var frame=doc.querySelector&&doc.querySelector('iframe#watch-iframe');if(!trustedFrame(frame)){if(data.type==='uiControl'){pendingPlayer=pendingPlayer.filter(function(item){return item.data.action!==data.action&&Date.now()-item.time<5000&&item.page===win.location.href;});pendingPlayer.push({data:data,time:Date.now(),page:win.location.href});}return false;}
      if(embeddedKey(frame,data))return true;
      if(api.enabled && (data.type==='click'||(data.type==='uiControl' && data.action==='toggleVideo')))watchPlaybackRequest(frame,data);
      frame.contentWindow.postMessage(data,playerOrigin);
      return true;
    }
    function settingsSync(){if(top)sendPlayer({saturnTV:1,type:'settings',enabled:api.enabled,autoOverlay:autoOverlay,adDomains:extraDomains});}
    function localControl(action){
      if(api.enabled && action==='toggleVideo'){
        if(currentPlayer() || !doc.querySelector('video'))return false;
        nativePlayback();
        return true;
      }
      var ctrl=originalControl(action);
      if(ctrl){click(ctrl.el,ctrl.x,ctrl.y);return true;}
      var video=doc.querySelector&&doc.querySelector('video');
      if(video){
        if(action==='toggleVideo'){if(video.paused)try{video.play();}catch(e){}else try{video.pause();}catch(e){}return true;}
        if(action==='fullscreen'){var req=video.requestFullscreen||video.webkitRequestFullscreen||video.webkitEnterFullscreen;if(req)try{req.call(video);return true;}catch(e){}}
      }
      return false;
    }
    function playerControl(action){if(localControl(action))return;if(!sendPlayer({saturnTV:1,type:'uiControl',action:action}))report('Lettore in caricamento. Attendi prima di riprovare.');}
    function setAuto(value){autoOverlay=!!value;try{win.sessionStorage.setItem('saturn-auto-overlay',autoOverlay?'1':'0');}catch(e){}refreshLabels();if(autoOverlay)scanOverlays(doc);scanCosmetics(doc);}
    function canUndoManual(){return hiddenOverlays.some(function(item){return item.manual;});}
    function refreshLabels(){buttons.forEach(function(b){var action=b.getAttribute('data-saturn-action');if(action==='adShortcut')b.textContent=canUndoManual()||undoInFrame?'Annulla rimozione':'Nascondi annuncio';if(action==='speed')b.textContent='Cursore: '+(cursorSpeed===350?'lento':cursorSpeed===500?'medio':'veloce');if(action==='autoOverlay')b.textContent='Overlay automatici: '+(autoOverlay?'ON':'OFF');});}
    function navigation(){
      if(!top||!doc.body)return;if(bar){close();return;}stop();previousFocus=doc.activeElement;
      bar=doc.createElement('section');bar.id='saturn-toolbar';bar.setAttribute('data-view',view);bar.setAttribute('aria-label','Comandi Saturn TV');bar.style.cssText='position:fixed;top:3vh;left:3vw;right:3vw;z-index:2147483647;background:#101820;color:#eef6ff;padding:20px;font:22px/1.4 sans-serif;max-height:88vh;overflow:auto;box-sizing:border-box';
      var style=doc.createElement('style');style.textContent='#saturn-toolbar button{font:inherit;min-height:54px;padding:12px 16px;margin:6px;border:1px solid #72899c;background:#1d3040;color:#eef6ff;box-sizing:border-box}#saturn-toolbar[data-view=main] button{width:calc(33.333% - 12px)}#saturn-toolbar button{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#saturn-toolbar button:focus{outline:3px solid #8cdeff;outline-offset:2px}#saturn-toolbar button:disabled{color:#adbdca;border-color:#526575}';bar.appendChild(style);
      var title=doc.createElement('div');title.textContent=(view==='settings'?'Altre opzioni':view==='episodes'?'Puntate':view==='tools'?'Strumenti':view==='favorite'?(selectedFavorite&&selectedFavorite.title||'Preferito'):view==='favorites'?'Preferiti':'Saturn TV')+' · '+version;bar.appendChild(title);
      var specs,neighbors=episodeLinks();
      if(view==='main')specs=[['Play / Pausa','toggleVideo'],['Schermo intero','fullscreen'],['Puntata prec.','previousEpisode'],['Puntata succ.','nextEpisode'],['Ultima puntata','resume'],['Altro','settings'],['Nascondi annuncio','adShortcut']];
      else if(view==='settings')specs=[['Torna','main'],['Ultima puntata','resume'],['Cambia player','switchPlayer'],['Cerca','search'],['Puntate','episodes'],['Preferiti','favorites'],['Home','home'],['Velocità cursore','speed'],['Overlay automatici','autoOverlay'],['Strumenti','tools']];
      else if(view==='episodes')specs=[['Torna','main'],['Puntata precedente','previousEpisode'],['Puntata successiva','nextEpisode'],['Mostra lista puntate','episodeList']];
      else if(view==='tools')specs=[['Torna','settings'],['Aggiorna pagina','reload'],[api.enabled?'Disattiva filtro':'Attiva filtro','filter'],['Nascondi overlay e ricordalo','overlay'],['Annulla rimozione','undoOverlay'],['Stato lettore','playerStatus'],['Stato EasyList','easyListStatus'],['Versione attiva','info']];
      else if(view==='favorite')specs=[['Torna ai preferiti','favorites'],['Apri','openFavorite'],['Mostra nella barra','pinFavorite'],['Rimuovi dai preferiti','removeFavorite']];
      else{specs=[['Torna','main'],['Aggiungi questa pagina','addFavorite']];if(removedFavorite)specs.push(['Annulla rimozione','restoreFavorite']);favoritePages().forEach(function(saved,i){var action='favorite'+i;api.actions[action]=function(){selectedFavorite=saved;lastAction.favorite='openFavorite';switchView('favorite');};specs.push([saved.title||saved.url,action]);});}
      var pinned=view==='main' && shortcutPage();
      if(pinned)specs.push([pinned.title||'Preferito','openShortcut']);
      if(view==='settings')specs.push(['Durata sigla: '+skipSeconds+' s','introDuration'],['Prossima automatica: '+(autoNext?'ON':'OFF'),'autoNext']);
      if(view==='main'&&episodePage)specs.push(['Salta sigla (+'+skipSeconds+' s)','skipIntro'],['Riprova lettore','retryPlayer'],['Torna a Saturn TV','home']);
      specs.forEach(function(spec){var b=doc.createElement('button');b.type='button';b.textContent=spec[0];b.setAttribute('data-saturn-action',spec[1]);if(spec[1]==='resume')b.disabled=!latestPage();if(spec[1]==='previousEpisode')b.disabled=!neighbors.previous;if(spec[1]==='nextEpisode')b.disabled=!neighbors.next;b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();lastAction[view]=spec[1];api.actions[spec[1]]();});bar.appendChild(b);buttons.push(b);});
      message=doc.createElement('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.textContent=view==='main'?'Frecce · OK seleziona · Indietro chiude':view==='tools'?'Aggiorna e cambio filtro ricaricano la pagina.':view==='settings'?'Ultima puntata riapre la pagina; il minuto non viene salvato.':view==='favorites'?'Scegli un preferito per aprirlo o modificarlo.':view==='favorite'?'Mostra nella barra aggiunge un collegamento accanto ai comandi.':'Indietro torna alla barra principale.';bar.appendChild(message);
      // A remote key can return focus to the containing frame on keyup.
      // Restore only the last toolbar choice, never override a new selection.
      if(win!==win.top)bar.addEventListener('focusout',function(event){
        var button=event.target;
        if(!event.relatedTarget)win.setTimeout(function(){
          if(bar && buttons.indexOf(button)!==-1 && doc.activeElement===doc.body &&
             win.parent.document.activeElement===win.frameElement)focus(button);
        },0);
      });
      doc.body.appendChild(bar);refreshLabels();focus(buttons.filter(function(b){return !b.disabled&&b.getAttribute('data-saturn-action')===lastAction[view];})[0]||buttons.filter(function(b){return !b.disabled;})[0]);ensurePointer();
    }
    api.actions={main:function(){switchView('main');},close:close,search:search,episodes:function(){switchView('episodes');},episodeList:episodeList,settings:function(){switchView('settings');},tools:function(){switchView('tools');},favorites:function(){switchView('favorites');},
      toggleVideo:function(){playerControl('toggleVideo');},fullscreen:function(){playerControl('fullscreen');},playerStatus:function(){playerControl('status');},
      introDuration:function(){
        skipSeconds=skipChoices[(skipChoices.indexOf(skipSeconds)+1)%skipChoices.length];
        writeJSON('saturn-intro-seconds',skipSeconds);
        switchView('settings');
      },
      autoNext:function(){
        autoNext=!autoNext;
        if(!autoNext)cancelNext();
        writeJSON('saturn-next-enabled',autoNext);
        switchView('settings');
      },
      skipIntro:function(){
        if(trustedFrame(currentPlayer())){
          sendPlayer({saturnTV:1,type:'skipIntro',seconds:skipSeconds});
          report('Richiesta di salto inviata al lettore.');
        }else if(seekIntro(skipSeconds))close();
        else report('Video non pronto o tempo rimasto insufficiente.');
      },
      openShortcut:function(){var pinned=shortcutPage();if(pinned)navigatePage(pinned.url);},
      openFavorite:function(){if(safePage(selectedFavorite))navigatePage(selectedFavorite.url);},
      pinFavorite:function(){if(safePage(selectedFavorite)&&writeJSON('saturn-shortcut',selectedFavorite)){switchView('main');report('Collegamento rapido aggiornato.');}},
      removeFavorite:function(){if(!safePage(selectedFavorite))return;var saved=favoritePages().filter(function(item){return item.url!==selectedFavorite.url;});if(writeJSON('saturn-favorites',saved)){removedFavorite=selectedFavorite;selectedFavorite=null;switchView('favorites');report('Preferito rimosso. Puoi annullare la rimozione.');}},
      restoreFavorite:function(){if(!safePage(removedFavorite))return;var saved=favoritePages().filter(function(item){return item.url!==removedFavorite.url;});saved.unshift(removedFavorite);if(writeJSON('saturn-favorites',saved.slice(0,12))){removedFavorite=null;switchView('favorites');}},
      home:function(){win.location.assign('https://www.animesaturn.net/');},
      retryPlayer:retryPlayer,
      blackClover50:function(){navigatePage('https://www.animesaturn.net/anime/black-clover-67Dip/ep-50');},
      reload:function(){win.location.reload();},
      back:function(){if(win.history)win.history.back();},forward:function(){if(win.history)win.history.forward();},
      previousEpisode:function(){var url=episodeLinks().previous;if(url)navigatePage(url);else report('Puntata precedente non disponibile.');},
      nextEpisode:function(){var url=episodeLinks().next;if(url)navigatePage(url);else report('Puntata successiva non disponibile.');},
      switchPlayer:function(){
        var btn=doc.querySelector&&doc.querySelector('button[title*="Cambia player" i],button[x-show="canSwitch"]');
        if(btn&&btn.click){btn.click();report('Cambiato player video.');}
        else{try{var c=win.localStorage.getItem('watch:player');win.localStorage.setItem('watch:player',c==='vidstack'?'jw':'vidstack');win.location.reload();}catch(e){report('Impossibile cambiare player.');}}
      },
      resume:function(){var saved=latestPage();if(saved)navigatePage(saved.url);else report('Nessuna puntata salvata.');},
      save:function(){var entry={url:win.location.href,title:doc.title||'Puntata'};if(safePage(entry)&&writeJSON('saturn-bookmark',entry))report('Pagina salvata.');},
      addFavorite:function(){var entry={url:win.location.href,title:doc.title||'Puntata'};if(!safePage(entry))return;var saved=favoritePages().filter(function(item){return item.url!==entry.url;});saved.unshift(entry);if(writeJSON('saturn-favorites',saved.slice(0,12)))switchView('favorites');},
      speed:function(){cursorSpeed=cursorSpeed===350?500:cursorSpeed===500?700:350;writeJSON('saturn-speed',cursorSpeed);refreshLabels();},
      autoOverlay:function(){setAuto(!autoOverlay);settingsSync();},
      adShortcut:function(){if(canUndoManual()||undoInFrame)api.actions.undoOverlay(true);else api.actions.overlay();},
      overlay:function(){
        if(hideOverlay(false,doc)){undoInFrame=false;refreshLabels();return;}
        if(!sendPlayer({saturnTV:1,type:'utility',action:'overlay'}))report('Nessun annuncio sovrapposto trovato.');
      },
      undoOverlay:function(manualOnly){
        var request={saturnTV:1,type:'utility',action:'undoOverlay',manualOnly:!!manualOnly};
        if(undoInFrame&&sendPlayer(request))return;
        undoInFrame=false;
        if(undoOverlay(manualOnly)){settingsSync();refreshLabels();return;}
        refreshLabels();
        if(!sendPlayer(request))report('Nessuna rimozione da annullare.');
      },
      filter:function(){try{win.sessionStorage.setItem('saturn-disabled',api.enabled?'1':'0');win.location.reload();}catch(e){report('Impossibile salvare il filtro.');}},
      easyListStatus:easyListStatus,
      info:function(){report('Versione attiva '+version+' · Mattia-testlab/saturn-tv.');}
    };
    api.status=navigation;
    function insidePlayer(el){for(var n=el;n&&n!==doc;n=n.parentNode)if(n.id==='jw-player'||n.id==='watch-iframe'||n.id==='vidstack-player'||n.id==='embed-shell'||/^(VIDEO|AUDIO|MEDIA-PLAYER)$/.test(n.tagName))return true;return false;}
    var cosmeticAttribute='data-saturn-easylist-hidden', cosmeticStyle;
    var protectedControls='video,audio,button,input,select,textarea,form,dialog,summary,[contenteditable],[role=button],[role=menuitem],[role=slider],[role=dialog],[role=alertdialog],[aria-modal=true],.jw-controls,.vds-controls,.g-recaptcha,.cf-turnstile';
    var protectedPlayer='media-player,#watch-iframe,#jw-player,#vidstack-player,#embed-shell,iframe[src*="recaptcha"],iframe[src*="turnstile"]';
    function cosmeticAllowed(el) {
      if (el===doc.body || el===doc.documentElement || !el.matches || own(el)) return false;
      if (el.matches(protectedPlayer+',html,head,style,script,link,meta') ||
          el.closest(protectedControls) || el.querySelector(protectedControls+','+protectedPlayer)) return false;
      return !verificationFrame(el);
    }
    function scanCosmetics(scope) {
      if (!scope || !scope.querySelectorAll || own(scope)) return;
      var selectors=api.enabled&&autoOverlay?easySelectors:'';
      if (!selectors&&!cosmeticStyle) return;
      if (selectors&&!cosmeticStyle&&doc.head) {
        cosmeticStyle=doc.createElement('style');
        cosmeticStyle.id='saturn-easylist-style';
        cosmeticStyle.textContent='['+cosmeticAttribute+']{display:none!important}';
        doc.head.appendChild(cosmeticStyle);
      }
      if (!cosmeticStyle) return;
      var marked='['+cosmeticAttribute+']';
      var query=selectors?selectors+','+marked:marked;
      function apply(el) {
        if (selectors&&el.matches&&el.matches(selectors)&&cosmeticAllowed(el)) {
          if (!el.hasAttribute(cosmeticAttribute)) el.setAttribute(cosmeticAttribute,'');
        } else if (el.hasAttribute(cosmeticAttribute)) el.removeAttribute(cosmeticAttribute);
      }
      Array.prototype.forEach.call(scope.querySelectorAll(query),apply);
      for (var el=scope;el&&el.tagName;el=el.parentElement) {
        if (el===scope || el.hasAttribute(cosmeticAttribute)) apply(el);
      }
    }
    function overlaySignature(el){var frames=el.tagName==='IFRAME'?[el]:el.querySelectorAll('iframe[src]'),source='';if(frames.length)try{var u=new win.URL(frames[0].getAttribute('src'),win.location.href);source=u.origin+u.pathname;}catch(e){}var id=el.id||'',cls=String(el.getAttribute('class')||'').trim();return id||cls||source?el.tagName+'|'+id+'|'+cls+'|'+source:'';}
    function overlayCandidate(el){
      if(!el||own(el)||insidePlayer(el)||el===doc.body||el===doc.documentElement||!win.getComputedStyle||!el.getBoundingClientRect||/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.tagName))return false;
      var css=win.getComputedStyle(el);
      if(css.position!=='fixed'||css.display==='none'||css.visibility==='hidden'||css.opacity==='0'||css.pointerEvents==='none')return false;
      var role=el.getAttribute('role');
      if(el.tagName==='DIALOG'||role==='dialog'||role==='alertdialog'||el.getAttribute('aria-modal')==='true')return false;
      if(el.querySelector&&el.querySelector('video,audio,#watch-iframe,#jw-player,#vidstack-player,media-player,form,input,textarea,select,dialog,[role=dialog],[role=alertdialog],[aria-modal=true],iframe[src*="/embed/"],iframe[src*="recaptcha"],iframe[src*="turnstile"]'))return false;
      if(el.tagName==='IFRAME'&&/embed|captcha|turnstile/i.test(el.getAttribute('src')||''))return false;
      var r=el.getBoundingClientRect();return r.width>=win.innerWidth*.3&&r.height>=win.innerHeight*.25;
    }
    function scanEmptyClickCovers(scope) {
      if ((!top && !player) || !api.enabled || !win.getComputedStyle) return;
      function removeCover(el) {
        if (el.tagName !== 'DIV' || own(el) || !el.style ||
            (el.parentNode !== doc.documentElement && el.parentNode !== doc.body) ||
            el.firstChild || el.shadowRoot || el.getAttribute('role') || el.getAttribute('tabindex') ||
            insidePlayer(el) || !el.getBoundingClientRect) return;
        var css = win.getComputedStyle(el);
        var layer = Number(css.zIndex || el.style.zIndex) || 0;
        if (css.position !== 'fixed' || layer < 2147483640 || css.pointerEvents === 'none' ||
            css.visibility === 'hidden' || css.display === 'none') return;
        var rect = el.getBoundingClientRect();
        if (rect.left > 2 || rect.top > 2 || rect.width < win.innerWidth * .97 || rect.height < win.innerHeight * .97) return;
        el.parentNode.removeChild(el);
        api.resources++;
      }
      if (scope === doc) {
        [doc.documentElement, doc.body].forEach(function(parent) {
          if (parent && parent.children) Array.prototype.slice.call(parent.children).forEach(removeCover);
        });
      } else removeCover(scope);
    }
    function openAdControls(){
      if(!bar||view!=='main')switchView('main');
      var shortcut=buttons.filter(function(button){return button.getAttribute('data-saturn-action')==='adShortcut';})[0];
      focus(shortcut);
    }
    function recoverFrameFocus(frame, retry) {
      if (!top) {
        if (player) win.parent.postMessage({saturnTV:1,type:'adControls'},'https://www.animesaturn.net');
        return;
      }
      openAdControls();
      if(previousFocus===frame)previousFocus=null;
      if(retry){
        var retryButton = buttons.filter(function(button){return button.getAttribute('data-saturn-action')==='retryPlayer';})[0];
        if(retryButton)focus(retryButton);
        report('Il lettore non risponde.');
      }
    }
    function unverifiedCoverFrame(frame) {
      if (trustedFrame(frame) || verificationFrame(frame) || !win.getComputedStyle || !frame.getBoundingClientRect) return false;
      var url = frameSource(frame);
      if (url && url.origin===pageUrl.origin) return false;
      if (frame.closest && frame.closest('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]')) return false;
      var css = win.getComputedStyle(frame), rect = frame.getBoundingClientRect();
      if (rect.width < win.innerWidth*.85 || rect.height < win.innerHeight*.85 ||
          css.display==='none' || css.visibility==='hidden' || css.pointerEvents==='none') return false;
      for (var el=frame;el&&el!==doc.body&&el!==doc.documentElement;el=el.parentNode) {
        var position = win.getComputedStyle(el).position;
        if (position==='fixed' || (position==='absolute' && rect.left<=2 && rect.top<=2)) return true;
      }
      return false;
    }
    function reclaimOverlayFocus(frame){
      frame=frame||doc.activeElement;
      if(!frame||frame===episodeHost||frame.tagName!=='IFRAME')return;
      if(trustedFrame(frame)){verifyPlayer(frame,false);return;}
      if(!api.enabled || verificationFrame(frame))return;
      // Some ads focus a small srcdoc frame inside a full-screen click catcher.
      var origin=frameSource(frame);
      if(!origin || origin.origin!==pageUrl.origin){
        for(var container=frame.parentNode;container && container!==doc.body;container=container.parentNode){
          if(!overlayCandidate(container))continue;
          var bounds=container.getBoundingClientRect();
          if(bounds.width<win.innerWidth*.85 || bounds.height<win.innerHeight*.85)continue;
          if(fullscreen())exitNative();
          if(hideOverlay(false,container,true)){
            recoverFrameFocus(frame);
            return;
          }
        }
      }
      if(unverifiedCoverFrame(frame)){
        if(frame.parentNode)scan(frame);
        else recoverFrameFocus(frame);
        return;
      }
      if(!top)return;
      var src=frame.getAttribute('src');
      if(!src||allowed(src)||verificationFrame(frame))return;
      if(frame.closest&&frame.closest('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]'))return;
      for(var el=frame;el&&el!==doc.body;el=el.parentNode){
        if(!overlayCandidate(el))continue;
        // Back would otherwise be delivered to the foreign iframe, not Saturn TV.
        recoverFrameFocus(frame);
        return;
      }
    }
    function recognizedOverlay(el){var signature=overlaySignature(el);if(signature&&learned.indexOf(signature)!==-1)return true;var frames=el.tagName==='IFRAME'?[el]:el.querySelectorAll('iframe[src]');for(var i=0;i<frames.length;i++)if(adResource(frames[i]))return true;return false;}
    function hideOverlay(automatic,scope,exact){
      if(!scope||!scope.querySelectorAll||!win.getComputedStyle)return false;
      var nodes=exact?[]:Array.prototype.slice.call(scope.querySelectorAll('div,section,aside,iframe,dialog')),best=null,z=-Infinity;if(scope.tagName)nodes.unshift(scope);
      nodes.forEach(function(el){if(!overlayCandidate(el)||(automatic&&!recognizedOverlay(el)))return;var layer=parseInt(win.getComputedStyle(el).zIndex,10)||0;if(layer>z){z=layer;best=el;}});
      if(!best)return false;
      var signature=overlaySignature(best);if(!automatic&&signature&&learned.indexOf(signature)===-1){learned.push(signature);learned=learned.slice(-30);writeJSON('saturn-overlay-rules',learned);}
      hiddenOverlays=hiddenOverlays.filter(function(item){return item.element.isConnected!==false && item.element!==best;});
      hiddenOverlays.push({element:best,style:best.getAttribute('style'),signature:signature,manual:!automatic});best.style.setProperty('display','none','important');api.popups++;watchOverlay(best);if(!automatic)report(signature?'Annuncio nascosto e ricordato.':'Annuncio nascosto per questa pagina.');return true;
    }
    function watchOverlay(el){if(!win.MutationObserver||el.__saturnOverlayWatch||insidePlayer(el)||own(el)||!el.id)return;var base=el.tagName+'|'+el.id+'|';if(!learned.some(function(rule){return rule.indexOf(base)===0;}))return;el.__saturnOverlayWatch=true;new win.MutationObserver(function(){if(autoOverlay&&api.enabled)hideOverlay(true,el);}).observe(el,{attributes:true,attributeFilter:['style','class']});}
    function scanOverlays(scope){
      if(!scope||!scope.querySelectorAll||insidePlayer(scope)||own(scope))return;
      if(learned.length){
        if(scope.tagName)watchOverlay(scope);
        Array.prototype.forEach.call(scope.querySelectorAll('div[id],section[id],aside[id],iframe[id]'),watchOverlay);
      }else if(scope.tagName!=='IFRAME' && scope.querySelector && !scope.querySelector('iframe[src]')){
        // Without saved signatures only frames can match recognizedOverlay.
        return;
      }
      if(autoOverlay&&api.enabled)hideOverlay(true,scope);
    }
    function undoOverlay(manualOnly){
      var index = hiddenOverlays.length - 1;
      while (manualOnly && index >= 0 && !hiddenOverlays[index].manual) index--;
      if (index < 0) return false;
      var item = hiddenOverlays.splice(index, 1)[0];
      setAuto(false);
      var rule = learned.indexOf(item.signature);
      if (rule !== -1) {
        learned.splice(rule, 1);
        writeJSON('saturn-overlay-rules', learned);
      }
      if (item.style === null) item.element.removeAttribute('style');
      else item.element.setAttribute('style', item.style);
      report('Annuncio ripristinato. Rimozione automatica sospesa per questa sessione.');
      return true;
    }
    function originalControl(action){
      if(action==='toggleVideo'){
        var s1=['media-play-button','.jw-icon-playback','.jw-icon-display','.jw-display-icon-display','button[aria-label*="Play" i]','button[aria-label*="Riproduci" i]','button[aria-label*="Pause" i]','button[aria-label*="Pausa" i]'];
        for(var i=0;i<s1.length;i++){var el=doc.querySelector(s1[i]);if(!el||!el.getBoundingClientRect)continue;var r=el.getBoundingClientRect();if(r.width>0&&r.height>0)return{el:el,x:r.left+r.width/2,y:r.top+r.height/2};}
        var s2=['media-player video','media-player','.jw-media','.jw-aspect','.jw-wrapper','.jwplayer','video'];
        for(var j=0;j<s2.length;j++){var vel=doc.querySelector(s2[j]);if(!vel||!vel.getBoundingClientRect)continue;var vr=vel.getBoundingClientRect();if(vr.width>0&&vr.height>0)return{el:vel,x:vr.left+vr.width/2,y:vr.top+vr.height/2};}
      }else if(action==='fullscreen'){
        var s3=['media-fullscreen-button','.jw-icon-fullscreen','button[aria-label*="Fullscreen" i]','button[aria-label*="Schermo intero" i]'];
        for(var k=0;k<s3.length;k++){var fel=doc.querySelector(s3[k]);if(!fel||!fel.getBoundingClientRect)continue;var fr=fel.getBoundingClientRect();if(fr.width>0&&fr.height>0)return{el:fel,x:fr.left+fr.width/2,y:fr.top+fr.height/2};}
      }
      return null;
    }
    function playerStatus(){var video=doc.querySelector('video');return{ready:video?video.readyState:0,paused:video?video.paused:true,time:video?Math.floor(video.currentTime||0):0,width:video?video.videoWidth||0:0,height:video?video.videoHeight||0:0,error:video&&video.error?'MediaError '+video.error.code:''};}
    function trustedFrame(frame){var url=frameSource(frame);return !!url&&frame.id==='watch-iframe'&&url.origin===playerOrigin&&!url.username&&!url.password;}
    function hit(){
      var point=protectedPoint(cursorX,cursorY);
      if(point)return point;
      if(!doc.elementFromPoint)return{el:null,x:cursorX,y:cursorY};
      var el=doc.elementFromPoint(cursorX,cursorY),x=cursorX,y=cursorY;
      if(!el)return{el:null,x:x,y:y};
      for(var i=0;el&&el.tagName==='IFRAME'&&i<5;i++){
        var frame=el,r=el.getBoundingClientRect();x-=r.left;y-=r.top;
        try{el=el.contentDocument.elementFromPoint(x,y);}catch(e){return {frame:frame,el:null,x:x,y:y};}
      }
      return {el:el,x:x,y:y};
    }
    function click(el,x,y){
      if(!el)return;
      var target=el;
      for(var i=0;target&&target!==doc&&i<10;i++,target=target.parentNode)if(/^(A|BUTTON|INPUT|TEXTAREA|SELECT|VIDEO)$/.test(target.tagName)||(target.getAttribute&&/^(button|slider)$/.test(target.getAttribute('role')||''))){el=target;break;}
      focus(el);
      if(el.dispatchEvent&&win.MouseEvent){
        if(win.PointerEvent){
          var restore=[],virtualId=2147483000;
          for(var n=el;n&&n!==doc;n=n.parentNode)['setPointerCapture','releasePointerCapture'].forEach(function(name){
            if(typeof n[name]!=='function')return;
            var node=n,original=node[name],had=Object.prototype.hasOwnProperty.call(node,name);
            try{node[name]=function(id){try{return original.call(this,id);}catch(e){if(id!==virtualId||e.name!=='NotFoundError')throw e;}};restore.push({node:node,name:name,original:original,had:had});}catch(e){}
          });
          try{['pointerdown','pointerup'].forEach(function(type){el.dispatchEvent(new win.PointerEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:virtualId,pointerType:'mouse',isPrimary:true,button:0,buttons:type==='pointerdown'?1:0,pressure:type==='pointerdown'?0.5:0}));});}
          finally{restore.forEach(function(item){if(item.had)item.node[item.name]=item.original;else delete item.node[item.name];});}
        }else ['mousedown','mouseup'].forEach(function(type){el.dispatchEvent(new win.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0,buttons:type==='mousedown'?1:0}));});
        el.dispatchEvent(new win.MouseEvent('click',{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0}));
      }
      else if(el.click)el.click();
    }
    function hover(el,x,y){if(!el||!el.dispatchEvent)return;if(win.PointerEvent)el.dispatchEvent(new win.PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y,pointerId:2147483000,pointerType:'mouse',isPrimary:true,buttons:0}));if(win.MouseEvent)el.dispatchEvent(new win.MouseEvent('mousemove',{bubbles:true,clientX:x,clientY:y}));}
    function activate(){
      var target=hit();
      if(playBehindCover(target.frame||target.el,cursorX,cursorY))return;
      if(!target.frame && seekSurface(target.el,target.x,target.y,true))return;
      if(target.frame){
        if(trustedFrame(target.frame))sendPlayer({saturnTV:1,type:'click',x:target.x,y:target.y});
        else reclaimOverlayFocus(target.frame);
      }else if(playSurface(target.el,target.x,target.y))nativePlayback();
      else if(!api.enabled||!openEpisodeTarget(target.el))click(target.el,target.x,target.y);
    }
    function move(dx,dy){
      if(!pointer&&!ensurePointer())return;var nextY=cursorY+dy;
      if(dy&&win.getComputedStyle){var el=doc.elementFromPoint(cursorX,cursorY);for(;el&&el!==doc.body;el=el.parentNode){if(el.scrollHeight>el.clientHeight+2&&/auto|scroll|overlay/.test(win.getComputedStyle(el).overflowY)){var r=el.getBoundingClientRect();if((dy>0&&nextY>r.bottom-16)||(dy<0&&nextY<r.top+16)){var old=el.scrollTop;el.scrollTop+=dy;if(el.scrollTop!==old)nextY=cursorY;}break;}}}
      if((nextY<16||nextY>win.innerHeight-35)&&win.scrollBy)win.scrollBy(0,dy);
      cursorX=Math.max(4,Math.min(win.innerWidth-32,cursorX+dx));cursorY=Math.max(16,Math.min(win.innerHeight-35,nextY));ensurePointer();
      var target=hit();if(target.frame){if(trustedFrame(target.frame)&&Date.now()-lastMove>=40){lastMove=Date.now();target.frame.contentWindow.postMessage({saturnTV:1,type:'move',x:target.x,y:target.y},'https://play.saturncdn.net');}}
      else hover(target.el,target.x,target.y);
    }
    function tick(time){
      raf=null;
      var now=Date.now();
      if(bar||fullscreen()||now-lastKey>900){stop();return;}
      var x=(held[39]?1:0)-(held[37]?1:0),y=(held[40]?1:0)-(held[38]?1:0);
      if(!x&&!y){stop();return;}
      // Short taps stay at four pixels. Ease into the cruise speed and
      // scale long sweeps to the viewport, including 1080p TV layouts.
      var elapsed=now-motionStarted;
      var ramp=Math.min(1,Math.max(0,(elapsed-100)/750));
      var cruise=Math.max(600,Math.min(1500,win.innerWidth*.47));
      var speed=(90+(cruise-90)*ramp*ramp*(3-2*ramp))*cursorSpeed/500;
      var dt=lastTick?Math.min(40,Math.max(0,time-lastTick)):0;
      lastTick=time;
      if(elapsed>=100 && dt){
        var distance=speed*dt/1000*(x&&y?Math.SQRT1_2:1);
        move(x*distance,y*distance);
      }
      raf=win.requestAnimationFrame(tick);
    }
    function arrow(code){
      lastKey=Date.now();
      var opposite={37:39,39:37,38:40,40:38}[code];
      if(held[opposite]){delete held[opposite];motionStarted=0;lastTick=0;}
      if(!motionStarted)motionStarted=lastKey;
      if(!held[code]){
        wake();
        move(code===37?-4:code===39?4:0,code===38?-4:code===40?4:0);
      }else if(lastKey-motionStarted>2500)wake();
      held[code]=true;
      if(win.requestAnimationFrame&&raf===null)raf=win.requestAnimationFrame(tick);
    }
    function editing(target){return target&&(target.isContentEditable||/^(SELECT|TEXTAREA)$/.test(target.tagName)||(target.tagName==='INPUT'&&!/^(button|submit|reset|checkbox|radio|range|image|hidden|color|file)$/i.test(target.type||'text')));}
    function leaveEditing(target){stop();if(target&&target.blur&&doc.activeElement===target)target.blur();wake();}
    function keyCode(e){if(e.key==='MediaPlayPause'||e.keyCode===179)return 10252;if(/^(Back|BrowserBack|XF86Back)$/.test(e.key||e.code))return 10009;return e.keyCode||{ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Enter:13,Escape:27,ColorF2Yellow:405,ColorF3Blue:406,MediaPlay:415,MediaPause:19,MediaPlayPause:10252,MediaStop:413,MediaFastForward:417,MediaRewind:412,FastForward:417,Rewind:412}[e.key||e.code]||0;}
    function prevent(e){e.preventDefault();e.stopImmediatePropagation();}
    function exitNative(){
      var exit=doc.exitFullscreen||doc.webkitExitFullscreen||doc.webkitCancelFullScreen;
      var video=doc.querySelector&&doc.querySelector('video');
      var frame=playerFullscreenFrame();
      playerFullscreen=false;
      stop();
      try{
        if(exit&&(doc.fullscreenElement||doc.webkitFullscreenElement||doc.webkitCurrentFullScreenElement)){
          var result=exit.call(doc);
          if(result&&result.catch)result.catch(function(){});
          return true;
        }
        if(video&&video.webkitDisplayingFullscreen&&video.webkitExitFullscreen){
          video.webkitExitFullscreen();
          return true;
        }
        var control=doc.querySelector('.jw-flag-fullscreen .jw-icon-fullscreen')||doc.querySelector('media-player[data-fullscreen] media-fullscreen-button');
        if(control){
          var r=control.getBoundingClientRect();
          click(control,r.left+r.width/2,r.top+r.height/2);
          return true;
        }
        if(frame){
          frame.contentWindow.postMessage({saturnTV:1,type:'exitFullscreen'},'https://play.saturncdn.net');
          return true;
        }
      }catch(e){}
      finally{wake();}
      return false;
    }
    function dismissCoveringAd() {
      if (!api.enabled || !doc.elementsFromPoint || !win.getComputedStyle) return false;
      var stack = doc.elementsFromPoint(win.innerWidth / 2, win.innerHeight / 2);
      for (var i = 0; i < stack.length; i++) {
        if (own(stack[i])) continue;
        if (stack[i].closest && stack[i].closest('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]')) return false;
        for (var el = stack[i]; el && el !== doc.body; el = el.parentNode) {
          if (insidePlayer(el) || editing(el)) return false;
          if (!overlayCandidate(el)) continue;
          var rect = el.getBoundingClientRect();
          if (rect.width < win.innerWidth * .85 || rect.height < win.innerHeight * .85) continue;
          if (!hideOverlay(false, el, true)) return false;
          if (fullscreen()) exitNative();
          previousFocus = null;
          close();
          wake();
          return true;
        }
        break;
      }
      return false;
    }
    // The episode is the common destination for keys from the launcher,
    // the focused document and the CDN player. Coalesce only at that point.
    var lastBack=null;
    function duplicateBack(source,repeat){
      if(repeat)return true;
      var now=Date.now();
      if(lastBack){
        var elapsed=now-lastBack.at;
        var paired=lastBack.source!==source && (source==='hardware'||lastBack.source==='hardware');
        var gap=paired?500:lastBack.released?150:400;
        if(elapsed>=0 && elapsed<gap)return true;
      }
      lastBack={source:source,at:now,released:false};
      return false;
    }
    function key(event,source){
      if(episodeHost){
        prevent(event);
        try{
          var controller=episodeHost.contentWindow.__saturnTV;
          if(controller && controller.handleKey)controller.handleKey(event,source||'host');
          else if(keyCode(event)===10009)win.location.replace(homeUrl);
        }catch(e){win.location.replace(homeUrl);}
        return;
      }
      var code=keyCode(event),target=event.target||doc.activeElement;
      if(code===10009 && duplicateBack(source||'keyboard',event.repeat)){
        prevent(event);return;
      }
      if(countdown){
        prevent(event);
        if(!event.repeat && [13,27,10009,406,413].indexOf(code)!==-1)cancelNext();
        return;
      }
      if(code===10009 && !event.repeat && !editing(target) && dismissCoveringAd()){
        prevent(event);return;
      }
      if(api.enabled && player && !top && fullscreen() && [13,415,19,10252].indexOf(code)!==-1 && doc.querySelector('video')){
        prevent(event);
        if(!event.repeat)nativePlayback();
        return;
      }
      if(fullscreen()){
        if(code===406){
          prevent(event);
          if(!event.repeat){
            exitNative();
            if(top)openAdControls();
            else if(player)win.parent.postMessage({saturnTV:1,type:'adControls'},'https://www.animesaturn.net');
          }
          return;
        }
        if(code===10009){if(!event.repeat&&exitNative()){prevent(event);return;}if(event.repeat){prevent(event);return;}}
        else if(top){
          if(code===13||code===415||code===19||code===10252){prevent(event);if(!event.repeat)playerControl('toggleVideo');}
          else if(code===37||code===39||code===412||code===417){
            prevent(event);
            var delta=(code===37||code===412)?-10:10,v=doc.querySelector&&doc.querySelector('video');
            if(v&&typeof v.currentTime==='number')v.currentTime=Math.max(0,v.currentTime+delta);
            else sendPlayer({saturnTV:1,type:'key',code:(code===37||code===412)?37:39,repeat:!!event.repeat});
          }
        }
        if(code!==10009)return;
      }
      var editTarget=editing(target)?target:editing(doc.activeElement)?doc.activeElement:null;
      if(editTarget&&(code===65376||code===65385)){leaveEditing(editTarget);return;}
      if(editTarget&&!bar){
        if(code===10009||code===27){prevent(event);leaveEditing(editTarget);return;}
        if(code===406){leaveEditing(editTarget);}
        else{if(code===13&&editTarget.tagName==='INPUT'&&!event.isComposing)win.setTimeout(function(){if(doc.activeElement===editTarget)leaveEditing(editTarget);},0);return;}
      }
      if(!top){
        if(player&&[37,38,39,40,13,10009,405,406,412,415,417,10252].indexOf(code)!==-1){prevent(event);win.parent.postMessage({saturnTV:1,type:'key',code:code,repeat:!!event.repeat},'https://www.animesaturn.net');}return;
      }
      if(code===415||code===19||code===10252){if(player||episodePage||trustedFrame(currentPlayer()))prevent(event);if(!event.repeat)playerControl('toggleVideo');return;}
      if(code===412||code===417){
        var d=(code===412)?-10:10,lv=doc.querySelector&&doc.querySelector('video');
        if(lv&&typeof lv.currentTime==='number')lv.currentTime=Math.max(0,lv.currentTime+d);
        else sendPlayer({saturnTV:1,type:'key',code:code===412?37:39,repeat:!!event.repeat});
        return;
      }
      if(code===405){prevent(event);if(!event.repeat)api.actions.filter();return;}
      if(code===406){prevent(event);if(!event.repeat)openAdControls();return;}
      if(code===10009){prevent(event);if(!event.repeat){if(!bar)switchView('main');else if(view!=='main')switchView(view==='favorite'?'favorites':'main');else close();}return;}
      if(bar){
        if([37,38,39,40,13,27].indexOf(code)===-1)return;prevent(event);
        if(code===27){close();return;}if(code===13){if(!event.repeat&&buttons.indexOf(doc.activeElement)!==-1&&!doc.activeElement.disabled){
          var action=doc.activeElement.getAttribute('data-saturn-action');
          lastAction[view]=action;
          api.actions[action]();
        }return;}
        if(buttons.indexOf(doc.activeElement)===-1){if(editing(doc.activeElement))leaveEditing(doc.activeElement);focus(buttons.filter(function(b){return !b.disabled;})[0]);return;}
        var current=doc.activeElement,selected=null,cost=Infinity;
        if(current&&current.getBoundingClientRect){var box=current.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2;buttons.forEach(function(b){if(b.disabled||b===current)return;var r=b.getBoundingClientRect(),dx=r.left+r.width/2-cx,dy=r.top+r.height/2-cy,along=code===37?-dx:code===39?dx:code===38?-dy:dy,across=code===37||code===39?Math.abs(dy):Math.abs(dx);if(along>5&&along+across*3<cost){selected=b;cost=along+across*3;}});}else{var pos=buttons.indexOf(current),step=code===37||code===38?-1:1;for(var i=0;i<buttons.length;i++){pos=(pos+step+buttons.length)%buttons.length;if(!buttons[pos].disabled){selected=buttons[pos];break;}}}
        if(selected){focus(selected);if(selected.scrollIntoView)selected.scrollIntoView({block:'nearest'});}return;
      }
      if([37,38,39,40,13].indexOf(code)===-1||!doc.elementFromPoint)return;
      prevent(event);if(code===13){wake();if(!event.repeat)activate();}else arrow(code);
    }
    api.handleKey=key;
    events.addEventListener('keydown',function(event){key(event);},true);
    doc.addEventListener('tizenhwkey',function(event){
      if(event.keyName==='back')key({keyCode:10009,target:doc.activeElement,
        preventDefault:function(){event.preventDefault();},
        stopImmediatePropagation:function(){event.stopImmediatePropagation();}
      },'hardware');
    },true);
    api.releaseKey=function(code){
      if(code===10009 && lastBack)lastBack.released=true;
      if(!held[code])return;
      delete held[code];
      if(!held[37]&&!held[38]&&!held[39]&&!held[40])stop();
    };
    events.addEventListener('keyup',function(e){
      var code=keyCode(e);
      if(episodeHost){
        try{
          var controller=episodeHost.contentWindow.__saturnTV;
          if(controller && controller.releaseKey)controller.releaseKey(code);
        }catch(error){}
      }
      api.releaseKey(code);
      if(!fullscreen()&&!editing(e.target||doc.activeElement)&&[37,38,39,40,13,10009,405,406,412,415,417,10252].indexOf(code)!==-1)prevent(e);
      if(player&&!top)win.parent.postMessage({saturnTV:1,type:'keyup',code:code},'https://www.animesaturn.net');
    },true);
    events.addEventListener('blur',function(event){stop();if((top||player)&&event.target===win)win.setTimeout(function(){reclaimOverlayFocus();scheduleFocusCheck();},0);},true);
    function reportFullscreen(){if(player&&!top)win.parent.postMessage({saturnTV:1,type:'fullscreen',active:fullscreen()},'https://www.animesaturn.net');}
    function onFullscreenChange(){
      stop();playerFullscreen=false;
      var element=doc.fullscreenElement||doc.webkitFullscreenElement||doc.webkitCurrentFullScreenElement;
      if(api.enabled && (foreignFrame(element) || (element&&element.tagName==='IFRAME'&&unverifiedCoverFrame(element)))){
        exitNative();
        recoverFrameFocus(element);
      }
      ensurePointer();wake();reportFullscreen();
    }
    doc.addEventListener('fullscreenchange',onFullscreenChange);
    doc.addEventListener('webkitfullscreenchange',onFullscreenChange);
    if(win.addEventListener)win.addEventListener('message',function(event){
      var data=event.data;
      if(!data)return;
      if(top && episodePage && data.as==='as-embed' && data.type==='ended'){
        var sourceFrame=currentPlayer();
        if(sourceFrame && event.source===sourceFrame.contentWindow){
          // Never let a redirected frame trigger the site's immediate Autonext.
          event.stopImmediatePropagation();
          if(trustedFrame(sourceFrame) && event.origin===playerOrigin)startNext();
        }
        return;
      }
      if(data.saturnTV!==1)return;
      if(top){var frame=doc.querySelector&&doc.querySelector('iframe#watch-iframe');if(!trustedFrame(frame)||event.source!==frame.contentWindow||event.origin!=='https://play.saturncdn.net')return;
        if(data.type==='probeReply'&&playerProbe&&playerProbe.frame===frame&&playerProbe.source===event.source&&playerProbe.id===data.id){
          playerProbe.ready=true;
          if(frame.__saturnPointer!==undefined){
            frame.style.pointerEvents=frame.__saturnPointer;
            delete frame.__saturnPointer;
          }
          handOffPlayback();
          if(win.clearTimeout)win.clearTimeout(playerProbe.timer);
          playerProbe.timer=null;
        }
        else if(data.type==='ready'){
          if(playerProbe && !playerProbe.ready)verifyPlayer(frame,true);
          handOffPlayback();
          settingsSync();syncEasyLists(Array.isArray(data.easyVersions)?data.easyVersions:null);var queued=pendingPlayer;pendingPlayer=[];queued.forEach(function(item){if(Date.now()-item.time<5000&&item.page===win.location.href)sendPlayer(item.data);});}
        else if(data.type==='playResult'){
          var requestedMenu=playbackRequest && playbackRequest.menu;
          if(data.playId!==undefined){
            if(!playbackRequest || data.playId!==playbackRequest.id || event.source!==playbackRequest.source)return;
            finishPlaybackRequest();
          }
          if(data.success===false)playbackFailure(frame);
          else if(data.success===true && data.playId!==undefined && bar && bar===requestedMenu && view==='main')close();
        }
        else if(data.type==='playing')rememberPlayback();
        else if(data.type==='ended')startNext();
        else if(data.type==='introResult'){
          if(data.success===true)close();
          else report('Video non pronto o tempo rimasto insufficiente.');
        }
        else if(data.type==='adControls')recoverFrameFocus(frame);
        else if(data.type==='fullscreen'){playerFullscreen=data.active===true?frame.contentWindow:false;if(pointer)pointer.style.display=(bar||fullscreen())?'none':'block';}
        else if(data.type==='controlResult'){
          if(data.action==='status'){var state=data.status||{};report('Lettore del sito · '+(state.paused?'pausa':'play')+' · pronto '+state.ready+' · '+state.time+' s · '+state.width+'×'+state.height+(state.error?' · '+state.error:''));}
          else if(!data.found)report('Controllo del sito non disponibile: apri o attendi la puntata.');
          else if(typeof data.x==='number'&&typeof data.y==='number'&&isFinite(data.x)&&isFinite(data.y)){close();var r=frame.getBoundingClientRect();cursorX=Math.max(4,Math.min(win.innerWidth-32,r.left+data.x));cursorY=Math.max(16,Math.min(win.innerHeight-35,r.top+data.y));focus(frame);wake();}
        }
        else if(data.type==='utilityResult'){
          if(typeof data.canUndo==='boolean')undoInFrame=data.canUndo;
          if(data.action==='undoOverlay'&&data.success===true){setAuto(false);settingsSync();}
          refreshLabels();report(data.message||'Operazione completata.');
        }
        else if(data.type==='key'&&[37,38,39,40,13,10009,405,406,412,415,417,10252].indexOf(data.code)!==-1)key({keyCode:data.code,target:frame,repeat:!!data.repeat,preventDefault:function(){},stopImmediatePropagation:function(){}},'player');
        else if(data.type==='keyup')api.releaseKey(data.code);
      }else if(player&&event.source===win.parent&&event.origin==='https://www.animesaturn.net'){
        if(data.type==='skipIntro'){
          win.parent.postMessage({saturnTV:1,type:'introResult',success:seekIntro(data.seconds)},'https://www.animesaturn.net');
          return;
        }
        if(data.type==='autoStart' && typeof data.expires==='number' && data.expires<=Date.now()+60000){
          autoStartUntil=data.expires;
          tryAutoStart();
          return;
        }
        if(data.type==='easyList'){
          var index=data.index;
          if(index!==0&&index!==1)return;
          if(easySnapshots[index]&&data.snapshot&&data.snapshot.updatedAt<=easySnapshots[index].updatedAt)return;
          var snapshot=compileEasySnapshot(data.snapshot);
          if(snapshot)saveEasySnapshot(index,snapshot);
          return;
        }
        if(data.type==='probe'&&typeof data.id==='number'){
          win.parent.postMessage({saturnTV:1,type:'probeReply',id:data.id},'https://www.animesaturn.net');
          return;
        }
        if(data.type==='settings'){if(typeof data.enabled==='boolean'){api.enabled=data.enabled;try{win.sessionStorage.setItem('saturn-disabled',api.enabled?'0':'1');}catch(e){}}var domains=validateDomains(data.adDomains);if(domains){extraDomains=domains;scan(doc);}if(typeof data.autoOverlay==='boolean')setAuto(data.autoOverlay);return;}
        if(data.type==='exitFullscreen'){if(fullscreen())exitNative();reportFullscreen();return;}
        if(data.type==='uiControl'){
          if(data.action==='status'){win.parent.postMessage({saturnTV:1,type:'controlResult',action:'status',status:playerStatus()},'https://www.animesaturn.net');return;}
          if(data.action!=='toggleVideo'&&data.action!=='fullscreen')return;
          if(api.enabled && data.action==='toggleVideo'){nativePlayback(data.playId);return;}
          var control=originalControl(data.action);if(control)click(control.el,control.x,control.y);
          if(data.action==='fullscreen'&&win.setTimeout)win.setTimeout(reportFullscreen,120);
          win.parent.postMessage({saturnTV:1,type:'controlResult',action:data.action,found:!!control,x:control?control.x:0,y:control?control.y:0},'https://www.animesaturn.net');return;
        }
        if(data.type==='utility'){
          var success=false;if(data.action==='overlay')success=hideOverlay(false,doc);else if(data.action==='undoOverlay')success=undoOverlay(data.manualOnly===true);else return;
          win.parent.postMessage({saturnTV:1,type:'utilityResult',action:data.action,success:success,canUndo:canUndoManual(),message:success?(data.action==='overlay'?'Annuncio nascosto.':'Annuncio ripristinato.'):data.action==='overlay'?'Nessun annuncio sovrapposto trovato.':'Nessuna rimozione da annullare.'},'https://www.animesaturn.net');return;
        }
        if(data.type==='key'&&typeof data.code==='number'){
          if(data.code===415||data.code===19||data.code===10252){if(api.enabled){nativePlayback(data.playId);return;}var c=originalControl('toggleVideo');if(c)click(c.el,c.x,c.y);}
          else{var kt=doc.querySelector('.jwplayer,video,[role=slider]')||doc.activeElement||doc.body;if(kt&&kt.dispatchEvent&&win.KeyboardEvent){try{kt.dispatchEvent(new win.KeyboardEvent('keydown',{keyCode:data.code,which:data.code,bubbles:true,cancelable:true}));}catch(e){}}}
          return;
        }
        if((data.type!=='move'&&data.type!=='click')||typeof data.x!=='number'||typeof data.y!=='number'||!isFinite(data.x)||!isFinite(data.y)||data.x<0||data.y<0||data.x>win.innerWidth||data.y>win.innerHeight)return;
        var el=doc.elementFromPoint(data.x,data.y);
        if(data.type==='move'){hover(el,data.x,data.y);return;}
        if(seekSurface(el,data.x,data.y,true)){playbackResult(data.playId,null);return;}
        if(playSurface(el,data.x,data.y)){nativePlayback(data.playId);return;}
        if(data.playId!==undefined)playbackResult(data.playId,null);
        click(el,data.x,data.y);
      }
    },true);
    doc.addEventListener('load',function(event){
      var frame=event.target;
      if(!frame||frame.tagName!=='IFRAME')return;
      if(frame.id==='watch-iframe'){
        cancelNext();finished=false;
        playerFullscreen=false;undoInFrame=false;ensurePointer();refreshLabels();
        if(trustedFrame(frame)){protectPlayerFrame(frame,false);verifyPlayer(frame,true);settingsSync();}
      }
      if(frame===doc.activeElement){reclaimOverlayFocus(frame);scheduleFocusCheck();}
    },true);
    scan(doc);ensurePointer();scheduleFocusCheck();
    events.addEventListener('focus',scheduleFocusCheck,true);
    if(top){
      // Late injection may miss both DOMContentLoaded and the iframe's ready message.
      if(autoStartUntil || (win!==win.top && episodePage)){
        var existing=currentPlayer();
        if(trustedFrame(existing))verifyPlayer(existing,true);
        else if(autoStartUntil)tryAutoStart();
      }
      settingsSync();
      if(siteHost(host))updateAdRules();
      if(doc.readyState&&doc.readyState!=='loading')startEasyListRefresh();
    }
    else if(player){
      var playerReady=function(){
        var versions=easySnapshots.map(function(snapshot){return snapshot?snapshot.updatedAt:0;});
        win.parent.postMessage({saturnTV:1,type:'ready',easyVersions:versions},'https://www.animesaturn.net');
      };
      if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',playerReady);
      else playerReady();
    }
    function resumePage(){
      stop();
      lastBack=null;
      scan(doc);
      var active=doc.activeElement;
      // The WindowProxy can survive suspension even when the player document changed.
      if(top && trustedFrame(active))verifyPlayer(active,true);
      else reclaimOverlayFocus(active);
      scheduleFocusCheck();
      if(top){settingsSync();startEasyListRefresh();wake();}
    }
    doc.addEventListener('visibilitychange',function(){
      if(doc.visibilityState==='visible')resumePage();
      else {finishPlaybackRequest();stop();stopFocusChecks();cancelNext();autoStartUntil=0;}
    });
    events.addEventListener('pageshow',function(event){if(event.persisted)resumePage();});
    return api;
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={hostBlocked:hostBlocked,install:install};else install(root);
}(typeof window==='undefined'?this:window));
