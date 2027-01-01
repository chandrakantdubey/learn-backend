export function parseAccept(header) {
  throw new Error('TODO: implement parseAccept');
}

export function negotiate(header, available) {
  throw new Error('TODO: implement negotiate');
}

export function etagFor(body, { weak = false } = {}) {
  throw new Error('TODO: implement etagFor');
}

export function isNotModified(ifNoneMatch, currentEtag) {
  throw new Error('TODO: implement isNotModified');
}

export function isPreconditionMet(ifMatch, currentEtag) {
  throw new Error('TODO: implement isPreconditionMet');
}

export function cacheControl(options) {
  throw new Error('TODO: implement cacheControl');
}
