import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verify, shouldReply, cleanText } from './bot.js';

test('校验签名', () => {
  const sig = createHmac('sha256', 's').update('{}').digest('hex');
  assert.ok(verify(Buffer.from('{}'), sig, 's'));
  assert.ok(!verify(Buffer.from('{}'), sig, 'x'));
});

test('回复规则', () => {
  const base = { event: 'message.received', account_id: 'a', data: { msg_id: 'm', from: 'u', type: 'text', content: 'hi' } };
  assert.ok(shouldReply(base));
  assert.ok(!shouldReply({ ...base, data: { ...base.data, room_id: 'r@chatroom', at_me: false } }));
  assert.ok(shouldReply({ ...base, data: { ...base.data, room_id: 'r@chatroom', at_me: true } }));
  assert.ok(!shouldReply({ ...base, data: { ...base.data, type: 'image' } }));
  assert.ok(!shouldReply({ event: 'friend.request', data: {} }));
});

test('去掉 @', () => {
  assert.equal(cleanText('@Support Bot\u2005what are your hours'), 'what are your hours');
  assert.equal(cleanText('@Support Bot what are your hours', 'Support Bot'), 'what are your hours');
  assert.equal(cleanText('no mention'), 'no mention');
  assert.equal(cleanText('@Bot hello'), 'hello');
});
