/* A returning phone conversation, including the old saved fallback suggestions. */
import { openApp } from '../lib/tocBrowser.mjs';

const t = await openApp({ width: 390, height: 844, mobile: true, args: ['--disable-gpu'] });
const { page, ok } = t;
await t.seed();
await page.evaluate(async () => {
  const { newConversation } = await import('/src/colleague/conversation.ts');
  const { putStudy } = await import('/src/db.ts');
  localStorage.setItem('faultline.aiConversation', 'on');
  const at = Date.now();
  const chat = newConversation({ id: 'quiet-phone-chat', name: 'Hello Luna', at });
  chat.facts.turns = [
    { id: 'hello', at, kind: 'said', heard: 'Hello Luna' },
    { id: 'hello-back', at: at + 1, kind: 'reply', text: "Good to hear you're well. How's the day going?", suggestions: ['What should we do next?', 'Put that in a report', 'Show me a graph'] },
  ];
  await putStudy(chat);
});
await t.go('#/ai?c=quiet-phone-chat');
await page.reload();
const chat = page.locator('[data-ai-slot="page"]');
const reply = chat.locator('[data-turn="hello-back"]');
await reply.waitFor();
for (const width of [390, 320]) {
  await page.setViewportSize({ width, height: 844 });
  ok(await reply.getByText("Good to hear you're well. How's the day going?").isVisible(), width + 'px · the greeting is readable');
  ok(!await chat.locator('.ai-strip:visible, .ai-floor:visible, [data-record-location]:visible, .ai-hint:visible, .ai-sugs:visible').count(), width + 'px · no empty context, filing request, hardware diagnostics or generic next steps');
  const menuTarget = await reply.getByLabel('Actions for this reply').boundingBox();
  ok(menuTarget && menuTarget.width >= 44 && menuTarget.height >= 44, width + 'px · reply menu has a 44px touch target');
  const bounds = await chat.locator('.ai-tools .ai-mic-bar:visible, .ai-tools [data-voice-open]:visible, .ai-tools .ai-send:visible').evaluateAll(buttons =>
    buttons.map(b => { const r = b.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; }));
  ok(bounds.length === 3 && bounds.every(([left,top,right,bottom]) => left >= 0 && right <= width && bottom <= 844 && top >= 0) && bounds.every(b => Math.abs(b[1] - bounds[0][1]) <= 3), width + 'px · Mic, Talk and Send fit on one row', JSON.stringify(bounds));
  if (width === 390 && process.env.LUNA_CHAT_SCREENSHOT) await page.screenshot({ path: process.env.LUNA_CHAT_SCREENSHOT });
}
ok(await reply.locator('[data-action-follow-up]').count() === 0, 'unopened reply menus do not mount action editors');
await reply.getByLabel('Actions for this reply').click();
await reply.getByRole('button', {name:'Create action', exact:true}).waitFor();
ok(await reply.getByRole('button',{ name:'Create action', exact:true }).isVisible(), 'reply actions are available on demand');
const menu = page.locator('.nv-top [data-luna-menu] .part-menu-b');
await menu.click();
await page.getByRole('menuitem', { name: /Chat details/ }).click();
ok(await page.getByRole('dialog').getByRole('button', { name:'Set location', exact:true }).isVisible(), 'an unfiled chat can still be placed from Chat details');
await page.keyboard.press('Escape');
await menu.click();
await page.getByRole('menuitem', { name: /^Settings/ }).click();
ok(await page.getByRole('dialog').locator('[data-ai-floor]').isVisible(), 'hardware status remains available in Settings');
await t.finish('Ordinary phone conversation stays focused');
