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
const OneCAiConnector_1 = require("../OneCAiConnector");
// ---- Helpers to mock global fetch ----
/** Build a simple Response mock for _doPostJSON */
function jsonResponse(status, body) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(),
        text: async () => JSON.stringify(body),
    };
}
/** Build an SSE streaming Response mock for _doPostStream */
function sseResponse(events) {
    const text = events.map(e => `data: ${e}\n\n`).join('');
    const encoder = new TextEncoder();
    const encoded = encoder.encode(text);
    let read = false;
    const body = {
        getReader: () => ({
            read: async () => {
                if (!read) {
                    read = true;
                    return { done: false, value: encoded };
                }
                return { done: true, value: undefined };
            }
        })
    };
    return {
        status: 200,
        ok: true,
        headers: new Headers(),
        body,
    };
}
describe('OneCAiConnector', () => {
    let originalFetch;
    beforeEach(() => {
        originalFetch = global.fetch;
    });
    afterEach(() => {
        global.fetch = originalFetch;
    });
    // ---- Constructor ----
    it('should set Authorization header from token', () => {
        const conn = new OneCAiConnector_1.OneCAiConnector('my-token', 'https://example.com', 10, false);
        // Access private headers through any
        assert.strictEqual(conn.headers['Authorization'], 'my-token');
        assert.strictEqual(conn.headers['Content-Type'], 'application/json');
    });
    it('should convert timeout from seconds to milliseconds', () => {
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com', 15);
        assert.strictEqual(conn.timeout, 15000);
    });
    it('should use default base URL', () => {
        const conn = new OneCAiConnector_1.OneCAiConnector('tok');
        assert.strictEqual(conn.baseUrl, 'https://code.1c.ai');
    });
    // ---- start_conversation ----
    it('should return conversation UUID on 200', async () => {
        const uuid = 'abc-123-def';
        global.fetch = async () => jsonResponse(200, { uuid });
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        const result = await conn.start_conversation();
        assert.strictEqual(result, uuid);
    });
    it('should throw on non-200 status', async () => {
        global.fetch = async () => jsonResponse(401, { detail: 'Unauthorized' });
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        await assert.rejects(() => conn.start_conversation(), /Failed to init conversation: 401/);
    });
    it('should send correct payload for start_conversation', async () => {
        let capturedBody = '';
        global.fetch = async (_url, opts) => {
            capturedBody = opts.body;
            return jsonResponse(200, { uuid: 'test' });
        };
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        await conn.start_conversation();
        const parsed = JSON.parse(capturedBody);
        assert.strictEqual(parsed.skill_name, 'custom');
        assert.strictEqual(parsed.is_chat, true);
    });
    // ---- ask_question ----
    it('should accumulate content_delta chunks', async () => {
        const events = [
            JSON.stringify({ content_delta: { content: 'Hello' } }),
            JSON.stringify({ content_delta: { content: ' World' } }),
        ];
        global.fetch = async () => sseResponse(events);
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        const deltas = [];
        const result = await conn.ask_question('conv-1', 'test', (partial) => {
            deltas.push(partial);
        });
        assert.strictEqual(result, 'Hello World');
        assert.strictEqual(deltas.length, 2);
        assert.strictEqual(deltas[0], 'Hello');
        assert.strictEqual(deltas[1], 'Hello World');
    });
    it('should handle final content.content event', async () => {
        const events = [
            JSON.stringify({ content_delta: { content: 'Hi' } }),
            JSON.stringify({ content: { content: 'Hi there, full response' } }),
        ];
        global.fetch = async () => sseResponse(events);
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        const result = await conn.ask_question('conv-1', 'test', () => { });
        assert.strictEqual(result, 'Hi there, full response');
    });
    it('should call onDelta for each chunk', async () => {
        const events = [
            JSON.stringify({ content_delta: { content: 'A' } }),
            JSON.stringify({ content_delta: { content: 'B' } }),
            JSON.stringify({ content_delta: { content: 'C' } }),
        ];
        global.fetch = async () => sseResponse(events);
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        let callCount = 0;
        await conn.ask_question('conv-1', 'q', () => { callCount++; });
        assert.strictEqual(callCount, 3);
    });
    it('should send correct message envelope', async () => {
        let capturedBody = '';
        global.fetch = async (_url, opts) => {
            capturedBody = opts.body;
            return sseResponse([JSON.stringify({ content_delta: { content: 'ok' } })]);
        };
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        await conn.ask_question('conv-123', 'my question', () => { });
        const parsed = JSON.parse(capturedBody);
        assert.strictEqual(parsed.role, 'user');
        assert.strictEqual(parsed.content.content.instruction, 'my question');
        assert.strictEqual(parsed.parent_uuid, null);
    });
    // ---- abort ----
    it('should call abort on the AbortController', async () => {
        let aborted = false;
        global.fetch = async (_url, opts) => {
            // Listen for abort
            opts.signal.addEventListener('abort', () => { aborted = true; });
            return sseResponse([JSON.stringify({ content_delta: { content: 'x' } })]);
        };
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        // Start a question to set the currentAbortController
        await conn.ask_question('c', 'q', () => { });
        // After completion, currentAbortController is set but stream is done
        // Test abort() directly by setting up a new controller
        conn.currentAbortController = new AbortController();
        conn.abort();
        assert.strictEqual(conn.currentAbortController, null);
    });
    it('abort() should be safe to call when no active request', () => {
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com');
        // Should not throw
        assert.doesNotThrow(() => conn.abort());
    });
    // ---- Error handling ----
    it('should handle non-JSON SSE chunks gracefully with debug=false', async () => {
        const events = [
            'not valid json',
            JSON.stringify({ content_delta: { content: 'ok' } }),
        ];
        global.fetch = async () => sseResponse(events);
        const conn = new OneCAiConnector_1.OneCAiConnector('tok', 'https://example.com', 30, false);
        const result = await conn.ask_question('c', 'q', () => { });
        assert.strictEqual(result, 'ok');
    });
});
//# sourceMappingURL=oneCAiConnector.test.js.map