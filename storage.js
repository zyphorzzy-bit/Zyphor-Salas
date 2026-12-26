"use strict";

const fs = require("node:fs");
const path = require("node:path");
const config = require("./config");

const serverDirectory = path.resolve(config.storage.guilds);
const backupDirectory = path.resolve(config.storage.backups);
const globalFile = path.resolve("./storage/global.json");
const queues = new Map();

function ensureDirectories() {
  fs.mkdirSync(serverDirectory, { recursive: true });
  fs.mkdirSync(backupDirectory, { recursive: true });
}

function validateGuildId(guildId) {
  if (!/^\d{17,20}$/.test(String(guildId))) throw new Error("ID de servidor inválido.");
}

function getGuildPath(guildId) {
  validateGuildId(guildId);
  return path.join(serverDirectory, String(guildId) + ".json");
}

function defaultGuildData(guildId) {
  return {
    version: 2,
    guildId: guildId,
    settings: { prefix: "!", language: "pt-BR" },
    permissions: { configManagers: [], staffRoles: [], supportRoles: [] },
    systems: { rooms: { enabled: true, panelChannel: null, adminRoles: [], roomCounter: 0, dmEnabled: true, dmDeleteAfterMinutes: 15, autoStartMinutes: 3, activeRooms: [] }, logs: { channelId: null }, tickets: { enabled: true, categoryId: null, panelChannelId: null, staffRoles: [], mode: "button", title: "Central de atendimento", description: "Escolha um assunto para abrir seu ticket.", image: "", topics: ["Suporte", "Dúvidas"], topicEmojis: ["",""] }, verification: { enabled: true, channelId: null, roleId: null, title: "Verificação do servidor", description: "Clique no botão abaixo para receber seu código privado.", buttonLabel: "Verificar conta", buttonEmoji: "", buttonStyle: "Success", image: "" }, profile: { nick: "", bio: "", avatarUrl: "", bannerUrl: "" } }
  };
}

function readGuild(guildId) {
  ensureDirectories();
  const filePath = getGuildPath(guildId);
  if (!fs.existsSync(filePath)) return defaultGuildData(guildId);
  try {
    const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (saved.guildId !== guildId) throw new Error("O arquivo pertence a outro servidor.");
    const defaults = defaultGuildData(guildId);
    const systems = { ...defaults.systems, ...(saved.systems || {}) };
    for (const name of Object.keys(defaults.systems)) {
      if (defaults.systems[name] && typeof defaults.systems[name] === "object" && !Array.isArray(defaults.systems[name])) {
        systems[name] = { ...defaults.systems[name], ...(saved.systems?.[name] || {}) };
      }
    }
    return {
      ...defaults,
      ...saved,
      settings: { ...defaults.settings, ...(saved.settings || {}) },
      permissions: { ...defaults.permissions, ...(saved.permissions || {}) },
      systems
    };
  } catch (error) {
    throw new Error("Não foi possível ler a configuração do servidor " + guildId + ": " + error.message);
  }
}

function saveGuild(guildId, data) {
  ensureDirectories();
  const filePath = getGuildPath(guildId);
  const temporaryPath = filePath + ".tmp";
  data.guildId = guildId;
  data.version = 2;
  fs.writeFileSync(temporaryPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temporaryPath, filePath);
  return data;
}

async function updateGuild(guildId, updater) {
  const previous = queues.get(guildId) || Promise.resolve();
  const current = previous.catch(() => {}).then(async () => {
    const data = readGuild(guildId);
    const updated = await updater(data);
    return saveGuild(guildId, updated || data);
  });
  queues.set(guildId, current);
  try { return await current; }
  finally { if (queues.get(guildId) === current) queues.delete(guildId); }
}

function getGuild(guildId) { return readGuild(guildId); }

function getGlobal() {
  ensureDirectories();
  if (!fs.existsSync(globalFile)) return { roomPrice: 0, rewardGuildId: null, rewardRoleId: null };
  try { return Object.assign({ roomPrice: 0, rewardGuildId: null, rewardRoleId: null }, JSON.parse(fs.readFileSync(globalFile, "utf8"))); }
  catch (error) { throw new Error("Não foi possível ler as configurações globais: " + error.message); }
}

function updateGlobal(updater) {
  ensureDirectories();
  const current = getGlobal();
  const next = updater(current) || current;
  const temp = globalFile + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(temp, globalFile);
  return next;
}

module.exports = { ensureDirectories, defaultGuildData, getGuildPath, getGuild, readGuild, saveGuild, updateGuild, getGlobal, updateGlobal };
