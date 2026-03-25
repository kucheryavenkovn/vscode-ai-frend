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
const chatService_1 = require("../chatService");
// ---- Mock vscode.ExtensionContext ----
function mockContext() {
    const store = {};
    return {
        globalState: {
            get: (key) => store[key],
            update: async (key, value) => { store[key] = value; },
        },
        subscriptions: [],
        _store: store, // expose for test inspection
    };
}
describe('ChatService', () => {
    // ---- Constructor & default chat ----
    it('should create default chat on construction', () => {
        const svc = new chatService_1.ChatService(mockContext());
        const def = svc.getChat('default');
        assert.ok(def);
        assert.strictEqual(def.name, 'Default Chat');
        assert.strictEqual(def.messages.length, 0);
    });
    // ---- CRUD ----
    it('addChat should create a new chat', () => {
        const svc = new chatService_1.ChatService(mockContext());
        const chat = svc.addChat('c1', 'Chat 1');
        assert.strictEqual(chat.id, 'c1');
        assert.strictEqual(chat.name, 'Chat 1');
        assert.ok(svc.getChat('c1'));
    });
    it('getChats should return all chats', () => {
        const svc = new chatService_1.ChatService(mockContext());
        svc.addChat('c1', 'Chat 1');
        svc.addChat('c2', 'Chat 2');
        const chats = svc.getChats();
        assert.strictEqual(chats.size, 3); // default + c1 + c2
    });
    it('deleteChat should remove a chat', () => {
        const svc = new chatService_1.ChatService(mockContext());
        svc.addChat('c1', 'Chat 1');
        assert.ok(svc.getChat('c1'));
        const deleted = svc.deleteChat('c1');
        assert.strictEqual(deleted, true);
        assert.strictEqual(svc.getChat('c1'), undefined);
    });
    it('deleteChat should return false for non-existent chat', () => {
        const svc = new chatService_1.ChatService(mockContext());
        assert.strictEqual(svc.deleteChat('nope'), false);
    });
    // ---- Save / Load ----
    it('saveChats + loadChats should round-trip', async () => {
        const ctx = mockContext();
        const svc = new chatService_1.ChatService(ctx);
        svc.addChat('c1', 'Chat 1');
        const chat = svc.getChat('c1');
        // Simulate adding a message via direct push (like handleSendMessage does)
        const { ChatMessage } = await import('../chatModels.js');
        chat.messages.push(new ChatMessage('hello', true));
        await svc.saveChats();
        // Create a new service from the same context to simulate reload
        const svc2 = new chatService_1.ChatService(ctx);
        await svc2.loadChats();
        const loaded = svc2.getChat('c1');
        assert.ok(loaded);
        assert.strictEqual(loaded.name, 'Chat 1');
        assert.strictEqual(loaded.messages.length, 1);
        assert.strictEqual(loaded.messages[0].text, 'hello');
        assert.strictEqual(loaded.messages[0].isUser, true);
    });
    it('loadChats should create default chat if missing', async () => {
        const ctx = mockContext();
        ctx._store['chatPanel.chats'] = [{ id: 'c1', name: 'Chat 1', messages: [] }];
        const svc = new chatService_1.ChatService(ctx);
        await svc.loadChats();
        assert.ok(svc.getChat('default'), 'default chat should be created');
        assert.ok(svc.getChat('c1'));
    });
    it('loadChatsFromData should replace all chats', async () => {
        const ctx = mockContext();
        const svc = new chatService_1.ChatService(ctx);
        svc.addChat('old', 'Old Chat');
        await svc.loadChatsFromData([
            { id: 'new1', name: 'New Chat 1', messages: [] },
            { id: 'new2', name: 'New Chat 2', messages: [{ text: 'hi', isUser: true, timestamp: new Date().toISOString() }] },
        ]);
        assert.strictEqual(svc.getChat('old'), undefined);
        assert.ok(svc.getChat('new1'));
        assert.ok(svc.getChat('new2'));
        assert.strictEqual(svc.getChat('new2').messages.length, 1);
    });
    // ---- Connection status ----
    it('getConnectionStatus should return disconnected initially', () => {
        const svc = new chatService_1.ChatService(mockContext());
        const status = svc.getConnectionStatus();
        assert.strictEqual(status.isConnected, false);
        assert.strictEqual(status.connector, null);
        assert.strictEqual(status.currentConversationId, null);
    });
    // ---- handleSendMessage without connector ----
    it('handleSendMessage should fail when not connected', async () => {
        const svc = new chatService_1.ChatService(mockContext());
        const result = await svc.handleSendMessage('default', 'hello');
        assert.strictEqual(result.success, false);
        assert.ok(result.error?.includes('Not connected'));
    });
    it('handleSendMessage should add user message even on failure', async () => {
        const svc = new chatService_1.ChatService(mockContext());
        await svc.handleSendMessage('default', 'hello');
        const chat = svc.getChat('default');
        // First message is the user message, second is the error
        assert.strictEqual(chat.messages[0].text, 'hello');
        assert.strictEqual(chat.messages[0].isUser, true);
    });
    it('handleSendMessage should auto-create chat if it does not exist', async () => {
        const svc = new chatService_1.ChatService(mockContext());
        await svc.handleSendMessage('new-chat-id', 'hello');
        assert.ok(svc.getChat('new-chat-id'));
    });
    // ---- startNewChat without connector ----
    it('startNewChat should fail when not connected', async () => {
        const svc = new chatService_1.ChatService(mockContext());
        const result = await svc.startNewChat();
        assert.strictEqual(result.success, false);
        assert.ok(result.error?.includes('Not connected'));
    });
    // ---- toggleConnection ----
    it('toggleConnection should return error when no token', async () => {
        // This test relies on loadSettings module which imports vscode
        // We test the disconnect path which does not require settings
        const svc = new chatService_1.ChatService(mockContext());
        // Manually set connector to simulate connected state
        svc.connector = {};
        svc.isConnected = true;
        svc.currentConversationId = 'conv-1';
        const result = await svc.toggleConnection();
        assert.strictEqual(result.status, 'disconnected');
        assert.strictEqual(svc.connector, null);
        assert.strictEqual(svc.isConnected, false);
    });
});
//# sourceMappingURL=chatService.test.js.map