"use strict";
const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");
const filePath = path.resolve(config.storageFile);

function defaults() {
  return {
    version: 3,
    global: {
      maintenance: false, rooms: {}, users: {}, sales: [], purchases: {},
      webhookDeliveries: {}, ownerPanel: { roomPriceCents: 100, vipGuildId: null, vipRoleId: null },
      api: { lastBalanceCheck: null }
    },
    guilds: {}
  };
}
function ensureDirectories() {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, JSON.stringify(defaults(), null, 2));
}
function read() {
  ensureDirectories();
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const base = defaults();
  const globalData = { ...base.global, ...(parsed.global || {}) };
  globalData.users ||= {};
  globalData.sales ||= [];
  globalData.purchases ||= {};
  globalData.webhookDeliveries ||= {};
  globalData.rooms ||= {};
  globalData.ownerPanel = { ...base.global.ownerPanel, ...(globalData.ownerPanel || {}) };
  const data = { ...base, ...parsed, version: 3, global: globalData, guilds: parsed.guilds || {} };
  return data;
}
function write(data) {
  ensureDirectories();
  const tmp = filePath + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
  return data;
}
function load() { return read(); }
function getAll() { return read(); }
function getGuild(id) {
  const data = read();
  if (!data.guilds[id]) {
    data.guilds[id] = { guildId: id, managers: [], roomChannelId: null, purchaseChannelId: null, salesLogChannelId: null, roomLogChannelId: null, systemLogChannelId: null, prices: { roomCents: data.global.ownerPanel.roomPriceCents } };
    write(data);
  }
  return data.guilds[id];
}
function guild(id) { return getGuild(id); }
function getGlobal() { return read().global; }
function user(userId) {
  const data = read();
  return data.global.users[userId] || { credits: 0, purchased: 0, used: 0 };
}
function getUser(userId) { return user(userId); }
function update(mutator) {
  const data = read();
  const result = mutator(data);
  if (result && typeof result.then === "function") throw new Error("storage.update aceita somente operações síncronas.");
  return write(result || data);
}
async function updateGuild(id, updater) {
  return update(data => {
    const current = data.guilds[id] || { guildId: id, managers: [], roomChannelId: null, purchaseChannelId: null, salesLogChannelId: null, roomLogChannelId: null, systemLogChannelId: null, prices: { roomCents: data.global.ownerPanel.roomPriceCents } };
    data.guilds[id] = updater(current) || current;
    return data;
  });
}
module.exports = { ensureDirectories, load, getAll, getGuild, guild, getGlobal, user, getUser, update, updateGuild };
