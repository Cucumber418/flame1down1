'use strict';

const A = require('./accounts');
const pending = new Map();
const lastReply = new Map();

function replyText(text, activity, random = Math.random) {
  const pick = list => list[Math.floor(random() * list.length)];
  const act = (activity || '').replace(/^正在|^在/, '').replace(/^刚/, '');
  if (/再见|拜拜|晚安|下了/.test(text)) return pick(['回见，我也再逛一会儿就走。', '好，下次见！', '拜拜，祝你这趟航行顺利。']);
  if (/你在哪|在哪儿|做什么|干嘛|在忙|在做/.test(text)) return act ? '我这会儿在' + act + '。你呢？' : '我在舰上四处走走。你在哪儿？';
  if (/谢谢|多谢/.test(text)) return pick(['不用客气！', '小事，下回碰见再聊。']);
  if (/新手|怎么玩|怎么开始/.test(text)) return '刚开玩的话，可以先跟着序章走。登船以后，任务面板里的箭头能帮你找到地方。';
  if (/捕捉|怎么抓|抓精灵/.test(text)) return '我一般先打低野生精灵的体力，然后再扔捕捉装置。等级差太多就得留意别一招打倒了。';
  if (/种植|种菜|浇水/.test(text)) return '种植园在生态舱。种下去以后可以先去干别的，有空再回来看看熟了没。';
  if (/排位|切磋|对战/.test(text)) return '孝感大厅能打开竞技面板。我有空的时候也会去试试配队。';
  if (/你好|您好|嗨|哈喽|在吗|^hi[!！]?$/i.test(text)) return pick(['你好呀！你今天去哪儿玩？', '在呢，刚从地图上转回来。', '嗨，今天玩得怎么样？']);
  if (/^\[\[e:/.test(text)) return '哈哈，收到！';
  return pick(act ? ['我刚才在' + act + '，这会儿才看见。', '我在' + act + '，等会儿再去别处转转。'] : ['我刚看到。你最近在玩哪一块？', '我正准备在舰里逛逛，你呢？']);
}

function enqueue(from, to, text) {
  if (from.managedCrew || !to.managedCrew) return;
  const pair = to.name + '|' + from.name, now = Date.now();
  const job = pending.get(pair);
  if (job) { job.text = text; return; }
  if (pending.size >= 150) return;
  const entry = { text }, delay = Math.max(2500 + Math.random() * 4500, (lastReply.get(pair) || 0) + 20_000 - now);
  pending.set(pair, entry);
  setTimeout(async () => {
    pending.delete(pair);
    try {
      const u = A.loadUser(to.name);
      if (!u?.managedCrew) return;
      const activity = require('./social').crewActivity(to.name);
      await A.crewRequest(u, 'GET', '/api/dm?with=' + encodeURIComponent(from.name));
      const sent = await A.crewRequest(u, 'POST', '/api/dm', { to:from.name, text:replyText(entry.text, activity) });
      if (sent.status === 200) lastReply.set(pair, Date.now());
      for (const [k, t] of lastReply) if (now - t > 120_000) lastReply.delete(k);
    } catch (err) { console.error('船员私信回复失败', err.message); }
  }, delay).unref();
}

module.exports = { enqueue, replyText };
