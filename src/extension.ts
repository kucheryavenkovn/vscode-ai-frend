import * as vscode from 'vscode';
import { ChatPanel } from './webviewProvider';
import { RoutineExtractor } from './routineExtractor';
import { OneCAiConnector } from './OneCAiConnector';
import { loadSettings } from './settingsLoader';
import { ChatMessage } from './chatModels';
import { fixDiagnostics, implementTodos, generateTests, explainModule, documentModule, renameIdentifiers } from './workflows';

// ---- Shared helper: get a one-shot AI connector ----

async function getConnector(): Promise<OneCAiConnector> {
    const cfg = await loadSettings();
    if (!cfg || !cfg.token) {
        throw new Error('Missing token — configure one-ai.token in Settings');
    }
    return new OneCAiConnector(
        cfg.token,
        cfg.base_url || 'https://code.1c.ai',
        cfg.timeout || 30,
        cfg.debug || false
    );
}

async function askOnce(prompt: string): Promise<string> {
    const connector = await getConnector();
    const convId = await connector.start_conversation();
    let response = '';
    await connector.ask_question(convId, prompt, (partial) => { response = partial; });
    return response.trim();
}

/** Strip leading/trailing code fences that the model sometimes wraps around output */
function stripCodeFences(text: string): string {
    let s = text.replace(/^```[\w]*\n?/, '');
    s = s.replace(/\n?```\s*$/, '');
    return s.trim();
}

// ---- Diagnostics collection for code review ----
let reviewDiagnostics: vscode.DiagnosticCollection;

