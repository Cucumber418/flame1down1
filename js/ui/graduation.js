/* 商学院的毕业照。构图可联机同步，成片在本机生成。 */
var HSGRADUATION = (function () {
  'use strict';
  var A = HSACC, C = CLOUD, W = WARDROBE, esc = HSUI.esc;
  var locations = W.PHOTO_BACKDROPS, endpoint = '/api/graduation';
  var studio, invitation, shutter = new Audio('audio/graduation_shutter.mp3');
  var defaultCamera = { x:50, y:50, zoom:1 };
  var limit = function (n, a, b) { return Math.max(a, Math.min(n, b)); };

  function button(key, label, opt) {
    opt = opt || {};
    return '<button type="button" class="grad-btn' + (opt.primary ? ' grad-primary' : '') + '" data-grad="' + key + '"' +
      (opt.value == null ? '' : ' data-val="' + esc(String(opt.value)) + '"') +
      (opt.on == null ? '' : ' aria-pressed="' + opt.on + '"') + (opt.disabled ? ' disabled' : '') + '>' + esc(label) + '</button>';
  }
  function status(s, message) { s.message.textContent = message || ''; }
  function localPlayer() {
    var a = A.acc();
    return { user:C.user() || 'local', name:a.name, gender:a.gender, outfit:W.outfit(a), pose:{ x:50, y:77, zoom:1 }, mons:[] };
  }
  function mine(s) { return s.frame.players.find(function (p) { return p.user === s.user; }); }
  function host(s) { return !s.frame.id || s.frame.host === s.user; }
  function playShutter() {
    shutter.currentTime = 0;
    shutter.volume = Math.min(1, (window.HSAUDIO ? HSAUDIO.vol() : .75) * 1.15);
    if (shutter.volume) shutter.play().catch(function () {});
  }
  function actors(frame) {
    return frame.players.flatMap(function (p) {
      var prefix = 'p:' + p.user;
      return [{ key:prefix, user:p.user, name:p.name, player:p, pose:p.pose }].concat(p.mons.map(function (m) {
        return { key:prefix + ':m:' + m.u, user:p.user, mon:m.u, name:m.name, img:m.img, stage:m.stage, pose:m.pose };
      }));
    });
  }
  function place(el, pose) {
    el.style.setProperty('--px', pose.x + '%');
    el.style.setProperty('--py', pose.y + '%');
    el.style.setProperty('--pz', pose.zoom);
    el.toggleAttribute('data-face-left',pose.facing === 'left');
  }
  function drawStage(el, frame, selected) {
    var all = actors(frame).sort(function (a,b) { return a.pose.y - b.pose.y; });
    el.innerHTML = '<div class="grad-composition"><img class="grad-backdrop" alt="" draggable="false" src="' + esc(BG[frame.backdrop]) + '">' + all.map(function (a) {
      var art = a.player ? HSWARDROBE.figureHTML(a.player, a.player.outfit) : '<img alt="" draggable="false" src="' + esc(a.img) + '">';
      return '<div class="grad-actor ' + (a.player ? 'grad-person' : 'grad-mon') + '" data-subject="' + esc(a.key) +
        '" data-stage="' + (a.stage || 0) + '"' + (a.key === selected ? ' data-active' : '') + '>' + art + '</div>';
    }).join('') + '</div>';
    place(el.firstElementChild, frame.camera);
    all.forEach(function (a, i) { place(el.firstElementChild.children[i + 1], a.pose); });
  }
  function selection(s) { return actors(s.frame).find(function (a) { return a.key === s.selected; }); }
  function editable(s, subject) { return subject ? host(s) || subject.user === s.user : host(s); }
  function settings(s) {
    var chosen = selection(s), pose = chosen ? chosen.pose : s.frame.camera;
    var disabled = editable(s,chosen) ? '' : ' disabled';
    var facing = chosen && chosen.mon != null ? '<label class="grad-subject">精灵朝向<select data-grad-facing' + disabled + '>' +
      '<option value="right">朝右</option><option value="left"' + (pose.facing === 'left' ? ' selected' : '') + '>朝左</option></select></label>' : '';
    var fields = [{ key:'x', name:'左右', min:chosen ? 2 : 15, max:chosen ? 98 : 85 },
      { key:'y', name:'上下', min:chosen ? 2 : 15, max:chosen ? 98 : 85 },
      { key:'zoom', name:'缩放', min:chosen ? .45 : 1, max:chosen ? 2.2 : 2.4, step:.05 }];
    s.controls.innerHTML = '<label class="grad-subject">调整对象<select data-grad-subject><option value="">整张取景</option>' + actors(s.frame).map(function (a) {
      return '<option value="' + esc(a.key) + '"' + (a.key === s.selected ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    }).join('') + '</select></label><div class="grad-sliders">' + fields.map(function (f) {
      return '<label>' + f.name + '<input type="range" data-grad-pose="' + f.key + '" min="' + f.min + '" max="' + f.max +
        '" step="' + (f.step || 1) + '" value="' + pose[f.key] + '"' + disabled + '></label>';
    }).join('') + '</div>' + facing;
  }
  function tools(s) {
    s.toolbar.innerHTML = (host(s) ? button('locations','拍照位置') : '') + button('mons','选精灵') +
      (!s.first ? button('outfit','换装') : '') + (!s.first && host(s) && C.user() ? button('invite','邀请合照') : '') +
      (s.frame.id ? button('leave',host(s) ? '结束合照' : '退出合照') : '') +
      (host(s) ? button('snap','拍照', { primary:true, disabled:s.busy }) : '');
    s.subtitle.textContent = s.frame.id ? s.frame.players.map(function (p) { return p.name; }).join(' · ') :
      s.first ? '选好位置，拍一张毕业照。最多可带 3 只精灵。' : '爱丁堡商学院';
  }
  function render(s) {
    if (studio !== s || s.drag) return;
    if (s.selected && !selection(s)) s.selected = '';
    drawStage(s.stage, s.frame, s.selected);
    settings(s);
    tools(s);
  }
  function setPanel(s, title, body, opt) {
    s.panel.innerHTML = '<section class="grad-sheet-card"><header><h3>' + esc(title) + '</h3>' +
      (!opt ? button('back','返回') : '') + '</header><div class="grad-sheet-body">' + body + '</div></section>';
    s.panel.hidden = false;
    var focus = s.panel.querySelector('button,select,input');
    if (focus) focus.focus({ preventScroll:true });
  }
  function back(s) {
    s.panel.hidden = true;
    s.grab = '';
    s.dialog.querySelector('.grad-stage').focus({ preventScroll:true });
  }
  function selectLocations(s) {
    setPanel(s, '选一个拍照位置', '<div class="grad-location-grid">' + Object.keys(locations).map(function (k) {
      return '<button type="button" class="grad-place" data-grad="pick-location" data-val="' + k + '" aria-pressed="' +
        (s.frame.backdrop === k) + '"><img src="' + esc(BG[k]) + '" alt=""><b>' + locations[k] + '</b></button>';
    }).join('') + '</div>', s.first && !s.started);
  }
  function selectMons(s) {
    var own = mine(s).mons.map(function (m) { return m.u; });
    s.picks = own.slice();
    var list = A.acc().mons.filter(function (m) { return SPMAP[m.sid]; }).map(function (m) {
      var f = A.view(m);
      return { u:m.u, img:f.img, name:f.name };
    }).filter(function (m) { return m.img; });
    setPanel(s, '选择入镜精灵', (list.length ? '<div class="grad-mon-grid">' + list.map(function (m) {
      return '<button type="button" class="grad-mon-choice" data-grad="toggle-mon" data-val="' + m.u + '" aria-pressed="' +
        (own.indexOf(m.u) >= 0) + '"><img src="' + esc(m.img) + '" alt="" loading="lazy"><span>' + esc(m.name) + '</span></button>';
    }).join('') + '</div>' : '<p>可以直接拍照。</p>') + '<footer><span data-grad-count>已选 ' +
      own.length + ' / 3</span>' + button('apply-mons',own.length ? '确定' : '不带精灵', { primary:true }) + '</footer>');
    s.grab = 'mons';
  }
  function selectOutfit(s) {
    var current = mine(s).outfit;
    setPanel(s, '这张照片穿什么', '<form class="grad-wardrobe">' + HSWARDROBE.photoSlots(A.acc()).map(function (slot) {
      var worn = current[slot.key] === undefined ? W.STARTER[slot.key]?.id : current[slot.key];
      return '<label>' + slot.name + '<select name="' + slot.key + '">' + (slot.fixed ? '' : '<option value="">不穿戴</option>') +
        slot.choices.map(function (item) { return '<option value="' + item.id + '"' + (worn === item.id ? ' selected' : '') + '>' + esc(item.name) + '</option>'; }).join('') + '</select></label>';
    }).join('') + '</form><footer>' + button('apply-outfit','换好啦', { primary:true }) + '</footer>');
    s.grab = 'outfit';
  }
  async function listInvites(s) {
    setPanel(s, '邀请在线好友', '<p>正在查找在线好友…</p>');
    s.grab = 'invite';
    try {
      var r = await C.api('GET','/api/players');
      if (r._code !== 200) throw Error();
      if (studio !== s || s.grab !== 'invite') return;
      s.online = (r.players || []).filter(function (p) { return p.online && !p.me && !p.busy; });
      showInvites(s);
    } catch (err) { if (studio === s) status(s,'在线好友列表暂时读不到，请再试一次。'); }
  }
  function showInvites(s) {
    var joined = s.frame.players.map(function (p) { return p.user; });
    setPanel(s, '邀请在线好友', s.online.length ? '<ul class="grad-online">' + s.online.map(function (p) {
      var text = joined.includes(p.user) ? '已加入' : (s.frame.invites || []).includes(p.user) ? '已邀请' : '邀请';
      return '<li><span>' + esc(p.name || p.user) + '</span>' + button('send-invite',text,{ value:p.user, disabled:text !== '邀请' }) + '</li>';
    }).join('') + '</ul>' : '<p>现在没有可以邀请的在线好友。</p>');
  }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function localPose(p, ids) {
    return W.photoMons(A.acc(), ids).map(function (m,i) {
      var old = p.mons.find(function (n) { return n.u === m.u; });
      return Object.assign(m, { pose:old ? old.pose : { x:limit(p.pose.x + [-12,12,-24][i],2,98), y:83 + i % 2 * 3, zoom:1 } });
    });
  }
  async function request(data) {
    var r = await C.api(data ? 'POST' : 'GET', endpoint, data);
    if (!r.ok) throw Error(r.error || '连不上拍照房间，请重试。');
    return r.room;
  }
  function receive(s, room, recovering) {
    if (studio !== s || (room && s.frame.id === room.id && s.frame.version > room.version)) return;
    if (!room) {
      if (!s.frame.id) return;
      var own = mine(s) || localPlayer();
      s.frame = { backdrop:s.frame.backdrop, camera:s.frame.camera, players:[own] };
      s.remote = false;
      status(s,'合照已结束，可以继续单独拍照。');
      render(s);
      if (s.grab === 'invite') back(s);
      return;
    }
    var changed = room.id !== s.frame.id || room.version !== s.frame.version;
    if (room.id !== s.frame.id) s.seen = 0;
    s.remote = true;
    if (changed || recovering) s.frame = room;
    if (changed || recovering) render(s);
    if (s.grab === 'invite' && changed && s.online) showInvites(s);
    if (room.photo && room.photo.seq > s.seen && room.photo.players.some(function (p) { return p.user === s.user; })) {
      s.seen = room.photo.seq;
      take(s, room.photo, true);
    }
  }
  async function send(s, data) {
    if (s.busy || studio !== s) return false;
    s.busy = true;
    try {
      var room = await request(Object.assign({ id:s.frame.id }, data));
      receive(s, room);
      return true;
    } catch (error) { if (studio === s) { status(s,error.message); render(s); } return false; }
    finally { s.busy = false; if (studio === s) tools(s); }
  }
  async function refresh(s) {
    if (!s.remote || s.busy || s.reading || s.drag || s.adjusting || studio !== s) return;
    s.reading = true;
    try { receive(s, await request()); }
    catch (err) { /* 临时断线时保留当前构图，等下一次同步。 */ }
    finally { s.reading = false; }
  }
  async function invitePlayer(s, user) {
    if (!s.frame.id) {
      await C.flush();
      var p = mine(s), frame = copy(s.frame);
      if (!await send(s, { action:'open', backdrop:frame.backdrop, camera:frame.camera, outfit:p.outfit,
        mons:p.mons.map(function (m) { return m.u; }), layout:[{ pose:p.pose }].concat(p.mons.map(function (m) { return { u:m.u, pose:m.pose }; })) })) return;
    }
    if (await send(s,{ action:'invite', user:user })) status(s,'合照邀请已发出。');
  }
  async function changeCast(s, ids, outfit) {
    var p = mine(s);
    if (s.frame.id) {
      await C.flush();
      if (!await send(s, { action:'cast', mons:ids, outfit:outfit })) return;
    } else { p.mons = localPose(p, ids); p.outfit = outfit; render(s); }
    back(s);
  }
  function savePose(s, target, pose) {
    if (s.frame.id) send(s,{ action:'move', camera:!target, user:target && target.user, mon:target && target.mon, pose:pose });
  }
  function adjust(s, target, next) {
    var pose = Object.assign(target ? target.pose : s.frame.camera, next);
    var frame = s.stage.firstElementChild;
    var el = target ? Array.from(frame.children).find(function (node) { return node.dataset.subject === target.key; }) : frame;
    if (el) place(el, pose);
  }
  function startDrag(s, e) {
    if (s.busy || e.button !== 0) return;
    var elem = e.target.closest('[data-subject]');
    s.selected = elem ? elem.dataset.subject : '';
    Array.from(s.stage.querySelectorAll('[data-subject]')).forEach(function (el) { el.toggleAttribute('data-active', el === elem); });
    var target = selection(s);
    settings(s);
    if (!editable(s,target)) return;
    s.drag = { id:e.pointerId, x:e.clientX, y:e.clientY, pose:copy(target ? target.pose : s.frame.camera), subject:s.selected, moved:false };
    s.stage.setPointerCapture(e.pointerId);
  }
  function moveDrag(s, e) {
    var d = s.drag;
    if (!d || d.id !== e.pointerId) return;
    var rect = (d.subject ? s.stage.firstElementChild : s.stage).getBoundingClientRect(), lim = d.subject ? 2 : 15;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx,dy) < 3) return;
    d.moved = true;
    adjust(s, selection(s), { x:limit(d.pose.x + dx * 100 / rect.width,lim,100-lim),
      y:limit(d.pose.y + dy * 100 / rect.height,lim,100-lim), zoom:d.pose.zoom });
  }
  function stopDrag(s,e) {
    if (!s.drag || s.drag.id !== e.pointerId) return;
    var d = s.drag, target = selection(s);
    s.drag = null;
    if (d.moved) savePose(s,target,copy(target ? target.pose : s.frame.camera));
    render(s);
  }
  function compose(frame) {
    var plate = document.createElement('div');
    plate.className = 'grad-stage grad-export';
    document.body.appendChild(plate);
    drawStage(plate, frame, '');
    var imgs = Array.from(plate.querySelectorAll('img'));
    return LOADER.decodeImages(imgs.map(function (img) { return img.src; })).then(function () {
      return Promise.all(imgs.map(function (img) { return img.decode(); }));
    }).then(function () {
      var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      canvas.width = 1536; canvas.height = 1024;
      var bounds = plate.getBoundingClientRect(), ratio = canvas.width / bounds.width;
      imgs.forEach(function (img) {
        var r = img.getBoundingClientRect(), x = (r.left - bounds.left) * ratio, y = (r.top - bounds.top) * ratio;
        var w = r.width * ratio, h = r.height * ratio;
        if (!w || !h) return;
        ctx.save();
        // 保持蒙在牛尉衣领上的头部图层与试穿预览一致。
        var bottom = parseFloat(getComputedStyle(img).getPropertyValue('--wardrobe-clip-bottom')) || 0;
        if (bottom) { ctx.beginPath(); ctx.rect(x,y,w,h*(100-bottom)/100); ctx.clip(); }
        if (img.parentElement.classList.contains('grad-mon')) {
          var fit = Math.min(w/img.naturalWidth,h/img.naturalHeight), width = img.naturalWidth*fit, height = img.naturalHeight*fit;
          if (img.parentElement.hasAttribute('data-face-left')) { ctx.translate(2*x+w,0); ctx.scale(-1,1); }
          ctx.drawImage(img,x+(w-width)/2,y+h-height,width,height);
        } else ctx.drawImage(img,x,y,w,h);
        ctx.restore();
      });
      return new Promise(function (resolve,reject) {
        canvas.toBlob(function (blob) { if (blob) resolve(blob); else reject(Error('照片没有生成，请再拍一次。')); },'image/png');
      });
    }).finally(function () { plate.remove(); });
  }
  function showPhoto(s) {
    setPanel(s,'照片洗好啦','<figure class="grad-print"><img src="' + s.url + '" alt="刚拍下的照片"><figcaption>爱丁堡 · ' +
      locations[s.latest.backdrop] + '</figcaption></figure>' + (s.reward ? '<p class="grad-reward">已领取学士帽和毕业袍，可在储存穿戴。</p>' : '') +
      '<footer>' + (s.claim ? button('claim','领取毕业套装') : '') + button('download','保存到本地',{primary:true}) + '</footer>');
    s.grab = 'photo';
  }
  function claim(s) {
    if (!s.claim || s.claiming) return;
    s.claiming = true;
    A.graduationTx(s.claim, function () {
      if (studio !== s) return;
      s.claim = null; s.claiming = false; s.reward = true; s.first = false;
      status(s,'毕业套装已放进储存。'); render(s);
      if (s.grab === 'photo' && s.url) showPhoto(s);
    }, function (message) {
      if (studio !== s) return;
      s.claiming = false;
      status(s, message || '照片已生成，可以再试一次领取。');
    });
  }
  async function take(s, frame, shared) {
    if (studio !== s) return;
    var generation = ++s.generation;
    s.taking = true;
    if (!shared || !host(s)) playShutter();
    s.stage.classList.remove('grad-flash');
    void s.stage.offsetWidth;
    s.stage.classList.add('grad-flash');
    status(s,'正在洗印照片…');
    try {
      var blob = await compose(frame);
      if (studio !== s || generation !== s.generation) return;
      if (s.url) URL.revokeObjectURL(s.url);
      s.blob = blob; s.url = URL.createObjectURL(blob); s.latest = frame;
      var player = frame.players.find(function (p) { return p.user === s.user; });
      s.claim = s.first && player ? { backdrop:frame.backdrop, mons:player.mons.map(function (m) { return m.u; }) } : null;
      status(s,''); showPhoto(s);
      if (s.claim) claim(s);
    } catch (error) { if (studio === s) status(s,'有贴图尚未加载，等一会再拍一次吧。'); }
    finally { if (generation === s.generation) s.taking = false; }
  }
  function savePhoto(s) {
    if (!s.url) return;
    var name = '荆楚号-' + locations[s.latest.backdrop] + '-' + new Date().toISOString().slice(0, 10) + '.png';
    if (navigator.canShare && navigator.share && matchMedia('(pointer: coarse)').matches) {
      var files = [new File([s.blob],name,{ type:'image/png' })];
      if (navigator.canShare({ files:files })) {
        navigator.share({ files:files }).catch(function (error) {
          if (error.name !== 'AbortError') status(s,'可以长按成片保存图片。');
        });
        return;
      }
    }
    var link = document.createElement('a');
    link.href = s.url;
    link.download = name;
    document.body.appendChild(link); link.click(); link.remove();
  }
  async function close(s) {
    if (studio !== s) return;
    studio = null;
    clearInterval(s.timer);
    s.dialog.close(); s.dialog.remove();
    if (s.url) URL.revokeObjectURL(s.url);
    if (s.opener && s.opener.isConnected) s.opener.focus({preventScroll:true});
    if (s.frame.id && s.user === C.user()) request({action:'close',id:s.frame.id}).catch(function () {});
  }
  async function clicked(s, e) {
    var b = e.target.closest('[data-grad]');
    if (!b) return;
    var val = b.dataset.val, op = b.dataset.grad, p = mine(s);
    if (op === 'close') { close(s); return; }
    if (op === 'back') { back(s); return; }
    if (!p) return;
    if (op === 'locations') selectLocations(s);
    else if (op === 'mons') selectMons(s);
    else if (op === 'outfit') selectOutfit(s);
    else if (op === 'invite') listInvites(s);
    else if (op === 'send-invite') invitePlayer(s,val);
    else if (op === 'claim') claim(s);
    else if (op === 'download') savePhoto(s);
    else if (op === 'leave') await send(s,{action:'close'});
    else if (op === 'pick-location') {
      if (s.frame.id) { if (!await send(s,{action:'backdrop',backdrop:val})) return; }
      else { s.frame.backdrop = val; render(s); }
      back(s);
      if (s.first && !s.started) { s.started = true; selectMons(s); }
    } else if (op === 'toggle-mon') {
      var id = +val, i = s.picks.indexOf(id);
      if (i >= 0) s.picks.splice(i,1);
      else if (s.picks.length < 3) s.picks.push(id);
      else { status(s,'每位玩家最多带 3 只精灵。'); return; }
      b.setAttribute('aria-pressed',i < 0);
      s.panel.querySelector('[data-grad-count]').textContent = '已选 ' + s.picks.length + ' / 3';
      s.panel.querySelector('[data-grad=apply-mons]').textContent = s.picks.length ? '确定' : '不带精灵';
      status(s,'');
    } else if (op === 'apply-mons') {
      await changeCast(s,s.picks,p.outfit);
    } else if (op === 'apply-outfit') {
      var outfit = {};
      s.panel.querySelectorAll('.grad-wardrobe select').forEach(function (field) { outfit[field.name] = field.value || null; });
      await changeCast(s,p.mons.map(function (m) { return m.u; }),outfit);
    } else if (op === 'snap' && !s.taking && !s.claiming) {
      if (s.frame.id) { playShutter(); await send(s,{ action:'snap' }); }
      else take(s,copy(s.frame),false);
    }
  }
  function boot(opener, room) {
    if (!A.ready() || A.inBattle() || studio) return;
    var p = localPlayer(), first = !W.graduated(A.acc());
    if (first) p.outfit = Object.assign({},W.PHOTO_UNIFORM);
    var dlg = document.createElement('dialog');
    dlg.id = 'graduation-studio'; dlg.className = 'grad-dialog'; dlg.setAttribute('aria-labelledby','grad-title');
    dlg.innerHTML = '<header class="grad-head"><div><h2 id="grad-title">爱丁堡留影</h2><p class="grad-caption"></p></div>' + button('close','关闭') +
      '</header><div class="grad-workbench"><div class="grad-view"><div class="grad-stage" tabindex="-1" aria-label="照片取景框"></div></div>' +
      '<section class="grad-adjust" aria-label="构图工具"></section></div><div class="grad-toolbar"></div><p class="grad-status" role="status"></p>' +
      '<div class="grad-sheet" hidden></div>';
    var s = studio = { dialog:dlg, opener:opener, user:p.user, first:first, grab:'', generation:0, seen:0, selected:'p:'+p.user,
      frame:{ backdrop:W.PHOTO_SCENE, camera:Object.assign({},defaultCamera), players:[p] }, stage:dlg.querySelector('.grad-stage'),
      panel:dlg.querySelector('.grad-sheet'), message:dlg.querySelector('.grad-status'), toolbar:dlg.querySelector('.grad-toolbar'),
      subtitle:dlg.querySelector('.grad-caption'), controls:dlg.querySelector('.grad-adjust') };
    document.body.appendChild(dlg);
    dlg.showModal();
    dlg.addEventListener('click',function (e) { clicked(s,e); });
    dlg.addEventListener('cancel',function (e) { e.preventDefault(); if (!s.panel.hidden && (s.started || !s.first)) back(s); else close(s); });
    dlg.addEventListener('keydown',function (e) { e.stopPropagation(); });
    dlg.addEventListener('change',function (e) {
      if (e.target.matches('[data-grad-subject]')) { s.selected = e.target.value; render(s); return; }
      if (s.busy) return;
      var subject = selection(s);
      if (e.target.matches('[data-grad-facing]')) {
        if (!subject || subject.mon == null || !editable(s,subject)) return;
        var next = Object.assign({},subject.pose,{ facing:e.target.value });
        if (s.frame.id) savePose(s,subject,next);
        else adjust(s,subject,next);
        return;
      }
      if (!e.target.matches('[data-grad-pose]')) return;
      s.adjusting = false;
      if (editable(s,subject)) savePose(s,subject,copy(subject ? subject.pose : s.frame.camera));
    });
    dlg.addEventListener('input',function (e) {
      if (!e.target.matches('[data-grad-pose]') || s.busy) return;
      s.adjusting = true;
      var subject = selection(s), pose = copy(subject ? subject.pose : s.frame.camera);
      if (editable(s,subject)) { pose[e.target.dataset.gradPose] = +e.target.value; adjust(s,subject,pose); }
    });
    dlg.addEventListener('focusout',function () { s.adjusting = false; });
    s.stage.addEventListener('pointerdown',function (e) { startDrag(s,e); });
    s.stage.addEventListener('pointermove',function (e) { moveDrag(s,e); });
    s.stage.addEventListener('pointerup',function (e) { stopDrag(s,e); });
    s.stage.addEventListener('pointercancel',function (e) { stopDrag(s,e); });
    s.timer = setInterval(function () {
      if ((C.user() || 'local') !== s.user || !A.ready() || A.inBattle()) { close(s); return; }
      refresh(s);
    },3800);
    if (room) { s.started = true; receive(s,room,true); if (!s.url) selectMons(s); }
    else {
      render(s);
      selectLocations(s);
      if (C.user()) request().then(function (active) {
        if (!active || studio !== s || s.frame.id) return;
        s.started = true; back(s); receive(s,active,true);
      }).catch(function () {});
    }
  }
  function removeInvite() { if (invitation) { invitation.remove(); invitation = null; } }
  function invited(m) {
    removeInvite();
    var note = invitation = document.createElement('aside'); note.className = 'grad-invite-note'; note.setAttribute('role','status');
    note.innerHTML = '<span>' + esc(String(m.name)) + ' 邀请你去 BS 合照</span>' + button('yes','接受',{primary:true}) + button('no','婉拒');
    document.body.appendChild(note);
    note.addEventListener('click',async function (e) {
      var b = e.target.closest('[data-grad]'); if (!b || b.disabled) return;
      if (b.dataset.grad === 'no') { removeInvite(); request({action:'decline',id:m.id}).catch(function () {}); return; }
      if (!A.ready() || A.inBattle() || studio) { A.toast('请先结束当前操作，再接受合照邀请。'); return; }
      b.disabled = true;
      try {
        await C.flush();
        var room = await request({action:'accept', id:m.id, mons:[], outfit:W.outfit(A.acc())});
        removeInvite();
        A.goGraduation(function () { boot(document.querySelector('[data-graduation-open]'),room); });
      } catch (error) { b.disabled = false; A.toast(error.message); }
    });
    setTimeout(function () { if (invitation === note) removeInvite(); },60_000);
  }
  document.addEventListener('click',function (e) {
    var opener = e.target.closest('[data-graduation-open]');
    if (opener) boot(opener);
  });
  return { invited:invited, changed:function (id) { if (studio && studio.frame.id === id) refresh(studio); } };
})();
