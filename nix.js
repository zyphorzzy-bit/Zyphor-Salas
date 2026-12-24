"use strict";

const config = require("./config");

const BASE = config.apiBaseUrl;
let createQueue = Promise.resolve();
let lastCreateAt = 0;

class NixApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.name = "NixApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function request(method, route, body) {
  if (!config.apiToken) {
    throw new NixApiError("Configure NIX_API_TOKEN na hospedagem.", 401);
  }

  let attempts = 0;
  while (attempts < 3) {
    attempts++;
    const response = await fetch(BASE + route, {
      method,
      headers: {
        Authorization: "Bearer " + config.apiToken,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000)
    });

    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch {
      data = { detail: raw.slice(0, 500) };
    }

    if (response.ok) return data;

    if (response.status === 429 && attempts < 3) {
      const header = Number(response.headers.get("Retry-After") || 1);
      const waitMs = Math.max(1000, header * 1000);
      await new Promise(resolve => setTimeout(resolve, waitMs));
      continue;
    }

    throw new NixApiError(
      data.detail || data.message || ("Nix API respondeu HTTP " + response.status),
      response.status,
      data
    );
  }
  throw new NixApiError("Limite da API excedido.", 429);
}

function createRoom(payload) {
  const task = createQueue.catch(() => {}).then(async () => {
    const elapsed = Date.now() - lastCreateAt;
    if (elapsed < 550) {
      await new Promise(resolve => setTimeout(resolve, 550 - elapsed));
    }
    lastCreateAt = Date.now();
    return request("POST", "/rooms", payload);
  });
  createQueue = task;
  return task;
}

function getInfo(uid) {
  if (!/^\d{5,20}$/.test(String(uid))) {
    throw new NixApiError("UID inválido. Informe somente números.", 400);
  }
  return request("GET", "/info/" + encodeURIComponent(uid));
}
function getBalance() { return request("GET", "/balance"); }
function getRoom(sessionId) {
  return request("GET", "/rooms/" + encodeURIComponent(sessionId));
}
function getMembers(sessionId, includeLoadout = false) {
  const suffix = includeLoadout ? "?include_loadout=true" : "";
  return request("GET", "/rooms/" + encodeURIComponent(sessionId) + "/members" + suffix);
}
function getResult(sessionId) {
  return request("GET", "/rooms/" + encodeURIComponent(sessionId) + "/result");
}
function startRoom(sessionId) {
  return request("POST", "/rooms/" + encodeURIComponent(sessionId) + "/start", {});
}
function releaseRoom(sessionId) {
  return request("POST", "/rooms/" + encodeURIComponent(sessionId) + "/release", {});
}

module.exports = {
  NixApiError,
  request,
  createRoom,
  getInfo,
  getBalance,
  getRoom,
  getMembers,
  getResult,
  startRoom,
  releaseRoom
};
