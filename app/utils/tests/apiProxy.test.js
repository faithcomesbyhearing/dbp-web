import axios from 'axios';
import apiProxy from '../apiProxy';
import JesusFilm from '../../../pages/jesusFilm';

jest.mock('axios');
jest.mock('../bugsnagClient', () => ({ notify: jest.fn() }));
jest.mock('../../components/JesusFilmVideoPlayer', () => () => null);

const origin = `${window.location.protocol}//${window.location.host}`;

describe('apiProxy in the browser', () => {
	beforeEach(() => {
		axios.get.mockReset();
	});

	it("sends requests to the page's own /api proxy", async () => {
		axios.get.mockResolvedValue({ status: 200, data: { ok: true } });

		await apiProxy.get('/countries', { has_filesets: true });
		expect(axios.get).toHaveBeenCalledWith(
			`${origin}/api/countries?has_filesets=true`,
		);
	});

	it('builds the proxy path with its prefix and query', () => {
		expect(
			apiProxy.proxyPath('/arclight/jesus-film', { arclight_id: 529 }),
		).toBe('/api/arclight/jesus-film?arclight_id=529');
		expect(apiProxy.proxyPath('/bibles')).toBe('/api/bibles');
	});
});

describe('Jesus Film page opened in the app (client side)', () => {
	beforeEach(() => {
		axios.get.mockReset();
	});

	it('gives the player a stream URL under /api', async () => {
		axios.get.mockImplementation((url) => {
			if (url.includes('/arclight/jesus-film/languages')) {
				return Promise.resolve({ status: 200, data: { eng: 529 } });
			}
			return Promise.resolve({ status: 200, data: {} });
		});

		const props = await JesusFilm.getInitialProps({
			asPath: '/jesus-film/eng',
			query: { iso: 'eng' },
		});

		expect(props.hlsStream).toBe(
			`${origin}/api/arclight/jesus-film?arclight_id=529`,
		);
		expect(axios.get).toHaveBeenCalledWith(
			`${origin}/api/arclight/jesus-film/chapters?arclight_id=529`,
		);
	});

	it('gives no stream when the language has no film', async () => {
		axios.get.mockResolvedValue({ status: 200, data: {} });

		const props = await JesusFilm.getInitialProps({
			asPath: '/jesus-film/xyz',
			query: { iso: 'xyz' },
		});

		expect(props.hlsStream).toBe('');
	});
});
