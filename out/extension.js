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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const webviewProvider_1 = require("./webviewProvider");
const routineExtractor_1 = require("./routineExtractor");
const OneCAiConnector_1 = require("./OneCAiConnector");
const settingsLoader_1 = require("./settingsLoader");
async function callAiServiceForDocumentation(prompt) {
    try {
        const cfg = await (0, settingsLoader_1.loadSettings)();
        if (!cfg || !cfg.token) {
            throw new Error('Missing token in .vscode/settings.json');
        }
        const connector = new OneCAiConnector_1.OneCAiConnector(cfg.token, cfg.base_url || 'https://code.1c.ai', cfg.timeout || 30, cfg.debug || false);
        // Start a temporary conversation for this request
        const conversationId = await connector.start_conversation();
        // Ask the question and get the response
        let response = '';
        await connector.ask_question(conversationId, prompt, (partialText) => {
            response = partialText;
        });
        // Clean up the response to remove any markdown formatting
        // Remove triple backticks and language specifiers if present
        response = response.replace(/```[\s\S]*?\n/, ''); // Remove opening backticks with possible language specifier
        response = response.replace(/```\s*$/, ''); // Remove closing backticks
        // Just return the clean response without automatic formatting
        // The formatting will be handled in the calling function
        response = response.trim();
        return response;
    }
    catch (error) {
        console.error('Error calling AI service:', error);
        throw error;
    }
}
function activate(context) {
    console.log('Congratulations, your extension "one-ai" is now active!');
    // Register the chat panel command
    const chatPanel = new webviewProvider_1.ChatPanel(context);
    context.subscriptions.push(vscode.window.registerWebviewViewProvider(webviewProvider_1.ChatPanel.viewType, chatPanel));
    // Register the send to chat command
    const sendToChatCommand = vscode.commands.registerCommand('one-ai.sendToChat', () => {
        const editor = vscode.window.activeTextEditor;
        if (editor) {
            const selection = editor.selection;
            const text = editor.document.getText(selection);
            // Send the selected text to the chat panel
            chatPanel.sendSelectedTextToChat(text);
        }
    });
    context.subscriptions.push(sendToChatCommand);
    // Register generate docs command
    let generateDocCommand = vscode.commands.registerCommand('one-ai.generateDocComment', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor)
            return;
        const document = editor.document;
        const position = editor.selection.active;
        const routine = routineExtractor_1.RoutineExtractor.extract(document, position);
        if (!routine) {
            vscode.window.showWarningMessage('The cursor must be inside a Procedure or Function');
            return;
        }
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: "AI-Friend: Documentation generation...",
            cancellable: false
        }, async (progress) => {
            try {
                const prompt = `Сгенерируй документирующий комментарий на языке 1С для следующего кода.
                Используй стандарт: заголовок, параметры, возвращаемое значение.
                Верни ТОЛЬКО текст комментария без дополнительного форматирования.
                Код:\n${routine.fullText}`;
                const aiResponse = await callAiServiceForDocumentation(prompt);
                if (aiResponse) {
                    // Форматируем ответ для вставки как комментарий 1С
                    // Убираем лишние переносы строк в начале и конце
                    let formattedResponse = aiResponse.trim();
                    // Разбиваем на строки и обрабатываем каждую
                    const lines = formattedResponse.split('\n');
                    const formattedLines = lines.map(line => {
                        const trimmedLine = line.trim();
                        if (trimmedLine === '') {
                            return '//'; // Для пустых строк просто "//"
                        }
                        else if (trimmedLine.startsWith('//')) {
                            // Если строка уже начинается с комментария, оставляем как есть
                            return trimmedLine;
                        }
                        else {
                            // Иначе добавляем префикс "// "
                            return '// ' + trimmedLine;
                        }
                    });
                    formattedResponse = formattedLines.join('\n') + '\n'; // Добавляем один перевод строки в конце
                    const snippet = new vscode.SnippetString(formattedResponse);
                    // Используем новую логику: если есть существующий комментарий, заменяем его,
                    // иначе вставляем в позицию для вставки
                    if (routine.existingCommentRange) {
                        // Заменяем существующий комментарий
                        await editor.insertSnippet(snippet, routine.existingCommentRange);
                    }
                    else {
                        // Проверяем, если вставка происходит сразу после любой непустой строки,
                        // добавляем пустую строку перед комментарием для разделения
                        const insertPos = routine.documentationInsertPosition;
                        let finalSnippet = snippet;
                        if (insertPos.line > 0) {
                            const previousLine = document.lineAt(insertPos.line - 1);
                            // Проверяем, является ли предыдущая строка непустой (содержит не только пробельные символы)
                            if (previousLine.text.trim() !== '') {
                                // Если предыдущая строка непустая, добавляем пустую строку перед комментарием
                                finalSnippet = new vscode.SnippetString('\n' + formattedResponse);
                            }
                        }
                        // Вставляем в новую позицию
                        await editor.insertSnippet(finalSnippet, routine.documentationInsertPosition);
                    }
                }
            }
            catch (error) {
                vscode.window.showErrorMessage("Error AI: " + error);
            }
        });
    });
    context.subscriptions.push(generateDocCommand);
}
function deactivate() { }
//# sourceMappingURL=extension.js.map