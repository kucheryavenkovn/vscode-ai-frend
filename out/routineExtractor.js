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
exports.RoutineExtractor = void 0;
const vscode = __importStar(require("vscode"));
/**
 * Утилита для извлечения процедур и функций 1С из текстового документа.
 */
class RoutineExtractor {
    // Паттерны для 1С (регистронезависимые)
    static ROUTINE_DECLARATION = /^\s*(Процедура|Procedure|Функция|Function)/i;
    static EXECUTION_DIRECTIVE_PATTERN = /^\s*&/; // Инструкция исполнения (например, &НаСервере)
    static END_PATTERN = /^\s*(КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)/i;
    static COMMENT_PATTERN = /^\s*\/\//; // Комментарий 1С
    /**
     * Извлекает контекст процедуры или функции, в которой находится курсор.
     * @param document Текущий текстовый документ.
     * @param position Позиция курсора.
     * @returns Объект RoutineContext или null, если процедура/функция не найдена.
     */
    static extract(document, position) {
        // 1. Найти диапазон самой процедуры (от Процедура до КонецПроцедуры) для отправки в сервис
        let startLine = position.line;
        let endLine = position.line;
        // Ищем строку объявления процедуры/функции вверх от позиции курсора
        while (startLine >= 0) {
            const lineText = document.lineAt(startLine).text;
            if (this.ROUTINE_DECLARATION.test(lineText)) {
                // Нашли объявление нашей процедуры/функции
                break;
            }
            if (this.END_PATTERN.test(lineText) && startLine !== position.line) {
                // Мы уперлись в конец другой процедуры/функции
                return null;
            }
            startLine--;
        }
        if (startLine < 0)
            return null; // Не удалось найти объявление
        const routineDeclarationLine = startLine;
        // Ищем конец процедуры/функции вниз от объявления
        endLine = routineDeclarationLine;
        while (endLine < document.lineCount) {
            const lineText = document.lineAt(endLine).text;
            if (this.END_PATTERN.test(lineText))
                break;
            endLine++;
        }
        if (endLine >= document.lineCount)
            return null; // Не удалось найти конец
        // Диапазон процедуры для отправки в AI
        const routineBodyRangeForAI = new vscode.Range(new vscode.Position(routineDeclarationLine, 0), new vscode.Position(endLine, document.lineAt(endLine).text.length));
        // 2. Определить место вставки/замены (над Процедурой или над &....)
        let insertPosition;
        // Проверим, есть ли директива выполнения (&) перед объявлением процедуры
        let executionDirectiveLine = -1;
        for (let i = routineDeclarationLine - 1; i >= 0; i--) {
            const lineText = document.lineAt(i).text;
            if (this.EXECUTION_DIRECTIVE_PATTERN.test(lineText)) {
                executionDirectiveLine = i;
                break;
            }
            // Если встречаем другую процедуру или конец процедуры, останавливаемся
            if (this.ROUTINE_DECLARATION.test(lineText) || this.END_PATTERN.test(lineText)) {
                break;
            }
        }
        // 3. Определить диапазон удаляемого текущего комментария
        let existingCommentRange = undefined;
        // Проверим строки выше объявления процедуры на наличие комментариев
        // Если есть директива &, ищем комментарии над ней
        // Если нет директивы, ищем комментарии над объявлением
        const searchStartLine = executionDirectiveLine !== -1 ? executionDirectiveLine : routineDeclarationLine;
        // Ищем последовательные строки комментариев и пустых строк выше точки вставки
        let commentStartLine = searchStartLine;
        let foundComment = false;
        for (let i = searchStartLine - 1; i >= 0; i--) {
            const lineText = document.lineAt(i).text;
            const isEmpty = /^\s*$/.test(lineText);
            const isComment = this.COMMENT_PATTERN.test(lineText);
            if (isEmpty || isComment) {
                commentStartLine = i;
                if (isComment) {
                    foundComment = true; // Зафиксировать, что мы действительно нашли комментарий, а не просто пустую строку
                }
            }
            else {
                // Нашли "твердую" границу - другую строку кода
                break;
            }
        }
        // Если есть комментарии (а не просто пустые строки), определяем диапазон
        if (foundComment && commentStartLine < searchStartLine) {
            existingCommentRange = new vscode.Range(new vscode.Position(commentStartLine, 0), new vscode.Position(searchStartLine, 0));
        }
        // 4. Скорректировать место вставки/замены на диапазон удаляемого текущего комментария
        if (existingCommentRange) {
            // Если есть существующий комментарий, вставляем туда (замена)
            insertPosition = new vscode.Position(commentStartLine, 0);
        }
        else {
            // Если нет существующего комментария, вставляем перед директивой или перед объявлением
            const insertionLine = executionDirectiveLine !== -1 ? executionDirectiveLine : routineDeclarationLine;
            insertPosition = new vscode.Position(insertionLine, 0);
        }
        // Возвращаем контекст
        return {
            fullText: document.getText(routineBodyRangeForAI),
            bodyRange: routineBodyRangeForAI,
            headerRange: new vscode.Range(routineDeclarationLine, 0, routineDeclarationLine, document.lineAt(routineDeclarationLine).text.length),
            documentationInsertPosition: insertPosition,
            existingCommentRange: existingCommentRange
        };
    }
}
exports.RoutineExtractor = RoutineExtractor;
//# sourceMappingURL=routineExtractor.js.map