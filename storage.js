"use strict";
const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");
const filePath = path.resolve(config.storageFile);
let queue = Promise.resolve();
function defaults() {
  return { version: 3, global: { maintenance: false, rooms: {}, users: {}, sales: [], ownerPanel: null, api: { lastBalanceCheck: null } }, guilds: {} };
}
function ensureDirectories() {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, JSON.stringify(defaults(), null, 2));
}
function read() {
  ensureDirectories();
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const base = defaults();
  return { ...base, ...parsed, global: { ...base.global, ...(parsed.global || {}) }, guilds: parsed.guilds || {} };
}
function write(data) {
  ensureDirectories();
  const temp = filePath + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temp, filePath);
  return data;
}
function getAll() { return read(); }
function getGuild(id) {
  const all = read();
  if (!all.guilds[id]) {
    all.guilds[id] = { guildId: id, managers: [], roomChannelId: null, purchaseChannelId: null, salesLogChannelId: null, roomLogChannelId: null, systemLogChannelId: null };
    write(all);
  }
  return all.guilds[id];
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
function updateGuild(id, updater) {
  return update(async data => {
    const current = data.guilds[id] || { guildId: id, managers: [], roomChannelId: null, purchaseChannelId: null, salesLogChannelId: null, roomLogChannelId: null, systemLogChannelId: null };
    data.guilds[id] = (await updater(current)) || current;
    return data;
  });
}
function getUser(userId) { return read().global.users[userId] || { purchased: 0, used: 0, available: 0 }; }
module.exports = { ensureDirectories, getAll, getGuild, getGlobal, update, updateGuild, getUser };