const root = 'https://api.github.com';
export const owner = 'KhassGit';
export const repository = 'oath.tools';
const repo = root + '/repos/' + owner + '/' + repository;
const headers = {
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
  'user-agent': 'oath-tools-market-watchdog',
};

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
const part = (obj) => encode(new TextEncoder().encode(JSON.stringify(obj)));
const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function pkcs8(pem) {
  const match = /^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\s+([A-Za-z0-9+/=\s]+?)\s+-----END \1-----$/.exec(pem?.trim());
  if (!match) throw Error('app-key-format');
  const bytes = decode(match[2].replace(/\s/g, ''));
  if (bytes.length < 500 || bytes.length > 10_000) throw Error('app-key-size');
  if (match[1] === 'PRIVATE KEY') return bytes;
  // PKCS#8 wrapper for the PKCS#1 RSA key issued by GitHub.
  const rsa = [0x30, 0x0d, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0];
  const len = (n) => n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  const body = [2, 1, 0, ...rsa, 4, ...len(bytes.length), ...bytes];
  return Uint8Array.from([0x30, ...len(body.length), ...body]);
}

export async function makeAppJwt(app, key, time = Date.now()) {
  if (!/^(?:[0-9]+|Iv[0-9A-Za-z.]+)$/.test(app ?? '')) throw Error('app-id-format');
  const now = Math.floor(time / 1000);
  const claims = part({alg:'RS256',typ:'JWT'}) + '.' + part({iat:now - 30,exp:now + 480,iss:app});
  const imported = await crypto.subtle.importKey('pkcs8', pkcs8(key), {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', imported, new TextEncoder().encode(claims));
  return claims + '.' + encode(new Uint8Array(sig));
}

export function githubClient(fetcher = fetch) {
  async function request(url, { method = 'GET', token, data } = {}) {
    const response = await fetcher(url, {
      method,
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
      headers: { ...headers, ...(token ? {authorization:'Bearer '+token} : {}), ...(data ? {'content-type':'application/json'} : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!response.ok) throw Error('github-http-' + response.status);
    return response;
  }
  async function json(url, options) {
    const response = await request(url, options);
    const raw = await response.text();
    if (raw.length > 1_000_000) throw Error('github-metadata-too-large');
    return JSON.parse(raw);
  }
  return {
    async head() {
      const row = await json(repo + '/git/ref/heads/market-history');
      if (!/^[a-f0-9]{40}$/.test(row.object?.sha)) throw Error('collector-ref');
      return row.object.sha;
    },
    async status(revision, league) {
      if (!/^[a-f0-9]{40}$/.test(revision) || !/^[a-z0-9]+-(?:sc|hc)-trade$/.test(league)) throw Error('collector-state-path');
      return json('https://raw.githubusercontent.com/' + owner + '/' + repository +'/' + revision + '/leagues/' + league + '/collector-state.json');
    },
    async runs(workflow, token) {
      if (!['market.yml','ladder.yml'].includes(workflow)) throw Error('workflow-name');
      const body = await json(repo + '/actions/workflows/' + workflow + '/runs?branch=main&per_page=30', {token});
      if (!Array.isArray(body.workflow_runs)) throw Error('workflow-runs');
      return body.workflow_runs;
    },
    async installationToken(env, time) {
      if (!/^[0-9]+$/.test(env.GITHUB_APP_INSTALLATION_ID ?? '')) throw Error('app-installation-format');
      const jwt = await makeAppJwt(env.GITHUB_APP_ID, env.GITHUB_APP_PRIVATE_KEY, time);
      const body = await json(root + '/app/installations/' + env.GITHUB_APP_INSTALLATION_ID + '/access_tokens', {
        method:'POST',token:jwt,data:{repositories:[repository],permissions:{actions:'write'}},
      });
      if (typeof body.token !== 'string' || body.token.length < 20 || body.permissions?.actions !== 'write') throw Error('app-token');
      return body.token;
    },
    async dispatchLadder(token) {
      if (!token) throw Error('app-token-required');
      const response = await request(repo + '/actions/workflows/ladder.yml/dispatches', {
        method:'POST',token,data:{ref:'main',return_run_details:true},
      });
      if (response.status !== 200) return null;
      const body = await response.json().catch(() => null);
      const id = body?.workflow_run_id;
      return Number.isSafeInteger(id) && id > 0 ? id : null;
    },
    async dispatchMarket(token) {
      if (!token) throw Error('app-token-required');
      await request(repo + '/actions/workflows/market.yml/dispatches', {method:'POST',token,data:{ref:'main'}});
    },
  };
}
