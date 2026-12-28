// Only the web staging step adds this flag. The Windows release shares the studio bundle.
export const hosted = !!document.querySelector('meta[name="physink-web"]')
