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
const routineExtractor_1 = require("../routineExtractor");
/**
 * Helper: build a mock vscode.TextDocument from an array of lines.
 */
function mockDocument(lines) {
    return {
        lineCount: lines.length,
        lineAt: (i) => ({ text: lines[i] }),
        getText: (range) => {
            if (!range) {
                return lines.join('\n');
            }
            return lines.slice(range.start.line, range.end.line + 1).join('\n');
        }
    };
}
describe('RoutineExtractor', () => {
    // ---- Basic extraction ----
    it('should extract a simple Процедура', () => {
        const doc = mockDocument([
            'Процедура Тест()',
            '    Сообщить("Привет");',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx, 'context should not be null');
        assert.ok(ctx.fullText.includes('Процедура Тест()'));
        assert.ok(ctx.fullText.includes('КонецПроцедуры'));
        assert.strictEqual(ctx.bodyRange.start.line, 0);
        assert.strictEqual(ctx.bodyRange.end.line, 2);
    });
    it('should extract Функция ... КонецФункции', () => {
        const doc = mockDocument([
            'Функция Сумма(А, Б)',
            '    Возврат А + Б;',
            'КонецФункции'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx);
        assert.ok(ctx.fullText.includes('Функция Сумма'));
        assert.strictEqual(ctx.bodyRange.end.line, 2);
    });
    it('should extract English Function ... EndFunction', () => {
        const doc = mockDocument([
            'Function Sum(A, B)',
            '    Return A + B;',
            'EndFunction'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx);
        assert.ok(ctx.fullText.includes('Function Sum'));
        assert.ok(ctx.fullText.includes('EndFunction'));
    });
    it('should extract English Procedure ... EndProcedure', () => {
        const doc = mockDocument([
            'Procedure DoSomething()',
            '    Message("Hello");',
            'EndProcedure'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(0, 0));
        assert.ok(ctx);
        assert.ok(ctx.fullText.includes('Procedure DoSomething'));
    });
    // ---- Cursor position ----
    it('should return null when cursor is outside a procedure', () => {
        const doc = mockDocument([
            '// Комментарий',
            'Перем А;',
            'Процедура Тест()',
            '    // ...',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.strictEqual(ctx, null);
    });
    it('should return null when cursor is between two procedures', () => {
        const doc = mockDocument([
            'Процедура А()',
            'КонецПроцедуры',
            '',
            'Процедура Б()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(2, 0));
        assert.strictEqual(ctx, null);
    });
    it('should work when cursor is on the declaration line', () => {
        const doc = mockDocument([
            'Процедура Тест()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(0, 0));
        assert.ok(ctx);
    });
    it('should work when cursor is on the end line', () => {
        const doc = mockDocument([
            'Процедура Тест()',
            '    // body',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(2, 0));
        assert.ok(ctx);
    });
    // ---- Comments ----
    it('should detect existing comment above procedure', () => {
        const doc = mockDocument([
            '// Описание процедуры',
            '// Параметры: нет',
            'Процедура Тест()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(2, 0));
        assert.ok(ctx);
        assert.ok(ctx.existingCommentRange, 'should detect existing comment range');
        assert.strictEqual(ctx.existingCommentRange.start.line, 0);
        assert.strictEqual(ctx.existingCommentRange.end.line, 2);
    });
    it('should set documentationInsertPosition at comment start when comment exists', () => {
        const doc = mockDocument([
            '// Old comment',
            'Процедура Тест()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx);
        assert.strictEqual(ctx.documentationInsertPosition.line, 0);
    });
    it('should set documentationInsertPosition at declaration when no comment', () => {
        const doc = mockDocument([
            'Процедура Тест()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(0, 0));
        assert.ok(ctx);
        assert.strictEqual(ctx.documentationInsertPosition.line, 0);
    });
    // ---- Execution directive ----
    it('should detect execution directive &НаСервере', () => {
        const doc = mockDocument([
            '&НаСервере',
            'Процедура СерверныйМетод()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx);
        // Insert position should be at the directive line, not the declaration
        assert.strictEqual(ctx.documentationInsertPosition.line, 0);
    });
    it('should detect comment above execution directive', () => {
        const doc = mockDocument([
            '// Описание метода',
            '&НаСервере',
            'Процедура СерверныйМетод()',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(2, 0));
        assert.ok(ctx);
        assert.ok(ctx.existingCommentRange);
        assert.strictEqual(ctx.existingCommentRange.start.line, 0);
    });
    // ---- Header range ----
    it('should set headerRange to the declaration line only', () => {
        const doc = mockDocument([
            'Процедура Тест(Парам1, Парам2)',
            '    // body',
            'КонецПроцедуры'
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(1, 0));
        assert.ok(ctx);
        assert.strictEqual(ctx.headerRange.start.line, 0);
        assert.strictEqual(ctx.headerRange.end.line, 0);
    });
    // ---- Edge cases ----
    it('should return null for empty document', () => {
        const doc = mockDocument(['']);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(0, 0));
        assert.strictEqual(ctx, null);
    });
    it('should return null for procedure without end', () => {
        const doc = mockDocument([
            'Процедура НезакончВ()',
            '    // ...',
        ]);
        const ctx = routineExtractor_1.RoutineExtractor.extract(doc, new vscode.Position(0, 0));
        assert.strictEqual(ctx, null);
    });
});
//# sourceMappingURL=routineExtractor.test.js.map