import * as assert from 'assert';
import * as vscode from 'vscode';

// These tests run inside VS Code extension host via @vscode/test-electron,
// so vscode API is available. We test through the real configuration API.

describe('settingsLoader', () => {
	let loadSettings: typeof import('../settingsLoader').loadSettings;
	let getAutoConnectSetting: typeof import('../settingsLoader').getAutoConnectSetting;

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
		const currentToken = config.get<string>('token');

		// Temporarily set a test token
		await config.update('token', 'test-token-12345', vscode.ConfigurationTarget.Global);
		try {
			const cfg = await loadSettings();
			assert.strictEqual(cfg.token, 'test-token-12345');
		} finally {
			// Restore original value
			await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
		}
	});

	it('loadSettings should trim whitespace from token', async () => {
		const config = vscode.workspace.getConfiguration('one-ai');
		const currentToken = config.get<string>('token');

		await config.update('token', '  spaced-token  ', vscode.ConfigurationTarget.Global);
		try {
			const cfg = await loadSettings();
			assert.strictEqual(cfg.token, 'spaced-token');
		} finally {
			await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
		}
	});

	it('loadSettings should return undefined token when empty', async () => {
		const config = vscode.workspace.getConfiguration('one-ai');
		const currentToken = config.get<string>('token');

		await config.update('token', '', vscode.ConfigurationTarget.Global);
		try {
			const cfg = await loadSettings();
			// Empty string should become undefined
			assert.strictEqual(cfg.token, undefined);
		} finally {
			await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
		}
	});

	it('loadSettings should read base_url', async () => {
		const config = vscode.workspace.getConfiguration('one-ai');
		const current = config.get<string>('base_url');

		await config.update('base_url', 'https://test.example.com', vscode.ConfigurationTarget.Global);
		// Also set token so we take the config path
		const currentToken = config.get<string>('token');
		await config.update('token', 'tok', vscode.ConfigurationTarget.Global);
		try {
			const cfg = await loadSettings();
			assert.strictEqual(cfg.base_url, 'https://test.example.com');
		} finally {
			await config.update('base_url', current || '', vscode.ConfigurationTarget.Global);
			await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
		}
	});

	it('loadSettings should read timeout', async () => {
		const config = vscode.workspace.getConfiguration('one-ai');
		const currentToken = config.get<string>('token');
		await config.update('token', 'tok', vscode.ConfigurationTarget.Global);
		try {
			const cfg = await loadSettings();
			// Default timeout is 30 (from package.json)
			assert.strictEqual(typeof cfg.timeout, 'number');
		} finally {
			await config.update('token', currentToken || '', vscode.ConfigurationTarget.Global);
		}
	});
});
