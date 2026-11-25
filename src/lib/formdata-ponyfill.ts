/**
 * No-op polyfill for formdata-polyfill to prevent it from
 * attempting illegal window.fetch assignment in modern browsers.
 */
const FormDataPonyfill = typeof window !== 'undefined' ? window.FormData : undefined;
export { FormDataPonyfill as FormData };
export default FormDataPonyfill;
