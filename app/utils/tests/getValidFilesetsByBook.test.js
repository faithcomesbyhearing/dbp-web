import getValidFilesetsByBook from '../getValidFilesetsByBook';
import {
	FILESET_SIZE_COMPLETE,
	FILESET_SIZE_OLD_TESTAMENT,
	FILESET_SIZE_NEW_TESTAMENT,
} from '../../constants/bibleFileset';

describe('getValidFilesetsByBook', () => {
	it('should return matching filesets for OT books', () => {
		const book = {
			book_id: 'GEN',
			testament: 'OT',
		};

		const idsForBookMetadata = [
			['text_plain', 'OT_FILESET_ID', 'OT'],
			['text_plain', 'NT_FILESET_ID', 'NT'],
		];

		const filesets = [
			{ id: 'OT_FILESET_ID', type: 'text_plain' },
			{ id: 'NT_FILESET_ID', type: 'text_plain' },
		];

		const filesetIdsWithBooksAllowed = [
			{ OT_FILESET_ID: { books: [{ book_id: 'GEN' }] } },
			{ NT_FILESET_ID: { books: [{ book_id: 'MAT' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('OT_FILESET_ID');
	});

	it('should return matching filesets for NT books', () => {
		const book = {
			book_id: 'MAT',
			testament: 'NT',
		};

		const idsForBookMetadata = [
			['text_plain', 'OT_FILESET_ID', 'OT'],
			['text_plain', 'NT_FILESET_ID', 'NT'],
		];

		const filesets = [
			{ id: 'OT_FILESET_ID', type: 'text_plain' },
			{ id: 'NT_FILESET_ID', type: 'text_plain' },
		];

		const filesetIdsWithBooksAllowed = [
			{ OT_FILESET_ID: { books: [{ book_id: 'GEN' }] } },
			{ NT_FILESET_ID: { books: [{ book_id: 'MAT' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('NT_FILESET_ID');
	});

	it('should return OT filesets for AP (Apocrypha) books', () => {
		const book = {
			book_id: 'WIS',
			testament: 'AP',
		};

		const idsForBookMetadata = [
			['text_plain', 'OT_FILESET_ID', 'OT'],
			['text_plain', 'NT_FILESET_ID', 'NT'],
		];

		const filesets = [
			{ id: 'OT_FILESET_ID', type: 'text_plain' },
			{ id: 'NT_FILESET_ID', type: 'text_plain' },
		];

		const filesetIdsWithBooksAllowed = [
			{ OT_FILESET_ID: { books: [{ book_id: 'WIS' }] } },
			{ NT_FILESET_ID: { books: [{ book_id: 'MAT' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('OT_FILESET_ID');
	});

	it('should return OT filesets for DC (Deuterocanon) books', () => {
		const book = {
			book_id: 'WIS',
			testament: 'DC',
		};

		const idsForBookMetadata = [
			['text_plain', 'OT_FILESET_ID', 'OT'],
			['text_plain', 'NT_FILESET_ID', 'NT'],
		];

		const filesets = [
			{ id: 'OT_FILESET_ID', type: 'text_plain' },
			{ id: 'NT_FILESET_ID', type: 'text_plain' },
		];

		const filesetIdsWithBooksAllowed = [
			{ OT_FILESET_ID: { books: [{ book_id: 'WIS' }] } },
			{ NT_FILESET_ID: { books: [{ book_id: 'MAT' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('OT_FILESET_ID');
	});

	it('should return complete (C) filesets for any testament book', () => {
		const book = {
			book_id: 'WIS',
			testament: 'AP',
		};

		const idsForBookMetadata = [
			['text_plain', 'COMPLETE_FILESET_ID', 'C'],
		];

		const filesets = [{ id: 'COMPLETE_FILESET_ID', type: 'text_plain' }];

		const filesetIdsWithBooksAllowed = [
			{ COMPLETE_FILESET_ID: { books: [{ book_id: 'WIS' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(1);
		expect(result[0].id).toBe('COMPLETE_FILESET_ID');
	});

	it('should not return filesets where book is not allowed', () => {
		const book = {
			book_id: 'WIS',
			testament: 'AP',
		};

		const idsForBookMetadata = [
			['text_plain', 'OT_FILESET_ID', 'OT'],
		];

		const filesets = [
			{ id: 'OT_FILESET_ID', type: 'text_plain' },
		];

		const filesetIdsWithBooksAllowed = [
			{ OT_FILESET_ID: { books: [{ book_id: 'GEN' }] } },
		];

		const result = getValidFilesetsByBook(
			book,
			idsForBookMetadata,
			filesets,
			filesetIdsWithBooksAllowed,
		);

		expect(result).toHaveLength(0);
	});
});
