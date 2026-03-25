import * as assert from 'assert';
import { ChatMessage, ChatHistory } from '../chatModels';

describe('ChatMessage', () => {
	it('should set text and isUser from constructor', () => {
		const msg = new ChatMessage('hello', true);
		assert.strictEqual(msg.text, 'hello');
		assert.strictEqual(msg.isUser, true);
	});

	it('should set timestamp to a Date instance', () => {
		const before = new Date();
		const msg = new ChatMessage('test', false);
		const after = new Date();
		assert.ok(msg.timestamp instanceof Date);
		assert.ok(msg.timestamp >= before);
		assert.ok(msg.timestamp <= after);
	});

	it('should handle empty text', () => {
		const msg = new ChatMessage('', true);
		assert.strictEqual(msg.text, '');
	});

	it('should distinguish user and bot messages', () => {
		const user = new ChatMessage('q', true);
		const bot = new ChatMessage('a', false);
		assert.strictEqual(user.isUser, true);
		assert.strictEqual(bot.isUser, false);
	});
});

describe('ChatHistory', () => {
	it('should set id and name from constructor', () => {
		const history = new ChatHistory('chat-1', 'My Chat');
		assert.strictEqual(history.id, 'chat-1');
		assert.strictEqual(history.name, 'My Chat');
	});

	it('should initialize with empty messages array', () => {
		const history = new ChatHistory('default', 'Default Chat');
		assert.ok(Array.isArray(history.messages));
		assert.strictEqual(history.messages.length, 0);
	});

	it('should allow pushing messages', () => {
		const history = new ChatHistory('c1', 'Chat 1');
		history.messages.push(new ChatMessage('hello', true));
		history.messages.push(new ChatMessage('hi there', false));
		assert.strictEqual(history.messages.length, 2);
		assert.strictEqual(history.messages[0].text, 'hello');
		assert.strictEqual(history.messages[1].isUser, false);
	});
});
