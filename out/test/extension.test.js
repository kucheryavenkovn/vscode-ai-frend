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
//# sourceMappingURL=extension.test.js.map