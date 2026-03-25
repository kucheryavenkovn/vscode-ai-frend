import * as assert from 'assert';
import * as vscode from 'vscode';

describe('Extension', () => {

	it('should be present in the extensions list', () => {
		const ext = vscode.extensions.getExtension('azheval.one-ai');
		assert.ok(ext, 'Extension "azheval.one-ai" should be installed');
	});

	it('should activate successfully', async () => {
		const ext = vscode.extensions.getExtension('azheval.one-ai');
		if (ext && !ext.isActive) {
			await ext.activate();
		}
		assert.ok(ext?.isActive, 'Extension should be active');
	});

	it('should register one-ai.sendToChat command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.sendToChat'), 'one-ai.sendToChat command should be registered');
	});

	it('should register one-ai.generateDocComment command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.generateDocComment'), 'one-ai.generateDocComment command should be registered');
	});

	it('should register one-ai.refactorWithAI command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.refactorWithAI'), 'one-ai.refactorWithAI command should be registered');
	});

	it('should register one-ai.reviewCode command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.reviewCode'), 'one-ai.reviewCode command should be registered');
	});

	it('should register one-ai.fixDiagnostics command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.fixDiagnostics'), 'one-ai.fixDiagnostics command should be registered');
	});

	it('should register one-ai.implementTodos command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.implementTodos'), 'one-ai.implementTodos command should be registered');
	});

	it('should register one-ai.generateTests command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.generateTests'), 'one-ai.generateTests command should be registered');
	});

	it('should register one-ai.explainModule command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.explainModule'), 'one-ai.explainModule command should be registered');
	});

	it('should register one-ai.documentModule command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.documentModule'), 'one-ai.documentModule command should be registered');
	});

	it('should register one-ai.renameIdentifiers command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.renameIdentifiers'), 'one-ai.renameIdentifiers command should be registered');
	});

	it('should register one-ai.fixSingleDiagnostic command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.fixSingleDiagnostic'), 'one-ai.fixSingleDiagnostic command should be registered');
	});

	it('should register one-ai.sendDiagnosticToChat command', async () => {
		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('one-ai.sendDiagnosticToChat'), 'one-ai.sendDiagnosticToChat command should be registered');
	});
});
