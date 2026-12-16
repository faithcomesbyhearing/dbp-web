import React from 'react';
import { render } from '@testing-library/react';
import MyNotes from '..';
import {
	highlights,
	bookmarks,
	vernacularNamesObject,
	notes,
} from '../../../utils/testUtils/notebookFunctions';

const props = {
	getNotes: jest.fn(),
	deleteNote: jest.fn(),
	setPageSize: jest.fn(),
	getBookmarks: jest.fn(),
	getHighlights: jest.fn(),
	setActiveNote: jest.fn(),
	setActivePage: jest.fn(),
	setActiveChild: jest.fn(),
	deleteBookmark: jest.fn(),
	updateHighlight: jest.fn(),
	deleteHighlights: jest.fn(),
	toggleNotesModal: jest.fn(),
	togglePageSelector: jest.fn(),
	listData: notes,
	bookmarkList: bookmarks,
	highlights,
	vernacularNamesObject,
	sectionType: 'notes',
	pageSize: 10,
	totalPages: 1,
	activePage: 1,
	pageSizeBookmark: 10,
	totalPagesBookmark: 1,
	activePageBookmark: 1,
	pageSizeHighlight: 10,
	totalPagesHighlight: 1,
	activePageHighlight: 1,
	pageSelectorState: false,
};

describe('<MyNotes /> container', () => {
	it('should match snapshot with default props', () => {
		const { asFragment } = render(<MyNotes {...props} />);
		expect(asFragment()).toMatchSnapshot();
	});
	it('should match snapshot with highlights active', () => {
		const { asFragment } = render(
			<MyNotes {...props} sectionType={'highlights'} />,
		);
		expect(asFragment()).toMatchSnapshot();
	});
	it('should match snapshot with bookmarks active', () => {
		const { asFragment } = render(
			<MyNotes {...props} sectionType={'bookmarks'} />,
		);
		expect(asFragment()).toMatchSnapshot();
	});
	it('passes the highlight being edited with its new colour', () => {
		const updateHighlight = jest.fn();
		const myNotes = new MyNotes({
			...props,
			sectionType: 'highlights',
			updateHighlight,
		});
		myNotes.setState = jest.fn();
		myNotes.state = {
			...myNotes.state,
			selectedId: highlights[1].id,
			selectedColor: highlights[1].highlighted_color,
		};

		myNotes.handlePickedColor({ color: 'rgba(173,221,121,0.7)' });

		expect(updateHighlight).toHaveBeenCalledWith({
			color: 'rgba(173,221,121,0.7)',
			id: highlights[1].id,
			highlight: highlights[1],
		});
	});
	it('should match snapshot with page selector open', () => {
		const { asFragment } = render(<MyNotes {...props} pageSelectorState />);
		expect(asFragment()).toMatchSnapshot();
	});
});
