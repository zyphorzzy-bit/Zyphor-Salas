"use strict";

const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");

const filePath = path.resolve(config.storageFile);
let queue = Promise.resolve();

function defaults() {
  return {
    version: 2,
    global: {
      maintenance: false,
      authorizedUsers: [],
      rooms: {},
      api: { lastBalanceCheck: null }
    },
    guilds: {}
  };
}

function ensureDirectories() {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaults(), null, 2));
  }
}

function read() {
  ensureDirectories();
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const base = defaults();
    return {
      ...base,
      ...parsed,
      global: { ...base.global, ...(parsed.global || {}) },
      guilds: parsed.guilds || {}
    };
  } catch (error) {
    throw new Error("Não foi possível ler data.json: " + error.message);
  }
}

function write(data) {
  ensureDirectories();
  const temp = filePath + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temp, filePath);
  return data;
}

function getAll() { return read(); }
function getGuild(guildId) {
  const all = read();
  if (!all.guilds[guildId]) {
    all.guilds[guildId] = {
      guildId,
      managers: [],
      roomChannelId: null,
      logChannelId: null
    };
    write(all);
  }
  return all.guilds[guildId];
}
function getGlobal() { return read().global; }

function update(updater) {
  const task = queue.catch(() => {}).then(async () => {
    const data = read();
    const next = await updater(data);
    return write(next || data);
  });
  queue = task;
  return task;
}
function updateGuild(guildId, updater) {
  return update(async data => {
    const current = data.guilds[guildId] || {
      guildId, managers: [], roomChannelId: null, logChannelId: null
    };
    data.guilds[guildId] = (await updater(current)) || current;
    return data;
  });
}

module.exports = { ensureDirectories, getAll, getGuild, getGlobal, update, updateGuild };
