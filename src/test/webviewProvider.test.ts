import * as assert from 'assert';
import * as vscode from 'vscode';
import { ChatPanel } from '../webviewProvider';

// ---- Mock context (lazy to avoid top-level vscode calls) ----
function mockContext(): vscode.ExtensionContext {
	const store: Record<string, any> = {};
	return {
		globalState: {
			get: (key: string) => store[key],
			update: async (key: string, value: any) => { store[key] = value; },
			keys: () => Object.keys(store),
			setKeysForSync: () => {},
		},
		subscriptions: [],
		extensionUri: vscode.Uri.file(__dirname),
		extensionPath: __dirname,
		storagePath: undefined,
		globalStoragePath: '',
		logPath: '',
		storageUri: undefined,
		globalStorageUri: vscode.Uri.file(__dirname),
		logUri: vscode.Uri.file(__dirname),
		extensionMode: vscode.ExtensionMode.Test,
		environmentVariableCollection: {} as any,
		secrets: { get: async () => undefined, store: async () => {}, delete: async () => {}, onDidChange: (() => ({ dispose() {} })) } as any,
		extension: {} as any,
		languageModelAccessInformation: {} as any,
	} as unknown as vscode.ExtensionContext;
}

describe('ChatPanel', () => {

	it('should have the correct viewType', () => {
		assert.strictEqual(ChatPanel.viewType, 'oneai.chatPanel');
	});

	it('should construct without errors', () => {
		const panel = new ChatPanel(mockContext());
		assert.ok(panel);
	});

	it('sendSelectedTextToChat should not throw when no view is set', () => {
		const panel = new ChatPanel(mockContext());
		// view is undefined since resolveWebviewView was not called
		assert.doesNotThrow(() => {
			panel.sendSelectedTextToChat('some code');
		});
	});

	it('should be registered as a WebviewViewProvider', () => {
		// Verify the class has the resolveWebviewView method
		const panel = new ChatPanel(mockContext());
		assert.strictEqual(typeof panel.resolveWebviewView, 'function');
	});

	it('should have refresh method', () => {
		const panel = new ChatPanel(mockContext());
		assert.strictEqual(typeof (panel as any).refresh, 'function');
	});
});

describe('ChatPanel - ChatService integration', () => {

	it('should expose handleStopGeneration as a method', () => {
		const panel = new ChatPanel(mockContext());
		assert.strictEqual(typeof (panel as any).handleStopGeneration, 'function');
	});

	it('handleStopGeneration should not throw when no connector', () => {
		const panel = new ChatPanel(mockContext());
		assert.doesNotThrow(() => {
			(panel as any).handleStopGeneration();
		});
	});

	it('should expose handleSaveChatAsMarkdown as a method', () => {
		const panel = new ChatPanel(mockContext());
		assert.strictEqual(typeof (panel as any).handleSaveChatAsMarkdown, 'function');
	});

	it('should expose handleToggleConnection as a method', () => {
		const panel = new ChatPanel(mockContext());
		assert.strictEqual(typeof (panel as any).handleToggleConnection, 'function');
	});
});
