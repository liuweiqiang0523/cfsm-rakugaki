const VERIFIED = "turnstile_verified";
const JWT = "jwt_token";
const challengeJobs = new Map();
let scriptJob;
export const adminUrl = (origin = location.origin) =>
  new URL("/admin#/admin", origin).href;
export function apiOrigins() {
  const raw =
    document.querySelector('meta[name="apiBase"]')?.content || location.origin;
  return [...new Set(raw.split(",").map((v) => new URL(v.trim()).origin))];
}
export class RequestError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.status = status;
  }
}
export function createSite(
  origin,
  {
    fetcher = fetch,
    storage = localStorage,
    currentOrigin = location.origin,
    login = () => location.assign(adminUrl(origin)),
  } = {},
) {
  const verifiedKey =
    origin === currentOrigin ? VERIFIED : `${VERIFIED}:${origin}`;
  let configJob,
    verifyJob,
    redirected = false;
  const site = {
    origin,
    config: null,
  };

  async function request(path, { signal, challenge, body } = {}) {
    const headers = { Accept: "application/json" };
    const jwt = storage.getItem(JWT);
    if (jwt) headers.Authorization = `Bearer ${jwt}`;
    if (body) headers["Content-Type"] = "application/json";
    if (site.config?.turnstile_enabled === true) {
      const verified = storage.getItem(verifiedKey);
      if (challenge) headers["X-Turnstile-Token"] = challenge;
      else if (verified) headers["X-Turnstile-Verified"] = verified;
    }
    const deadline = AbortSignal.timeout(20_000);
    const response = await fetcher(origin + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: origin === currentOrigin ? "same-origin" : "include",
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    if (response.status === 401) {
      storage.removeItem(JWT);
      if (!redirected) {
        redirected = true;
        login();
      }
    }
    if (!response.ok) throw new RequestError(response.status);
    const json = await response.json();
    if (json?.turnstile_verified && site.config?.turnstile_enabled === true)
      storage.setItem(verifiedKey, json.turnstile_verified);
    return json;
  }

  site.init = () =>
    (configJob ??= request("/api/config").then((config) => {
      site.config = config;
      if (config.turnstile_enabled !== true) storage.removeItem(verifiedKey);
      if (
        config.is_public !== true &&
        config.authorization !== true &&
        !redirected
      ) {
        redirected = true;
        storage.removeItem(JWT);
        login();
        throw new RequestError(401);
      }
      return config;
    }));

  const verify = (present) =>
    (verifyJob ??= (async () => {
      // CFSM issues the cacheable credential only from /api/config. This is a
      // challenge-token exchange, not a repeat config load; no REST polling.
      const token = await present(site.origin, site.config.turnstile_site_key);
      const proof = await request("/api/config", { challenge: token });
      if (proof.verified !== true || !proof.turnstile_verified)
        throw new RequestError(403);
    })().finally(() => {
      verifyJob = null;
    }));

  site.read = async (path, { present, signal, body } = {}) => {
    const enabled = site.config.turnstile_enabled === true;
    if (enabled && !storage.getItem(verifiedKey)) await verify(present);
    signal?.throwIfAborted();
    const used = storage.getItem(verifiedKey);
    try {
      return await request(path, { signal, body });
    } catch (e) {
      if (e.status !== 403 || !enabled || !used) throw e;
      if (storage.getItem(verifiedKey) === used)
        storage.removeItem(verifiedKey);
      if (!storage.getItem(verifiedKey)) await verify(present);
      signal?.throwIfAborted();
      return request(path, { signal, body });
    }
  };
  site.socketUrl = (scope) => {
    const url = new URL("/api/ws", origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("subscribe", scope);
    const jwt = storage.getItem(JWT);
    if (origin !== currentOrigin && jwt) url.searchParams.set("token", jwt);
    return url;
  };
  return site;
}

export function presentTurnstile(origin, key, show) {
  if (!key) return Promise.reject(new Error("Turnstile site key is missing"));
  if (challengeJobs.has(origin)) return challengeJobs.get(origin);
  const job = new Promise((resolve, reject) =>
    show({ key, origin, resolve, reject }),
  ).finally(() => challengeJobs.delete(origin));
  challengeJobs.set(origin, job);
  return job;
}
export function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return (scriptJob ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      script.remove();
      reject(new Error("Turnstile failed to load"));
    };
    document.head.append(script);
  }).catch((error) => {
    scriptJob = null;
    throw error;
  }));
}
