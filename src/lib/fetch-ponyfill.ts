/**
 * Ponyfill for node-fetch to use native browser fetch.
 * This prevents libraries from trying to overwrite window.fetch.
 */
const fetch = typeof window !== 'undefined' ? window.fetch.bind(window) : undefined;
const Request = typeof window !== 'undefined' ? window.Request : undefined;
const Response = typeof window !== 'undefined' ? window.Response : undefined;
const Headers = typeof window !== 'undefined' ? window.Headers : undefined;
const FormData = typeof window !== 'undefined' ? window.FormData : undefined;

export { fetch as default, Request, Response, Headers, FormData };

export class FetchError extends Error {
  constructor(message: string, type: string, systemError: any) {
    super(message);
    this.name = 'FetchError';
    (this as any).type = type;
    (this as any).errno = systemError?.errno;
    (this as any).code = systemError?.code;
  }
}

export class AbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AbortError';
    this.message = message;
  }
}

export const isRedirect = (code: number) => [301, 302, 303, 307, 308].includes(code);

export const blobFrom = () => { throw new Error('blobFrom is not supported in browser ponyfill'); };
export const blobFromSync = () => { throw new Error('blobFromSync is not supported in browser ponyfill'); };
export const fileFrom = () => { throw new Error('fileFrom is not supported in browser ponyfill'); };
export const fileFromSync = () => { throw new Error('fileFromSync is not supported in browser ponyfill'); };
