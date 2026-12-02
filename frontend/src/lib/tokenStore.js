// The access token lives only in memory: it is gone on page reload (the httpOnly refresh cookie restores the session)
// and is never readable from localStorage by injected scripts.
let accessToken = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token;
  },
  clear: () => {
    accessToken = null;
  },
};
