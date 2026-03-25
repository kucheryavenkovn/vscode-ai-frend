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
exports.fixDiagnostics = fixDiagnostics;
exports.implementTodos = implementTodos;
exports.generateTests = generateTests;
exports.explainModule = explainModule;
exports.documentModule = documentModule;
exports.renameIdentifiers = renameIdentifiers;
const vscode = __importStar(require("vscode"));
const OneCAiConnector_1 = require("./OneCAiConnector");
const routineExtractor_1 = require("./routineExtractor");
const settingsLoader_1 = require("./settingsLoader");
// ---- Shared helpers ----
async function getConnector() {
    const cfg = await (0, settingsLoader_1.loadSettings)();
    if (!cfg || !cfg.token) {
        throw new Error('Missing token — configure one-ai.token in Settings');
    }
    return new OneCAiConnector_1.OneCAiConnector(cfg.token, cfg.base_url || 'https://code.1c.ai', cfg.timeout || 30, cfg.debug || false);
}
async function askOnce(prompt) {
    const connector = await getConnector();
    const convId = await connector.start_conversation();
    let response = '';
    await connector.ask_question(convId, prompt, (partial) => { response = partial; });
    return response.trim();
}
function stripCodeFences(text) {
    let s = text.replace(/^```[\w]*\n?/, '');
    s = s.replace(/\n?```\s*$/, '');
    return s.trim();
}
// ================================================================
// 1. Fix Diagnostics
// ================================================================
async function fixDiagnostics() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const allDiags = vscode.languages.getDiagnostics(doc.uri);
    if (allDiags.length === 0) {
        vscode.window.showInformationMessage('OneAI: No diagnostics found in this file.');
        return;
    }
    // Let user choose which diagnostics to fix
    const choice = await vscode.window.showQuickPick(['Fix all diagnostics', 'Fix errors only', 'Fix warnings only'], { placeHolder: `Found ${allDiags.length} diagnostic(s). What to fix?` });
    if (!choice) {
        return;
    }
    let diagsToFix = allDiags;
    if (choice === 'Fix errors only') {
        diagsToFix = allDiags.filter(d => d.severity === vscode.DiagnosticSeverity.Error);
    }
    else if (choice === 'Fix warnings only') {
        diagsToFix = allDiags.filter(d => d.severity === vscode.DiagnosticSeverity.Warning);
    }
    if (diagsToFix.length === 0) {
        vscode.window.showInformationMessage('OneAI: No matching diagnostics to fix.');
        return;
    }
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "OneAI: Fixing diagnostics...",
        cancellable: true
    }, async (progress, token) => {
        const fileName = vscode.workspace.asRelativePath(doc.uri);
        const lang = doc.languageId;
        const fullText = doc.getText();
        // Number lines for accurate references
        const numberedCode = fullText.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n');
        // Build a summary of all diagnostics
        const diagSummary = diagsToFix.map(d => {
            const line1 = d.range.start.line + 1;
            const src = d.source ? ` [${d.source}]` : '';
            return `- Строка ${line1}: ${d.message}${src}`;
        }).join('\n');
        progress.report({ message: `Processing ${diagsToFix.length} diagnostic(s)...` });
        if (token.isCancellationRequested) {
            return;
        }
        try {
            const prompt = `Исправь все указанные ошибки/предупреждения в коде файла "${fileName}" (язык: ${lang}).

Список диагностик для исправления:
${diagSummary}

Код файла (со строчной нумерацией):
${numberedCode}

Верни ИСПРАВЛЕННЫЙ полный код файла целиком (без нумерации строк, без markdown-форматирования, без объяснений).
Исправь только указанные проблемы, не меняй остальной код.`;
            const fixed = stripCodeFences(await askOnce(prompt));
            if (!fixed || fixed.length < 10) {
                vscode.window.showWarningMessage('OneAI: Empty fix response from AI.');
                return;
            }
            if (token.isCancellationRequested) {
                return;
            }
            // Show diff
            const originalUri = vscode.Uri.parse('oneai-original:' + encodeURIComponent(fileName));
            const fixedUri = vscode.Uri.parse('oneai-fixed:' + encodeURIComponent(fileName));
            const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original', { provideTextDocumentContent: () => fullText });
            const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-fixed', { provideTextDocumentContent: () => fixed });
            await vscode.commands.executeCommand('vscode.diff', originalUri, fixedUri, `OneAI: Fix ${diagsToFix.length} diagnostic(s)`);
            const apply = await vscode.window.showInformationMessage(`Apply fixes for ${diagsToFix.length} diagnostic(s)?`, { modal: true }, 'Apply');
            d1.dispose();
            d2.dispose();
            if (apply === 'Apply') {
                const targetEditor = await vscode.window.showTextDocument(doc.uri);
                const fullRange = new vscode.Range(0, 0, targetEditor.document.lineCount - 1, targetEditor.document.lineAt(targetEditor.document.lineCount - 1).text.length);
                await targetEditor.edit(eb => eb.replace(fullRange, fixed));
                vscode.window.showInformationMessage(`OneAI: Applied fixes for ${diagsToFix.length} diagnostic(s).`);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Fix Error: " + error);
        }
    });
}
// ================================================================
// 2. Implement TODOs
// ================================================================
async function implementTodos() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const fullText = doc.getText();
    const fileName = vscode.workspace.asRelativePath(doc.uri);
    const lang = doc.languageId;
    // Find all TODO/FIXME comments
    const todoPattern = /\/\/\s*(TODO|FIXME|HACK|XXX)\s*:?\s*(.*)/gi;
    const todos = [];
    for (let i = 0; i < doc.lineCount; i++) {
        const lineText = doc.lineAt(i).text;
        let m;
        todoPattern.lastIndex = 0;
        while ((m = todoPattern.exec(lineText)) !== null) {
            todos.push({
                line: i,
                match: m[0],
                label: m[1],
                description: m[2].trim() || '(no description)'
            });
        }
    }
    if (todos.length === 0) {
        vscode.window.showInformationMessage('OneAI: No TODO/FIXME comments found in this file.');
        return;
    }
    // Let user pick which TODOs to implement
    const items = todos.map(t => ({
        label: `${t.label}: ${t.description}`,
        description: `Line ${t.line + 1}`,
        picked: true,
        todo: t
    }));
    const picked = await vscode.window.showQuickPick(items, {
        canPickMany: true,
        placeHolder: `Found ${todos.length} TODO(s). Select which to implement:`
    });
    if (!picked || picked.length === 0) {
        return;
    }
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "OneAI: Implementing TODOs...",
        cancellable: true
    }, async (progress, token) => {
        const numberedCode = fullText.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n');
        const todoList = picked.map(p => `- Строка ${p.todo.line + 1}: ${p.todo.match}`).join('\n');
        progress.report({ message: `Processing ${picked.length} TODO(s)...` });
        if (token.isCancellationRequested) {
            return;
        }
        try {
            const prompt = `В файле "${fileName}" (язык: ${lang}) есть следующие TODO-комментарии:

${todoList}

Реализуй каждый TODO: замени комментарий TODO на рабочий код, реализующий описанное.
Сохрани весь остальной код без изменений.

Код файла (со строчной нумерацией):
${numberedCode}

Верни ПОЛНЫЙ исправленный код файла (без нумерации строк, без markdown, без объяснений).`;
            const implemented = stripCodeFences(await askOnce(prompt));
            if (!implemented || implemented.length < 10) {
                vscode.window.showWarningMessage('OneAI: Empty response from AI.');
                return;
            }
            if (token.isCancellationRequested) {
                return;
            }
            // Show diff
            const origUri = vscode.Uri.parse('oneai-original:todos-' + encodeURIComponent(fileName));
            const newUri = vscode.Uri.parse('oneai-fixed:todos-' + encodeURIComponent(fileName));
            const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original', { provideTextDocumentContent: () => fullText });
            const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-fixed', { provideTextDocumentContent: () => implemented });
            await vscode.commands.executeCommand('vscode.diff', origUri, newUri, `OneAI: Implement ${picked.length} TODO(s)`);
            const apply = await vscode.window.showInformationMessage(`Apply implementations for ${picked.length} TODO(s)?`, { modal: true }, 'Apply');
            d1.dispose();
            d2.dispose();
            if (apply === 'Apply') {
                const targetEditor = await vscode.window.showTextDocument(doc.uri);
                const fullRange = new vscode.Range(0, 0, targetEditor.document.lineCount - 1, targetEditor.document.lineAt(targetEditor.document.lineCount - 1).text.length);
                await targetEditor.edit(eb => eb.replace(fullRange, implemented));
                vscode.window.showInformationMessage(`OneAI: Implemented ${picked.length} TODO(s).`);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Implement TODOs Error: " + error);
        }
    });
}
// ================================================================
// 3. Generate Tests for Module
// ================================================================
async function generateTests() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const fileName = vscode.workspace.asRelativePath(doc.uri);
    const lang = doc.languageId;
    const fullText = doc.getText();
    // Extract all routines using RoutineExtractor
    const routines = [];
    for (let i = 0; i < doc.lineCount; i++) {
        const lineText = doc.lineAt(i).text;
        if (/^\s*(Процедура|Procedure|Функция|Function)\s+/i.test(lineText)) {
            const routine = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(i, 0));
            if (routine) {
                const nameMatch = lineText.match(/(?:Процедура|Procedure|Функция|Function)\s+(\w+)/i);
                routines.push({
                    name: nameMatch ? nameMatch[1] : `routine_line_${i + 1}`,
                    text: routine.fullText,
                    line: i + 1
                });
            }
        }
    }
    if (routines.length === 0) {
        vscode.window.showInformationMessage('OneAI: No procedures or functions found in this file.');
        return;
    }
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `OneAI: Generating tests for ${routines.length} routine(s)...`,
        cancellable: true
    }, async (progress, token) => {
        try {
            const routineList = routines.map(r => `### ${r.name} (строка ${r.line})\n\`\`\`\n${r.text}\n\`\`\``).join('\n\n');
            const prompt = `Сгенерируй тестовые сценарии для модуля "${fileName}" (язык: ${lang}).

В модуле найдены следующие процедуры/функции:

${routineList}

Для каждой процедуры/функции:
1. Опиши назначение
2. Перечисли тестовые сценарии (позитивные, негативные, граничные случаи)
3. Если возможно — напиши пример тестового кода на языке 1С

Формат ответа — Markdown.`;
            if (token.isCancellationRequested) {
                return;
            }
            const tests = await askOnce(prompt);
            if (!tests) {
                vscode.window.showWarningMessage('OneAI: Empty response from AI.');
                return;
            }
            if (token.isCancellationRequested) {
                return;
            }
            // Offer to save to file or show in editor
            const action = await vscode.window.showInformationMessage(`Tests generated for ${routines.length} routine(s). What to do?`, 'Save to file', 'Open in editor');
            if (action === 'Save to file') {
                const saveUri = await vscode.window.showSaveDialog({
                    defaultUri: vscode.Uri.file(doc.uri.fsPath.replace(/\.[^.]+$/, '_Tests.md')),
                    filters: { 'Markdown': ['md'], 'All': ['*'] }
                });
                if (saveUri) {
                    await vscode.workspace.fs.writeFile(saveUri, Buffer.from(tests, 'utf-8'));
                    const openDoc = await vscode.workspace.openTextDocument(saveUri);
                    await vscode.window.showTextDocument(openDoc);
                    vscode.window.showInformationMessage('OneAI: Tests saved.');
                }
            }
            else if (action === 'Open in editor') {
                const newDoc = await vscode.workspace.openTextDocument({
                    content: tests,
                    language: 'markdown'
                });
                await vscode.window.showTextDocument(newDoc);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Generate Tests Error: " + error);
        }
    });
}
// ================================================================
// 4. Explain Module
// ================================================================
async function explainModule() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const fileName = vscode.workspace.asRelativePath(doc.uri);
    const lang = doc.languageId;
    const fullText = doc.getText();
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "OneAI: Analyzing module...",
        cancellable: false
    }, async () => {
        try {
            const prompt = `Объясни назначение и структуру модуля "${fileName}" (язык: ${lang}).

Опиши:
1. Общее назначение модуля (1-2 предложения)
2. Список всех процедур/функций с кратким описанием каждой
3. Ключевые зависимости и внешние вызовы
4. Потоки данных: что на вход, что на выход
5. Особенности и потенциальные проблемы

Формат — Markdown. Пиши на русском.

Код модуля:
${fullText}`;
            const explanation = await askOnce(prompt);
            if (!explanation) {
                vscode.window.showWarningMessage('OneAI: Empty response from AI.');
                return;
            }
            // Open in a new editor tab
            const newDoc = await vscode.workspace.openTextDocument({
                content: `# Описание модуля: ${fileName}\n\n${explanation}`,
                language: 'markdown'
            });
            await vscode.window.showTextDocument(newDoc, { viewColumn: vscode.ViewColumn.Beside });
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Explain Error: " + error);
        }
    });
}
// ================================================================
// 5. Document Entire Module (batch doc comments)
// ================================================================
async function documentModule() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const fileName = vscode.workspace.asRelativePath(doc.uri);
    const lang = doc.languageId;
    const fullText = doc.getText();
    // Find all routines
    const routineLines = [];
    for (let i = 0; i < doc.lineCount; i++) {
        if (/^\s*(Процедура|Procedure|Функция|Function)\s+/i.test(doc.lineAt(i).text)) {
            const routine = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(i, 0));
            if (routine && !routine.existingCommentRange) {
                // Only document routines that don't already have comments
                routineLines.push(i);
            }
        }
    }
    if (routineLines.length === 0) {
        vscode.window.showInformationMessage('OneAI: All procedures/functions already have documentation or none found.');
        return;
    }
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `OneAI: Documenting ${routineLines.length} routine(s)...`,
        cancellable: true
    }, async (progress, token) => {
        const numberedCode = fullText.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n');
        const routineInfo = routineLines.map(i => `- Строка ${i + 1}: ${doc.lineAt(i).text.trim()}`).join('\n');
        try {
            const prompt = `Добавь документирующие комментарии ко всем перечисленным процедурам/функциям в файле "${fileName}" (язык: ${lang}).

Процедуры/функции БЕЗ документации:
${routineInfo}

Используй стандарт 1С: заголовок, параметры, возвращаемое значение.
Комментарии должны начинаться с // и располагаться непосредственно перед объявлением процедуры/функции.

Код файла (со строчной нумерацией):
${numberedCode}

Верни ПОЛНЫЙ код файла с добавленными комментариями (без нумерации строк, без markdown, без объяснений).
Не меняй существующий код — только добавь комментарии.`;
            if (token.isCancellationRequested) {
                return;
            }
            progress.report({ message: 'Waiting for AI response...' });
            const documented = stripCodeFences(await askOnce(prompt));
            if (!documented || documented.length < 10) {
                vscode.window.showWarningMessage('OneAI: Empty response from AI.');
                return;
            }
            if (token.isCancellationRequested) {
                return;
            }
            // Show diff
            const origUri = vscode.Uri.parse('oneai-original:doc-' + encodeURIComponent(fileName));
            const newUri = vscode.Uri.parse('oneai-fixed:doc-' + encodeURIComponent(fileName));
            const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original', { provideTextDocumentContent: () => fullText });
            const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-fixed', { provideTextDocumentContent: () => documented });
            await vscode.commands.executeCommand('vscode.diff', origUri, newUri, `OneAI: Document ${routineLines.length} routine(s)`);
            const apply = await vscode.window.showInformationMessage(`Add documentation to ${routineLines.length} routine(s)?`, { modal: true }, 'Apply');
            d1.dispose();
            d2.dispose();
            if (apply === 'Apply') {
                const targetEditor = await vscode.window.showTextDocument(doc.uri);
                const fullRange = new vscode.Range(0, 0, targetEditor.document.lineCount - 1, targetEditor.document.lineAt(targetEditor.document.lineCount - 1).text.length);
                await targetEditor.edit(eb => eb.replace(fullRange, documented));
                vscode.window.showInformationMessage(`OneAI: Documented ${routineLines.length} routine(s).`);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Document Module Error: " + error);
        }
    });
}
// ================================================================
// 7. Rename / Translate Identifiers
// ================================================================
async function renameIdentifiers() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        return;
    }
    const doc = editor.document;
    const fileName = vscode.workspace.asRelativePath(doc.uri);
    const lang = doc.languageId;
    const fullText = doc.getText();
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "OneAI: Analyzing identifiers...",
        cancellable: true
    }, async (progress, token) => {
        try {
            // Step 1: Ask AI to find poor identifiers
            const analyzePrompt = `Проанализируй код файла "${fileName}" (язык: ${lang}) на предмет некачественных имён переменных, процедур, функций и параметров.

Найди:
- Однобуквенные имена (а, б, в, i, j, x)
- Транслитерацию (Znach, Massiv, Dokument)
- Невнятные сокращения (Перем1, Знч, пр)
- Имена, не соответствующие стандартам 1С

Для каждого плохого имени предложи осмысленное название на русском (стандарт 1С).

Верни результат в формате JSON-массива:
[{"old": "Знч", "new": "Значение", "reason": "Невнятное сокращение"}, ...]

Если плохих имён нет, верни пустой массив [].
Верни ТОЛЬКО JSON, без markdown, без комментариев.

Код:
${fullText}`;
            progress.report({ message: 'Analyzing identifiers...' });
            if (token.isCancellationRequested) {
                return;
            }
            const raw = stripCodeFences(await askOnce(analyzePrompt));
            let renames = [];
            try {
                const jsonMatch = raw.match(/\[[\s\S]*\]/);
                if (jsonMatch) {
                    renames = JSON.parse(jsonMatch[0]);
                }
            }
            catch {
                vscode.window.showWarningMessage('OneAI: Could not parse rename suggestions.');
                console.log('OneAI Rename raw:', raw);
                return;
            }
            if (renames.length === 0) {
                vscode.window.showInformationMessage('OneAI: All identifiers look good!');
                return;
            }
            if (token.isCancellationRequested) {
                return;
            }
            // Step 2: Let user pick which renames to apply
            const items = renames.map(r => ({
                label: `${r.old} → ${r.new}`,
                description: r.reason,
                picked: true,
                rename: r
            }));
            const picked = await vscode.window.showQuickPick(items, {
                canPickMany: true,
                placeHolder: `Found ${renames.length} identifier(s) to rename. Select which to apply:`
            });
            if (!picked || picked.length === 0) {
                return;
            }
            // Step 3: Apply renames
            progress.report({ message: 'Applying renames...' });
            const renameInstructions = picked.map(p => `- "${p.rename.old}" → "${p.rename.new}"`).join('\n');
            const renamePrompt = `Переименуй следующие идентификаторы в коде файла "${fileName}" (язык: ${lang}):

${renameInstructions}

ВАЖНО: Замени ВСЕ вхождения каждого идентификатора (объявления, использования, параметры).
Не меняй строковые литералы и комментарии.
Не меняй ничего кроме указанных переименований.

Код:
${fullText}

Верни ПОЛНЫЙ исправленный код файла (без markdown, без объяснений).`;
            if (token.isCancellationRequested) {
                return;
            }
            const renamed = stripCodeFences(await askOnce(renamePrompt));
            if (!renamed || renamed.length < 10) {
                vscode.window.showWarningMessage('OneAI: Empty response from AI.');
                return;
            }
            // Show diff
            const origUri = vscode.Uri.parse('oneai-original:rename-' + encodeURIComponent(fileName));
            const newUri = vscode.Uri.parse('oneai-fixed:rename-' + encodeURIComponent(fileName));
            const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original', { provideTextDocumentContent: () => fullText });
            const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-fixed', { provideTextDocumentContent: () => renamed });
            await vscode.commands.executeCommand('vscode.diff', origUri, newUri, `OneAI: Rename ${picked.length} identifier(s)`);
            const apply = await vscode.window.showInformationMessage(`Apply ${picked.length} rename(s)?`, { modal: true }, 'Apply');
            d1.dispose();
            d2.dispose();
            if (apply === 'Apply') {
                const targetEditor = await vscode.window.showTextDocument(doc.uri);
                const fullRange = new vscode.Range(0, 0, targetEditor.document.lineCount - 1, targetEditor.document.lineAt(targetEditor.document.lineCount - 1).text.length);
                await targetEditor.edit(eb => eb.replace(fullRange, renamed));
                vscode.window.showInformationMessage(`OneAI: Renamed ${picked.length} identifier(s).`);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage("OneAI Rename Error: " + error);
        }
    });
}
//# sourceMappingURL=workflows.js.map