export function activate(context: vscode.ExtensionContext) {
    console.log('Congratulations, your extension "one-ai" is now active!');

    reviewDiagnostics = vscode.languages.createDiagnosticCollection('one-ai-review');
    context.subscriptions.push(reviewDiagnostics);

    const chatPanel = new ChatPanel(context);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(ChatPanel.viewType, chatPanel)
    );

    // Track text selection changes and show context in the chat panel
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection(event => {
            chatPanel.handleSelectionChange(event);
        })
    );

    // ================================================================
    // 1. Send to Chat — with file context
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.sendToChat', () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) { return; }

            const selection = editor.selection;
            const selectedText = editor.document.getText(selection);
            const fileName = vscode.workspace.asRelativePath(editor.document.uri);
            const lang = editor.document.languageId;

            // Build context-rich text to insert into the chat input
            let contextText = '';
            if (selectedText) {
                contextText = `Файл: ${fileName} (${lang})\nВыделенный код:\n\`\`\`${lang}\n${selectedText}\n\`\`\`\n`;
            } else {
                // No selection — send the whole file
                const fullText = editor.document.getText();
                contextText = `Файл: ${fileName} (${lang})\n\`\`\`${lang}\n${fullText}\n\`\`\`\n`;
            }
            chatPanel.sendSelectedTextToChat(contextText);
        })
    );

    // ================================================================
    // 2. Generate doc comment (existing)
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.generateDocComment', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) { return; }

            const routine = RoutineExtractor.extract(editor.document, editor.selection.active);
            if (!routine) {
                vscode.window.showWarningMessage('The cursor must be inside a Procedure or Function');
                return;
            }

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "OneAI: Documentation generation...",
                cancellable: false
            }, async () => {
                try {
                    const prompt = `Сгенерируй документирующий комментарий на языке 1С для следующего кода.
Используй стандарт: заголовок, параметры, возвращаемое значение.
Верни ТОЛЬКО текст комментария без дополнительного форматирования.
Код:\n${routine.fullText}`;

                    let aiResponse = stripCodeFences(await askOnce(prompt));
                    if (!aiResponse) { return; }

                    const lines = aiResponse.split('\n').map(line => {
                        const t = line.trim();
                        if (t === '') { return '//'; }
                        return t.startsWith('//') ? t : '// ' + t;
                    });
                    const formatted = lines.join('\n') + '\n';
                    const snippet = new vscode.SnippetString(formatted);

                    if (routine.existingCommentRange) {
                        await editor.insertSnippet(snippet, routine.existingCommentRange);
                    } else {
                        const pos = routine.documentationInsertPosition;
                        let final = snippet;
                        if (pos.line > 0 && editor.document.lineAt(pos.line - 1).text.trim() !== '') {
                            final = new vscode.SnippetString('\n' + formatted);
                        }
                        await editor.insertSnippet(final, pos);
                    }
                } catch (error) {
                    vscode.window.showErrorMessage("OneAI Error: " + error);
                }
            });
        })
    );

    // ================================================================
    // 3. Refactor with AI — diff preview
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.refactorWithAI', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) { return; }

            const selection = editor.selection;
            if (selection.isEmpty) {
                vscode.window.showWarningMessage('Select the code you want to refactor');
                return;
            }

            const selectedText = editor.document.getText(selection);
            const fileName = vscode.workspace.asRelativePath(editor.document.uri);
            const lang = editor.document.languageId;

            const instruction = await vscode.window.showInputBox({
                prompt: 'What should the AI change?',
                placeHolder: 'e.g. "extract into a function", "optimize performance"',
            });
            if (!instruction) { return; }

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "OneAI: Refactoring...",
                cancellable: false
            }, async () => {
                try {
                    const prompt = `Refactor the following code from file "${fileName}" (language: ${lang}).
Instruction: ${instruction}
Return ONLY the refactored code, no explanations, no markdown fences.
Code:
${selectedText}`;

                    const refactored = stripCodeFences(await askOnce(prompt));
                    if (!refactored) { return; }

                    // Build a virtual document with the original content
                    const originalUri = vscode.Uri.parse('oneai-original:' + fileName + '#original');
                    const refactoredUri = vscode.Uri.parse('oneai-refactored:' + fileName + '#refactored');

                    const originalProvider = new (class implements vscode.TextDocumentContentProvider {
                        provideTextDocumentContent() { return selectedText; }
                    })();
                    const refactoredProvider = new (class implements vscode.TextDocumentContentProvider {
                        provideTextDocumentContent() { return refactored; }
                    })();

                    const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original', originalProvider);
                    const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-refactored', refactoredProvider);

                    await vscode.commands.executeCommand('vscode.diff',
                        originalUri, refactoredUri,
                        `OneAI Refactor: ${instruction}`
                    );

                    // Offer to apply (modal so it doesn't auto-dismiss)
                    const apply = await vscode.window.showInformationMessage(
                        'Apply the refactored code?', { modal: true }, 'Apply'
                    );

                    d1.dispose();
                    d2.dispose();

                    if (apply === 'Apply') {
                        // Re-open the original document to get a valid editor
                        const targetEditor = await vscode.window.showTextDocument(editor.document.uri);
                        await targetEditor.edit(editBuilder => {
                            editBuilder.replace(selection, refactored);
                        });
                        vscode.window.showInformationMessage('Refactored code applied!');
                    }
                } catch (error) {
                    vscode.window.showErrorMessage("OneAI Refactor Error: " + error);
                }
            });
        })
    );

    // ================================================================
    // 4. Code Review — diagnostics
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.reviewCode', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) { return; }

            const doc = editor.document;
            const fileName = vscode.workspace.asRelativePath(doc.uri);
            const lang = doc.languageId;
            const selection = editor.selection;

            // If there's a selection — review only the selected fragment;
            // otherwise review the whole file.
            const hasSelection = !selection.isEmpty;
            const startLine1 = hasSelection ? selection.start.line + 1 : 1; // 1-based first line
            const codeRaw = hasSelection ? doc.getText(selection) : doc.getText();

            // Number each line with its REAL file line number so the model
            // returns exact line numbers that map directly to the editor.
            const numberedCode = codeRaw.split('\n').map((line, i) => {
                return `${startLine1 + i}: ${line}`;
            }).join('\n');

            const scopeLabel = hasSelection ? 'выделенного фрагмента' : 'файла';

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "OneAI: Code review...",
                cancellable: false
            }, async () => {
                try {
                    const prompt = `Проведи ревью кода из ${scopeLabel} "${fileName}" (язык: ${lang}).
Каждая строка пронумерована реальным номером строки файла в формате "НОМЕР: код".
Для каждого замечания укажи ТОЧНЫЙ номер строки из нумерации слева и описание проблемы в формате JSON-массива:
[{"line": 483, "message": "описание проблемы", "severity": "warning"}]
severity может быть: "error", "warning", "info", "hint".
Если замечаний нет, верни пустой массив [].
Верни ТОЛЬКО JSON, без markdown, без комментариев.
Код:
${numberedCode}`;

                    const raw = stripCodeFences(await askOnce(prompt));
                    let issues: Array<{line: number; message: string; severity?: string}> = [];
                    try {
                        const jsonMatch = raw.match(/\[[\s\S]*\]/);
                        if (jsonMatch) {
                            issues = JSON.parse(jsonMatch[0]);
                        }
                    } catch {
                        vscode.window.showWarningMessage('Could not parse review results. See Output for raw response.');
                        console.log('OneAI Review raw:', raw);
                        return;
                    }

                    const diagnostics: vscode.Diagnostic[] = issues.map(issue => {
                        // The model returns real 1-based file line numbers (from the numbering we provided)
                        const fileLine0 = Math.max(0, (issue.line || 1) - 1);
                        const clampedLine = Math.min(fileLine0, doc.lineCount - 1);
                        const range = new vscode.Range(
                            clampedLine, 0,
                            clampedLine, doc.lineAt(clampedLine).text.length
                        );

                        let severity: vscode.DiagnosticSeverity;
                        switch (issue.severity) {
                            case 'error': severity = vscode.DiagnosticSeverity.Error; break;
                            case 'info': severity = vscode.DiagnosticSeverity.Information; break;
                            case 'hint': severity = vscode.DiagnosticSeverity.Hint; break;
                            default: severity = vscode.DiagnosticSeverity.Warning;
                        }

                        const diag = new vscode.Diagnostic(range, issue.message, severity);
                        diag.source = 'OneAI';
                        return diag;
                    });

                    reviewDiagnostics.set(doc.uri, diagnostics);
                    if (diagnostics.length === 0) {
                        vscode.window.showInformationMessage('OneAI: No issues found — code looks good!');
                    } else {
                        vscode.window.showInformationMessage(`OneAI: Found ${diagnostics.length} issue(s). Check the Problems panel.`);
                    }
                } catch (error) {
                    vscode.window.showErrorMessage("OneAI Review Error: " + error);
                }
            });
        })
    );

    // ================================================================
    // Workflow commands
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.fixDiagnostics', fixDiagnostics),
        vscode.commands.registerCommand('one-ai.implementTodos', implementTodos),
        vscode.commands.registerCommand('one-ai.generateTests', generateTests),
        vscode.commands.registerCommand('one-ai.explainModule', explainModule),
        vscode.commands.registerCommand('one-ai.documentModule', documentModule),
        vscode.commands.registerCommand('one-ai.renameIdentifiers', renameIdentifiers)
    );

    // ================================================================
    // Fix single diagnostic (called from CodeAction lightbulb)
    // ================================================================
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.fixSingleDiagnostic', async (docUri: vscode.Uri, diagRange: vscode.Range, diagMessage: string) => {
            // Find or open the target document
            const doc = await vscode.workspace.openTextDocument(docUri);
            const fileName = vscode.workspace.asRelativePath(docUri);
            const lang = doc.languageId;
            const fullText = doc.getText();

            // Number lines with real file line numbers
            const numberedCode = fullText.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n');

            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "OneAI: Fixing diagnostic...",
                cancellable: false
            }, async () => {
                try {
                    const prompt = `Исправь следующую ошибку/предупреждение в файле "${fileName}" (язык: ${lang}).

Диагностика (строка ${diagRange.start.line + 1}): ${diagMessage}

Код файла (со строчной нумерацией):
${numberedCode}

Верни ПОЛНЫЙ исправленный код файла (без нумерации строк, без markdown, без объяснений).
Исправь ТОЛЬКО указанную проблему, не меняй остальной код.`;

                    const fixed = stripCodeFences(await askOnce(prompt));
                    if (!fixed || fixed.length < 10) { return; }

                    // Show diff of the whole file
                    const origUri = vscode.Uri.parse('oneai-original:fix-' + encodeURIComponent(diagMessage.slice(0, 30)));
                    const fixedUri = vscode.Uri.parse('oneai-fixed:fix-' + encodeURIComponent(diagMessage.slice(0, 30)));

                    const d1 = vscode.workspace.registerTextDocumentContentProvider('oneai-original',
                        { provideTextDocumentContent: () => fullText });
                    const d2 = vscode.workspace.registerTextDocumentContentProvider('oneai-fixed',
                        { provideTextDocumentContent: () => fixed });

                    await vscode.commands.executeCommand('vscode.diff', origUri, fixedUri,
                        `OneAI Fix: ${diagMessage.slice(0, 60)}`);

                    const apply = await vscode.window.showInformationMessage(
                        'Apply this fix?', { modal: true }, 'Apply'
                    );

                    d1.dispose();
                    d2.dispose();

                    if (apply === 'Apply') {
                        const targetEditor = await vscode.window.showTextDocument(docUri);
                        const fullRange = new vscode.Range(0, 0, targetEditor.document.lineCount - 1, targetEditor.document.lineAt(targetEditor.document.lineCount - 1).text.length);
                        await targetEditor.edit(eb => eb.replace(fullRange, fixed));
                        vscode.window.showInformationMessage('OneAI: Fix applied.');
                    }
                } catch (error) {
                    vscode.window.showErrorMessage("OneAI Fix Error: " + error);
                }
            });
        })
    );

    // Send diagnostic to chat
    context.subscriptions.push(
        vscode.commands.registerCommand('one-ai.sendDiagnosticToChat', (docUri: vscode.Uri, diagRange: vscode.Range, diagMessage: string) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) { return; }

            const doc = editor.document;
            const fileName = vscode.workspace.asRelativePath(docUri);
            const lang = doc.languageId;

            // Get context lines around the diagnostic
            const ctxStart = Math.max(0, diagRange.start.line - 5);
            const ctxEnd = Math.min(doc.lineCount - 1, diagRange.end.line + 5);
            const ctxRange = new vscode.Range(ctxStart, 0, ctxEnd, doc.lineAt(ctxEnd).text.length);
            const codeFragment = doc.getText(ctxRange);

            const text = `Ошибка в файле ${fileName}, строка ${diagRange.start.line + 1}:\n${diagMessage}\n\nКод:\n\`\`\`${lang}\n${codeFragment}\n\`\`\`\n\nКак исправить?`;
            chatPanel.sendSelectedTextToChat(text);
        })
    );

    // ================================================================
    // CodeActionProvider — lightbulb for diagnostics
    // ================================================================
    const codeActionProvider = vscode.languages.registerCodeActionsProvider(
        { pattern: '**' },
        {
            provideCodeActions(
                document: vscode.TextDocument,
                range: vscode.Range | vscode.Selection,
                context: vscode.CodeActionContext,
                _token: vscode.CancellationToken
            ): vscode.CodeAction[] {
                const actions: vscode.CodeAction[] = [];

                for (const diag of context.diagnostics) {
                    // "Fix with OneAI" action
                    const fixAction = new vscode.CodeAction(
                        `Fix with OneAI: ${diag.message.slice(0, 60)}`,
                        vscode.CodeActionKind.QuickFix
                    );
                    fixAction.command = {
                        command: 'one-ai.fixSingleDiagnostic',
                        title: 'Fix with OneAI',
                        arguments: [document.uri, diag.range, diag.message]
                    };
                    fixAction.diagnostics = [diag];
                    fixAction.isPreferred = false;
                    actions.push(fixAction);

                    // "Send to OneAI Chat" action
                    const chatAction = new vscode.CodeAction(
                        `Ask OneAI about: ${diag.message.slice(0, 60)}`,
                        vscode.CodeActionKind.QuickFix
                    );
                    chatAction.command = {
                        command: 'one-ai.sendDiagnosticToChat',
                        title: 'Send to OneAI Chat',
                        arguments: [document.uri, diag.range, diag.message]
                    };
                    chatAction.diagnostics = [diag];
                    actions.push(chatAction);
                }

                return actions;
            }
        },
        { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
    );
    context.subscriptions.push(codeActionProvider);

    // ================================================================
    // 5. Inline Code Completion (optimised)
    // ================================================================

    // Persistent state for the completion provider
    let completionConnector: OneCAiConnector | null = null;
    let completionConvId: string | null = null;

    // Simple LRU cache: prefix-hash → completion text
    const completionCache = new Map<string, string>();
    const CACHE_MAX = 50;

    // Debounce: track the latest request version so stale ones are discarded
    let completionRequestSeq = 0;

    /** Get or create a long-lived connector + conversation for completions */
    async function getCompletionSession(): Promise<{connector: OneCAiConnector; convId: string}> {
        if (completionConnector && completionConvId) {
            return { connector: completionConnector, convId: completionConvId };
        }
        completionConnector = await getConnector();
        completionConvId = await completionConnector.start_conversation();
        return { connector: completionConnector, convId: completionConvId };
    }

    /** Reset session (e.g. after error or settings change) */
    function resetCompletionSession() {
        completionConnector = null;
        completionConvId = null;
    }

    /** Simple string hash for cache keys */
    function hashKey(s: string): string {
        let h = 0;
        for (let i = 0; i < s.length; i++) {
            h = ((h << 5) - h + s.charCodeAt(i)) | 0;
        }
        return h.toString(36);
    }

    const completionProvider = vscode.languages.registerInlineCompletionItemProvider(
        { pattern: '**' },
        {
            async provideInlineCompletionItems(
                document: vscode.TextDocument,
                position: vscode.Position,
                _context: vscode.InlineCompletionContext,
                token: vscode.CancellationToken
            ): Promise<vscode.InlineCompletionItem[] | undefined> {

                // Check if completion is enabled in settings
                const cfg = vscode.workspace.getConfiguration('one-ai');
                if (cfg.get<boolean>('completion.enabled') === false) {
                    return undefined;
                }

                // Only trigger on BSL files (configurable later)
                if (document.languageId !== 'bsl') {
                    return undefined;
                }

                // Don't trigger on empty/whitespace-only lines or very short prefixes
                const currentLine = document.lineAt(position.line).text.substring(0, position.character);
                if (currentLine.trim().length < 3) {
                    return undefined;
                }

                // Debounce: wait before sending the request.
                // If a newer keystroke arrives, this request's token gets cancelled.
                const mySeq = ++completionRequestSeq;
                const debounceMs = cfg.get<number>('completion.debounce') ?? 600;

                await new Promise<void>(resolve => setTimeout(resolve, debounceMs));

                // After debounce, check if this request is still the latest
                if (token.isCancellationRequested || mySeq !== completionRequestSeq) {
                    return undefined;
                }

                // Build context
                const startLine = Math.max(0, position.line - 50);
                const endLine = Math.min(document.lineCount - 1, position.line + 10);
                const prefix = document.getText(new vscode.Range(startLine, 0, position.line, position.character));
                const suffix = document.getText(new vscode.Range(position.line, position.character, endLine, document.lineAt(endLine).text.length));

                // Check cache
                const cacheKey = hashKey(prefix + '|' + suffix);
                const cached = completionCache.get(cacheKey);
                if (cached) {
                    return [new vscode.InlineCompletionItem(cached, new vscode.Range(position, position))];
                }

                try {
                    const session = await getCompletionSession();

                    // Final cancellation check before the expensive API call
                    if (token.isCancellationRequested || mySeq !== completionRequestSeq) {
                        return undefined;
                    }

                    const prompt = `Ты — автодополнение кода 1С. Продолжи код РОВНО с того места, где он обрывается.
Верни ТОЛЬКО продолжение кода (1-5 строк), без объяснений, без повторения существующего кода, без markdown.
Контекст перед курсором:
${prefix}
Контекст после курсора:
${suffix}`;

                    let completion = '';
                    await session.connector.ask_question(session.convId, prompt, (partial) => {
                        completion = partial;
                    });
                    completion = stripCodeFences(completion);

                    if (!completion || completion.length < 2) {
                        return undefined;
                    }

                    // Store in cache (evict oldest if full)
                    if (completionCache.size >= CACHE_MAX) {
                        const firstKey = completionCache.keys().next().value;
                        if (firstKey !== undefined) {
                            completionCache.delete(firstKey);
                        }
                    }
                    completionCache.set(cacheKey, completion);

                    // Final check — user may have typed more while we waited for the API
                    if (token.isCancellationRequested || mySeq !== completionRequestSeq) {
                        return undefined;
                    }

                    return [new vscode.InlineCompletionItem(
                        completion,
                        new vscode.Range(position, position)
                    )];
                } catch (err) {
                    // Session might be stale (e.g. token expired, server reset)
                    resetCompletionSession();
                    if (cfg.get<boolean>('debug')) {
                        console.error('OneAI completion error:', err);
                    }
                    return undefined;
                }
            }
        }
    );
    context.subscriptions.push(completionProvider);

    // Reset completion session when settings change (token, base_url, etc.)
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('one-ai')) {
                resetCompletionSession();
                completionCache.clear();
            }
        })
    );
}

export function deactivate() {}
