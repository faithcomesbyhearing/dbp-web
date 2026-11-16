import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import Head from 'next/head';
import AudioPlayer from '../app/containers/AudioPlayer';
import fetchBibleData from '../app/utils/fetchBibleData';
import geFilesetsForBible from '../app/utils/geFilesetsForBible';
import getBookMetaData from '../app/utils/getBookMetaData';
import getValidFilesetsByBook from '../app/utils/getValidFilesetsByBook';
import removeStoriesFilesets from '../app/utils/removeStoriesFilesets';
import hasFilesetVideo from '../app/utils/hasFilesetVideo';
import parseCookie from '../app/utils/parseCookie';
import {
	FILESET_TYPE_AUDIO_DRAMA,
	FILESET_TYPE_AUDIO,
} from '../app/constants/bibleFileset';

// Rendered by the Express route: /audioplayer/bible/:bibleId/:bookId/:chapter
// e.g. /audioplayer/bible/ENGESV/MAT/1?audio_type=audio_drama
function AudioPlayerEmbed({ activeTextId, audioType }) {
	if (!activeTextId) {
		return null;
	}

	return (
		<>
			<Head>
				<title>Bible Audio Player</title>
				<meta name="robots" content="noindex, nofollow" />
				<style>{`
					html, body {
						margin: 0;
						padding: 0;
						overflow: hidden;
						height: 100%;
						background: transparent;
					}
					/* Override fixed positioning for embedded use */
					.audio-player-background {
						position: relative !important;
						bottom: auto !important;
					}
					.audio-player-background.closed {
						display: none;
					}
					/* Hide the open/close gripper arrow */
					.audioplayer-handle {
						display: none !important;
					}
				`}</style>
			</Head>
			<AudioPlayer verseNumber="" audioType={audioType} />
		</>
	);
}

AudioPlayerEmbed.getInitialProps = async (context) => {
	const { req } = context;
	const {
		bibleId = 'ENGESV',
		bookId = '',
		chapter: chapterParam = '1',
		verse = '',
		audio_type: audioTypeParam,
	} = context.query;

	const chapter =
		typeof chapterParam === 'string' ? chapterParam.split('?')[0] : '1';

	let audioType = '';

	if (req?.headers?.cookie) {
		const cookieData = parseCookie(req.headers.cookie);
		if (cookieData.bible_is_audio_type) {
			audioType = cookieData.bible_is_audio_type;
		}
	} else if (typeof document !== 'undefined' && document.cookie) {
		const cookieData = parseCookie(document.cookie);
		if (cookieData.bible_is_audio_type) {
			audioType = cookieData.bible_is_audio_type;
		}
	}

	const bible = await fetchBibleData(bibleId);

	const setTypes = {
		audio_drama: true,
		audio: true,
		text_plain: true,
		text_json: true,
		text_format: true,
		video_stream: true,
	};

	const bibleFilesets = bible?.filesets
		? geFilesetsForBible(bible.filesets)
		: [];
	const filesetsWithoutStories = removeStoriesFilesets(bibleFilesets, setTypes);
	const idsForBookMetadata = filesetsWithoutStories.map((fileset) => [
		fileset.type,
		fileset.id,
		fileset.size,
	]);

	const [bookMetaData, bookMetaResponse] = await getBookMetaData({
		idsForBookMetadata,
	});

	const foundBook = bookMetaData.find(
		(book) => bookId && book.book_id === bookId.toUpperCase(),
	);
	const filesets = foundBook
		? getValidFilesetsByBook(
				foundBook,
				idsForBookMetadata,
				filesetsWithoutStories,
				bookMetaResponse,
			)
		: [];

	const hasVideo = filesets && filesets.length > 0 && hasFilesetVideo(filesets);
	const hasAudio = filesets.some(
		(s) =>
			s.type === FILESET_TYPE_AUDIO || s.type === FILESET_TYPE_AUDIO_DRAMA,
	);

	if (audioTypeParam) {
		if (filesets.some((set) => set.type === audioTypeParam)) {
			audioType = audioTypeParam;
		} else if (filesets.some((set) => set.type === FILESET_TYPE_AUDIO_DRAMA)) {
			audioType = FILESET_TYPE_AUDIO_DRAMA;
		} else if (filesets.some((set) => set.type === FILESET_TYPE_AUDIO)) {
			audioType = FILESET_TYPE_AUDIO;
		}
	} else if (!audioType) {
		if (filesets.some((set) => set.type === FILESET_TYPE_AUDIO_DRAMA)) {
			audioType = FILESET_TYPE_AUDIO_DRAMA;
		} else if (filesets.some((set) => set.type === FILESET_TYPE_AUDIO)) {
			audioType = FILESET_TYPE_AUDIO;
		}
	}

	if (context.reduxStore) {
		context.reduxStore.dispatch({
			type: 'GET_INITIAL_ROUTE_STATE_HOMEPAGE',
			homepage: {
				audioType: audioType || '',
				availableAudioTypes: [
					...(filesets.some((s) => s.type === FILESET_TYPE_AUDIO_DRAMA)
						? [FILESET_TYPE_AUDIO_DRAMA]
						: []),
					...(filesets.some((s) => s.type === FILESET_TYPE_AUDIO)
						? [FILESET_TYPE_AUDIO]
						: []),
				],
				activeFilesets: filesets,
				hasAudio,
				hasVideo,
				videoPlayerOpen: false,
				books: bookMetaData || [],
				activeChapter:
					parseInt(chapter, 10) >= 0 ? parseInt(chapter, 10) : 1,
				verseNumber: verse,
				activeTextId: bible?.abbr,
				activeIsoCode: bible?.iso || '',
				activeBookId: bookId.toUpperCase() || '',
				audioPlayerState: true,
				changingVersion: false,
				loadingAudio: true,
				chapterText: [],
				userProfile: {},
				activeFilesetId: '',
				match: {
					params: {
						bibleId,
						bookId,
						chapter,
						verse,
					},
				},
			},
		});
	}

	return {
		activeTextId: bible?.abbr || '',
		audioType: audioType || '',
	};
};

AudioPlayerEmbed.propTypes = {
	activeTextId: PropTypes.string,
	audioType: PropTypes.string,
};

export default connect()(AudioPlayerEmbed);
