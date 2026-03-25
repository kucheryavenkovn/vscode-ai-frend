import * as assert from 'assert';
import * as vscode from 'vscode';
import { RoutineExtractor } from '../routineExtractor';

/**
 * Helper: build a mock vscode.TextDocument from an array of lines.
 */
function mockDocument(lines: string[]): vscode.TextDocument {
	return {
		lineCount: lines.length,
		lineAt: (i: number) => ({ text: lines[i] }) as vscode.TextLine,
		getText: (range?: vscode.Range) => {
			if (!range) { return lines.join('\n'); }
			return lines.slice(range.start.line, range.end.line + 1).join('\n');
		}
	} as unknown as vscode.TextDocument;
}

describe('RoutineExtractor', () => {

	// ---- Basic extraction ----

	it('should extract a simple Процедура', () => {
		const doc = mockDocument([
			'Процедура Тест()',
			'    Сообщить("Привет");',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(0, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(2, 0));
		assert.strictEqual(ctx, null);
	});

	it('should work when cursor is on the declaration line', () => {
		const doc = mockDocument([
			'Процедура Тест()',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(0, 0));
		assert.ok(ctx);
	});

	it('should work when cursor is on the end line', () => {
		const doc = mockDocument([
			'Процедура Тест()',
			'    // body',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(2, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(2, 0));
		assert.ok(ctx);
		assert.ok(ctx.existingCommentRange, 'should detect existing comment range');
		assert.strictEqual(ctx.existingCommentRange!.start.line, 0);
		assert.strictEqual(ctx.existingCommentRange!.end.line, 2);
	});

	it('should set documentationInsertPosition at comment start when comment exists', () => {
		const doc = mockDocument([
			'// Old comment',
			'Процедура Тест()',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
		assert.ok(ctx);
		assert.strictEqual(ctx.documentationInsertPosition.line, 0);
	});

	it('should set documentationInsertPosition at declaration when no comment', () => {
		const doc = mockDocument([
			'Процедура Тест()',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(0, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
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
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(2, 0));
		assert.ok(ctx);
		assert.ok(ctx.existingCommentRange);
		assert.strictEqual(ctx.existingCommentRange!.start.line, 0);
	});

	// ---- Header range ----

	it('should set headerRange to the declaration line only', () => {
		const doc = mockDocument([
			'Процедура Тест(Парам1, Парам2)',
			'    // body',
			'КонецПроцедуры'
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(1, 0));
		assert.ok(ctx);
		assert.strictEqual(ctx.headerRange.start.line, 0);
		assert.strictEqual(ctx.headerRange.end.line, 0);
	});

	// ---- Edge cases ----

	it('should return null for empty document', () => {
		const doc = mockDocument(['']);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(0, 0));
		assert.strictEqual(ctx, null);
	});

	it('should return null for procedure without end', () => {
		const doc = mockDocument([
			'Процедура НезакончВ()',
			'    // ...',
		]);
		const ctx = RoutineExtractor.extract(doc, new vscode.Position(0, 0));
		assert.strictEqual(ctx, null);
	});
});
