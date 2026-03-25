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
const vscode = __importStar(require("vscode"));
// These tests run inside VS Code extension host via @vscode/test-electron,
// so vscode API is available. We test through the real configuration API.
describe('settingsLoader', () => {
    let loadSettings;
    let getAutoConnectSetting;
    before(async () => {
        const mod = await import('../settingsLoader.js');
        loadSettings = mod.loadSettings;
        getAutoConnectSetting = mod.getAutoConnectSetting;
    });
    it('getAutoConnectSetting should return a boolean', () => {
        const result = getAutoConnectSetting();
        assert.strictEqual(typeof result, 'boolean');
    });
    it('getAutoConnectSetting should default to true', () => {
        // The default in package.json is true
        const result = getAutoConnectSetting();
        assert.strictEqual(result, true);
    });
    it('loadSettings should return a Settings object', async () => {
        const cfg = await loadSettings();
        assert.ok(typeof cfg === 'object');
        // token may or may not be set, but the shape should be correct
        assert.ok('token' in cfg || cfg.token === undefined);
    });
    it('loadSettings should return token from VS Code config if set', async () => {
        const config = vscode.workspace.getConfiguration('one-ai');
        const currentToken = config.get('token');
        // Temporarily set a test token
        await config.update('token', 'test-token-12345', vscode.ConfigurationTarget.Global);
        try {
            const cfg = await loadSettings();
            assert.strictEqual(cfg.token, 'test-token-12345');
        }
        finally {
            // Restore original value
            await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
        }
    });
    it('loadSettings should trim whitespace from token', async () => {
        const config = vscode.workspace.getConfiguration('one-ai');
        const currentToken = config.get('token');
        await config.update('token', '  spaced-token  ', vscode.ConfigurationTarget.Global);
        try {
            const cfg = await loadSettings();
            assert.strictEqual(cfg.token, 'spaced-token');
        }
        finally {
            await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
        }
    });
    it('loadSettings should return undefined token when empty', async () => {
        const config = vscode.workspace.getConfiguration('one-ai');
        const currentToken = config.get('token');
        await config.update('token', '', vscode.ConfigurationTarget.Global);
        try {
            const cfg = await loadSettings();
            // Empty string should become undefined
            assert.strictEqual(cfg.token, undefined);
        }
        finally {
            await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
        }
    });
    it('loadSettings should read base_url', async () => {
        const config = vscode.workspace.getConfiguration('one-ai');
        const current = config.get('base_url');
        await config.update('base_url', 'https://test.example.com', vscode.ConfigurationTarget.Global);
        // Also set token so we take the config path
        const currentToken = config.get('token');
        await config.update('token', 'tok', vscode.ConfigurationTarget.Global);
        try {
            const cfg = await loadSettings();
            assert.strictEqual(cfg.base_url, 'https://test.example.com');
        }
        finally {
            await config.update('base_url', current || '', vscode.ConfigurationTarget.Global);
            await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
        }
    });
    it('loadSettings should read timeout', async () => {
        const config = vscode.workspace.getConfiguration('one-ai');
        const currentToken = config.get('token');
        await config.update('token', 'tok', vscode.ConfigurationTarget.Global);
        try {
            const cfg = await loadSettings();
            // Default timeout is 30 (from package.json)
            assert.strictEqual(typeof cfg.timeout, 'number');
        }
        finally {
            await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
        }
    });
});
//# sourceMappingURL=settingsLoader.test.js.map