import * as vscode from 'vscode';
import { ChatPanel } from './webviewProvider';
import { RoutineExtractor } from './routineExtractor';
import { OneCAiConnector } from './OneCAiConnector';
import { loadSettings } from './settingsLoader';
import { ChatMessage } from './chatModels';

async function callAiServiceForDocumentation(prompt: string): Promise<string> {
    try {
        const cfg = await loadSettings();
        if (!cfg || !cfg.token) {
            throw new Error('Missing token in .vscode/settings.json');
        }

        const connector = new OneCAiConnector(
            cfg.token,
            cfg.base_url || 'https://code.1c.ai',
            cfg.timeout || 30,
            cfg.debug || false
        );

        const conversationId = await connector.start_conversation();

        let response = '';
        await connector.ask_question(conversationId, prompt, (partialText) => {
            response = partialText;
        });

        response = response.replace(/```[\s\S]*?\n/, '');
        response = response.replace(/```\s*$/, '');

        response = response.trim();

        return response;
    } catch (error) {
        console.error('Error calling AI service:', error);
        throw error;
    }
}

export function activate(context: vscode.ExtensionContext) {
	console.log('Congratulations, your extension "one-ai" is now active!');

	const chatPanel = new ChatPanel(context);
	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(ChatPanel.viewType, chatPanel)
	);

	context.subscriptions.push(
		vscode.window.onDidChangeTextEditorSelection(event => {
            chatPanel.handleSelectionChange(event);
        })
	);

	const sendToChatCommand = vscode.commands.registerCommand('one-ai.sendToChat', () => {
		const editor = vscode.window.activeTextEditor;
		if (editor) {
			const selection = editor.selection;
			const text = editor.document.getText(selection);

			chatPanel.sendSelectedTextToChat(text);
		}
	});

	context.subscriptions.push(sendToChatCommand);

	let generateDocCommand = vscode.commands.registerCommand('one-ai.generateDocComment', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        const document = editor.document;
        const position = editor.selection.active;

        const routine = RoutineExtractor.extract(document, position);

        if (!routine) {
            vscode.window.showWarningMessage('The cursor must be inside a Procedure or Function');
            return;
        }

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: "AI-Friend: Documentation generation...",
            cancellable: false
        }, async (progress: any) => {
            try {
                const prompt = `Сгенерируй документирующий комментарий на языке 1С для следующего кода.
                Используй стандарт: заголовок, параметры, возвращаемое значение.
                Верни ТОЛЬКО текст комментария без дополнительного форматирования.
                Код:\n${routine.fullText}`;

                const aiResponse = await callAiServiceForDocumentation(prompt);

                if (aiResponse) {
                    let formattedResponse = aiResponse.trim();

                    const lines = formattedResponse.split('\n');
                    const formattedLines = lines.map(line => {
                        const trimmedLine = line.trim();

                        if (trimmedLine === '') {
                            return '//';
                        } else if (trimmedLine.startsWith('//')) {
                            return trimmedLine;
                        } else {
                            return '// ' + trimmedLine;
                        }
                    });

                    formattedResponse = formattedLines.join('\n') + '\n';

                    const snippet = new vscode.SnippetString(formattedResponse);

                    if (routine.existingCommentRange) {
                        await editor.insertSnippet(snippet, routine.existingCommentRange);
                    } else {
                        const insertPos = routine.documentationInsertPosition;
                        let finalSnippet = snippet;

                        if (insertPos.line > 0) {
                            const previousLine = document.lineAt(insertPos.line - 1);
                            if (previousLine.text.trim() !== '') {
                                finalSnippet = new vscode.SnippetString('\n' + formattedResponse);
                            }
                        }

                        await editor.insertSnippet(finalSnippet, routine.documentationInsertPosition);
                    }
                }
            } catch (error) {
                vscode.window.showErrorMessage("Error AI: " + error);
            }
        });
    });

    context.subscriptions.push(generateDocCommand);
}

export function deactivate() {}
