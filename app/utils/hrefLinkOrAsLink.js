export default ({ textId, bookId, chapter, nextVerse, isHref, audioType }) => {
	const isEmbed =
		typeof window !== 'undefined' &&
		window.location.pathname.startsWith('/audioplayer');
	const baseUrl = isHref
		? isEmbed ? '/audioplayer?' : '/app?'
		: isEmbed ? '/audioplayer/bible' : '/bible';
	const params = audioType
		? `${isHref ? '&' : '?'}audio_type=${audioType}`
		: '';

	if (!bookId) {
		return `${baseUrl}/${textId}`;
	}

	if (!chapter) {
		return `${baseUrl}/${textId}/${bookId}`;
	}

	if (isHref) {
		if (nextVerse) {
			return `${baseUrl}bibleId=${textId}&bookId=${bookId}&chapter=${chapter}&verse=${nextVerse}${params}`;
		}
		return `${baseUrl}bibleId=${textId}&bookId=${bookId}&chapter=${chapter}${params}`;
	}
	if (nextVerse) {
		return `${baseUrl}/${textId}/${bookId}/${chapter}/${nextVerse}${params}`;
	}
	return `${baseUrl}/${textId}/${bookId}/${chapter}${params}`;
};
