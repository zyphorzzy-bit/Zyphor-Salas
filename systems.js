"use strict";
const storage = require("./storage");
async function initializeSystems(client) {
  storage.ensureDirectories();
  client.on("guildCreate", guild => {
    storage.getGuild(guild.id);
    console.log("[ZYPhor Salas] Configuração criada para: " + guild.name);
  });
  console.log("[ZYPhor Salas] Sistemas inicializados.");
}
module.exports = { initializeSystems };