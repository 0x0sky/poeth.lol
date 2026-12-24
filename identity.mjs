// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { randomBytes, createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
export const random = () => randomBytes(32).toString("base64url");
export const digest = (x) => createHash("sha256").update(x).digest("base64url");
const issuer = "https://auth.aiaiaiai.org",
  redirect_uri = "https://poetry.lol/auth/callback";
export function ais(client_id) {
  if (!client_id) return null;
  let config, keys;
  async function discover() {
    if (config) return config;
    const response = await fetch(issuer + "/.well-known/openid-configuration", {
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
    if (!response.ok) throw Error("discovery");
    const data = await response.json();
    if (
      data.issuer !== issuer ||
      [data.authorization_endpoint, data.token_endpoint, data.jwks_uri].some(
        (u) => new URL(u).origin !== issuer,
      )
    )
      throw Error("issuer");
    keys = createRemoteJWKSet(new URL(data.jwks_uri));
    return (config = data);
  }
  return {
    async start(flow) {
      const url = new URL((await discover()).authorization_endpoint);
      url.search = new URLSearchParams({
        redirect_uri,
        client_id,
        response_type: "code",
        scope: "openid",
        nonce: flow.nonce,
        state: flow.state,
        code_challenge_method: "S256",
        code_challenge: digest(flow.verifier),
      });
      return url.href;
    },
    async finish(flow, code) {
      const response = await fetch((await discover()).token_endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id,
          redirect_uri,
          code,
          code_verifier: flow.verifier,
        }),
      });
      if (!response.ok) throw Error("token");
      const { payload } = await jwtVerify(
        (await response.json()).id_token,
        keys,
        {
          algorithms: ["EdDSA"],
          issuer,
          audience: client_id,
          maxTokenAge: 600,
          requiredClaims: ["exp", "sub", "nonce", "iat"],
        },
      );
      if (
        payload.nonce !== flow.nonce ||
        payload.aud !== client_id ||
        typeof payload.sub !== "string" ||
        !payload.sub
      )
        throw Error("identity");
      return digest(JSON.stringify([issuer, client_id, payload.sub]));
    },
  };
}
