import { call } from 'redux-saga/effects';
import apiProxy from '../../../utils/apiProxy';
import { highlightVerses, updateHighlight } from '../saga';

// A highlight as the API lists it: verse_start is its verse_sequence, and
// verse_start_alt and verse_end_alt are the stored values
const highlight = {
	id: 42,
	bible_id: 'ENGESV',
	book_id: 'JHN',
	chapter: 3,
	verse_start: 16,
	verse_start_alt: '16',
	verse_end: 17,
	verse_end_alt: '17',
	highlight_start: 5,
	highlighted_words: 12,
	highlighted_color: 'rgba(252,230,0,0.5)',
};

describe('Notes saga: updateHighlight', () => {
	it('sends the verses of the highlight with the new colour', () => {
		const gen = updateHighlight({
			userId: 'abc123',
			id: 42,
			color: 'rgba(173,221,121,0.7)',
			highlight,
			bible: 'ENGESV',
			book: 'JHN',
			chapter: 3,
			limit: 10,
			page: 1,
		});

		expect(gen.next().value).toEqual(
			call(
				apiProxy.put,
				'/users/abc123/highlights/42',
				{},
				{
					pretty: true,
					project_id: process.env.NOTES_PROJECT_ID,
					highlighted_color: 'rgba(173,221,121,0.7)',
					verse_start: '16',
					verse_end: '17',
					verse_sequence: 16,
				},
			),
		);
	});

	it('sends nothing that changes where the highlight starts or how long it is', () => {
		const gen = updateHighlight({
			userId: 'abc123',
			id: 42,
			color: 'red',
			highlight,
		});
		const [, , params] = gen.next().value.payload.args;

		expect(params.highlighted_color).toBe('red');

		expect(params).not.toHaveProperty('highlight_start');
		expect(params).not.toHaveProperty('highlighted_words');
	});

	it('never sends the colour alone', () => {
		const gen = updateHighlight({ userId: 'abc123', id: 42, color: 'red' });

		expect(gen.next().done).toBe(true);
	});
});

describe('Notes saga: highlightVerses', () => {
	it('falls back to the listed verses when there are no stored ones', () => {
		expect(highlightVerses({ verse_start: 3, verse_end: null })).toEqual({
			verse_start: 3,
			verse_end: undefined,
			verse_sequence: 3,
		});
	});

	it('gives nothing for a highlight with no verse', () => {
		expect(highlightVerses(undefined)).toBeNull();
		expect(highlightVerses({ id: 1 })).toBeNull();
	});
});
