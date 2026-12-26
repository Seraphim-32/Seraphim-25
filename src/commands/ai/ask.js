'use strict';
// Works with any OpenAI-compatible chat completions endpoint.
module.exports = {
  name: 'ai',
  aliases: ['اسأل'],
  description: 'اسأل الذكاء الاصطناعي',
  usage: 'ai سؤالك',
  cooldown: 10,
  async run({ rest, config, send }) {
    const { url, key, model } = config.ai;
    if (!url || !key || !model) return send('الذكاء الاصطناعي غير مفعّل. يضبطه المطور في ملف .env');
    if (!rest) return send('اكتب سؤالك بعد الأمر.');
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(25_000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        messages: [
          { role: 'system', content: 'أنت SERAPHIM، مساعد من تطوير DOSK. أجب بإيجاز وبلغة السائل.' },
          { role: 'user', content: rest.slice(0, 2000) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`AI HTTP ${response.status}`);
    const answer = (await response.json()).choices?.[0]?.message?.content?.trim();
    send(answer ? answer.slice(0, 1900) : 'لم يصل رد.');
  },
};
