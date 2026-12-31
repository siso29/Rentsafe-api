import { ArgumentsHost, BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import { GlobalHttpExceptionFilter } from './http-exception.filter.js';

function createMockHost(url = '/api/example') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const request = { method: 'GET', originalUrl: url, url };
  const response = { status };

  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('GlobalHttpExceptionFilter', () => {
  const filter = new GlobalHttpExceptionFilter();

  it('preserves validation message arrays for BadRequestException', () => {
    const { host, status, json } = createMockHost('/api/properties');
    filter.catch(new BadRequestException(['title must be a string']), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: ['title must be a string'],
        error: 'Bad Request',
        path: '/api/properties',
        timestamp: expect.any(String),
      }),
    );
  });

  it('formats NotFoundException cleanly', () => {
    const { host, status, json } = createMockHost('/api/unknown');
    filter.catch(new NotFoundException('Cannot GET /api/unknown'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        message: 'Cannot GET /api/unknown',
        error: 'Not Found',
        path: '/api/unknown',
      }),
    );
  });

  it('hides internal details for unexpected errors', () => {
    const { host, status, json } = createMockHost('/api/boom');
    filter.catch(new Error('sensitive database password leaked'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'Internal server error',
        error: 'Internal Server Error',
        path: '/api/boom',
      }),
    );
  });
});
