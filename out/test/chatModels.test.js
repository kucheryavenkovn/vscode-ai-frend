"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assert = __importStar(require("assert"));
const chatModels_1 = require("../chatModels");
describe('ChatMessage', () => {
    it('should set text and isUser from constructor', () => {
        const msg = new chatModels_1.ChatMessage('hello', true);
        assert.strictEqual(msg.text, 'hello');
        assert.strictEqual(msg.isUser, true);
    });
    it('should set timestamp to a Date instance', () => {
        const before = new Date();
        const msg = new chatModels_1.ChatMessage('test', false);
        const after = new Date();
        assert.ok(msg.timestamp instanceof Date);
        assert.ok(msg.timestamp >= before);
        assert.ok(msg.timestamp <= after);
    });
    it('should handle empty text', () => {
        const msg = new chatModels_1.ChatMessage('', true);
        assert.strictEqual(msg.text, '');
    });
    it('should distinguish user and bot messages', () => {
        const user = new chatModels_1.ChatMessage('q', true);
        const bot = new chatModels_1.ChatMessage('a', false);
        assert.strictEqual(user.isUser, true);
        assert.strictEqual(bot.isUser, false);
    });
});
describe('ChatHistory', () => {
    it('should set id and name from constructor', () => {
        const history = new chatModels_1.ChatHistory('chat-1', 'My Chat');
        assert.strictEqual(history.id, 'chat-1');
        assert.strictEqual(history.name, 'My Chat');
    });
    it('should initialize with empty messages array', () => {
        const history = new chatModels_1.ChatHistory('default', 'Default Chat');
        assert.ok(Array.isArray(history.messages));
        assert.strictEqual(history.messages.length, 0);
    });
    it('should allow pushing messages', () => {
        const history = new chatModels_1.ChatHistory('c1', 'Chat 1');
        history.messages.push(new chatModels_1.ChatMessage('hello', true));
        history.messages.push(new chatModels_1.ChatMessage('hi there', false));
        assert.strictEqual(history.messages.length, 2);
        assert.strictEqual(history.messages[0].text, 'hello');
        assert.strictEqual(history.messages[1].isUser, false);
    });
});
//# sourceMappingURL=chatModels.test.js.map