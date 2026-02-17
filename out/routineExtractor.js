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
class RoutineExtractor {
    static ROUTINE_DECLARATION = /^\s*(Процедура|Procedure|Функция|Function)/i;
    static EXECUTION_DIRECTIVE_PATTERN = /^\s*&/;
    static END_PATTERN = /^\s*(КонецПроцедуры|EndProcedure|КонецФункции|EndFunction)/i;
    static COMMENT_PATTERN = /^\s*\/\//;
    static extract(document, position) {
        let startLine = position.line;
        let endLine = position.line;
        while (startLine >= 0) {
            const lineText = document.lineAt(startLine).text;
            if (this.ROUTINE_DECLARATION.test(lineText)) {
                break;
            }
            if (this.END_PATTERN.test(lineText) && startLine !== position.line) {
                return null;
            }
            startLine--;
        }
        if (startLine < 0) {
            return null;
        }
        const routineDeclarationLine = startLine;
        endLine = routineDeclarationLine;
        while (endLine < document.lineCount) {
            const lineText = document.lineAt(endLine).text;
            if (this.END_PATTERN.test(lineText)) {
                break;
            }
            endLine++;
        }
        if (endLine >= document.lineCount) {
            return null;
        }
        const routineBodyRangeForAI = new vscode.Range(new vscode.Position(routineDeclarationLine, 0), new vscode.Position(endLine, document.lineAt(endLine).text.length));
        let insertPosition;
        let executionDirectiveLine = -1;
        for (let i = routineDeclarationLine - 1; i >= 0; i--) {
            const lineText = document.lineAt(i).text;
            if (this.EXECUTION_DIRECTIVE_PATTERN.test(lineText)) {
                executionDirectiveLine = i;
                break;
            }
            if (this.ROUTINE_DECLARATION.test(lineText) || this.END_PATTERN.test(lineText)) {
                break;
            }
        }
        let existingCommentRange = undefined;
        const searchStartLine = executionDirectiveLine !== -1 ? executionDirectiveLine : routineDeclarationLine;
        let commentStartLine = searchStartLine;
        let foundComment = false;
        for (let i = searchStartLine - 1; i >= 0; i--) {
            const lineText = document.lineAt(i).text;
            const isEmpty = /^\s*$/.test(lineText);
            const isComment = this.COMMENT_PATTERN.test(lineText);
            if (isEmpty || isComment) {
                commentStartLine = i;
                if (isComment) {
                    foundComment = true;
                }
            }
            else {
                break;
            }
        }
        if (foundComment && commentStartLine < searchStartLine) {
            existingCommentRange = new vscode.Range(new vscode.Position(commentStartLine, 0), new vscode.Position(searchStartLine, 0));
        }
        if (existingCommentRange) {
            insertPosition = new vscode.Position(commentStartLine, 0);
        }
        else {
            const insertionLine = executionDirectiveLine !== -1 ? executionDirectiveLine : routineDeclarationLine;
            insertPosition = new vscode.Position(insertionLine, 0);
        }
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