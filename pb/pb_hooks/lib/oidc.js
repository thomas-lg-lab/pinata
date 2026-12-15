/// <reference path="../../pb_data/types.d.ts" />

const { env, readSecret } = require(`${__hooks}/lib/env.js`)
const log = require(`${__hooks}/lib/log.js`)

/**
 * The OIDC provider for organizers, or null when SSO is not configured. Endpoints come from
 * OIDC_AUTH_URL / OIDC_TOKEN_URL / OIDC_USERINFO_URL when set, otherwise from the issuer's
 * discovery document.
 */
function oidcProvider(app) {
  const clientId = readSecret('OIDC_CLIENT_ID')
  const issuer = env('OIDC_ISSUER', '').replace(/\/$/, '')
  if (!clientId || !issuer) {
    return null
  }
  let endpoints = {
    auth: env('OIDC_AUTH_URL', ''),
    token: env('OIDC_TOKEN_URL', ''),
    userInfo: env('OIDC_USERINFO_URL', ''),
  }
  if (!endpoints.auth || !endpoints.token || !endpoints.userInfo) {
    try {
      const res = $http.send({ url: issuer + '/.well-known/openid-configuration', timeout: 10 })
      if (res.statusCode !== 200) {
        throw new Error('HTTP ' + res.statusCode)
      }
      endpoints = {
        auth: endpoints.auth || res.json.authorization_endpoint,
        token: endpoints.token || res.json.token_endpoint,
        userInfo: endpoints.userInfo || res.json.userinfo_endpoint,
      }
    } catch (err) {
      log.error(app, 'OIDC discovery failed, SSO login is disabled', { issuer: issuer, error: err })
      return null
    }
  }
  return {
    name: 'oidc',
    displayName: env('OIDC_DISPLAY_NAME', 'SSO'),
    clientId: clientId,
    clientSecret: readSecret('OIDC_CLIENT_SECRET'),
    authURL: endpoints.auth,
    tokenURL: endpoints.token,
    userInfoURL: endpoints.userInfo,
    pkce: true,
  }
}

module.exports = { oidcProvider }
