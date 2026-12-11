import axios from 'axios';
import apiProxy from '../apiProxy';
import JesusFilm from '../../../pages/jesusFilm';

// Stands in for the server: getInitialProps on a direct page load
jest.mock('../runsInBrowser', () => () => false);
jest.mock('axios');
jest.mock('../bugsnagClient', () => ({ notify: jest.fn() }));
jest.mock('../../components/JesusFilmVideoPlayer', () => () => null);

const savedPort = process.env.PORT;

beforeEach(() => {
	axios.get.mockReset();
	axios.post.mockReset();
	axios.put.mockReset();
	axios.delete.mockReset();
	delete process.env.PORT;
});

afterAll(() => {
	if (savedPort === undefined) {
		delete process.env.PORT;
	} else {
		process.env.PORT = savedPort;
	}
});

describe('apiProxy on the server', () => {
	it('sends a GET to the local /api proxy, never a relative URL', async () => {
		axios.get.mockResolvedValue({ status: 200, data: { ok: true } });

		await expect(
			apiProxy.get('/countries', { has_filesets: true }),
		).resolves.toEqual({ ok: true });
		expect(axios.get).toHaveBeenCalledWith(
			'http://127.0.0.1:3000/api/countries?has_filesets=true',
		);
	});

	it("uses this server's own port", async () => {
		process.env.PORT = '3051';
		axios.get.mockResolvedValue({ status: 200, data: {} });

		await apiProxy.get('/arclight/jesus-film/languages', { iso: 'eng' });
		expect(axios.get).toHaveBeenCalledWith(
			'http://127.0.0.1:3051/api/arclight/jesus-film/languages?iso=eng',
		);
	});

	it('does the same for POST, PUT and DELETE', async () => {
		axios.post.mockResolvedValue({ status: 200, data: {} });
		axios.put.mockResolvedValue({ status: 200, data: {} });
		axios.delete.mockResolvedValue({ status: 200, data: {} });

		await apiProxy.post('/login', {});
		await apiProxy.put('/users/1/notes/2', {});
		await apiProxy.delete('/users/1/notes/2');

		expect(axios.post.mock.calls[0][0]).toBe('http://127.0.0.1:3000/api/login');
		expect(axios.put.mock.calls[0][0]).toBe(
			'http://127.0.0.1:3000/api/users/1/notes/2',
		);
		expect(axios.delete.mock.calls[0][0]).toBe(
			'http://127.0.0.1:3000/api/users/1/notes/2',
		);
	});

	it('still gives the browser relative proxy URLs', () => {
		expect(apiProxy.buildProxyUrl('/api/bible/filesets/X/a.m3u8')).toBe(
			'/api/bible/filesets/X/a.m3u8',
		);
	});
});

describe('Jesus Film page loaded directly (server side)', () => {
	it('loads the film through the local proxy and gives the player an /api stream', async () => {
		axios.get.mockImplementation((url) => {
			if (url.includes('/arclight/jesus-film/languages')) {
				return Promise.resolve({ status: 200, data: { eng: 529 } });
			}
			return Promise.resolve({
				status: 200,
				data: { duration_in_milliseconds: 7200000 },
			});
		});

		const props = await JesusFilm.getInitialProps({
			req: { headers: { 'user-agent': 'Mozilla/5.0', cookie: '' } },
			asPath: '/jesus-film/eng',
			query: { iso: 'eng' },
		});

		expect(axios.get.mock.calls.map(([url]) => url)).toEqual([
			'http://127.0.0.1:3000/api/arclight/jesus-film/languages?iso=eng',
			'http://127.0.0.1:3000/api/arclight/jesus-film/chapters?arclight_id=529',
		]);
		// The browser gets a relative /api URL: no host, no key
		expect(props.hlsStream).toBe('/api/arclight/jesus-film?arclight_id=529');
		expect(props.duration).toBe(7200);
		expect(JSON.stringify(props)).not.toMatch(/key=|127\.0\.0\.1/);
	});
});
