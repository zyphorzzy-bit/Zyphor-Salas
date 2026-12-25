"use strict";

const storage = require("./storage");

async function initializeSystems(client) {
  storage.ensureDirectories();
  console.log("[ZYPhor Salas] Sistemas inicializados.");

  client.on("guildCreate", guild => {
    try {
      const data = storage.getGuild(guild.id);
      storage.saveGuild(guild.id, data);
      console.log(`[ZYPhor Salas] Configuração criada para: ${guild.name}`);
    } catch (error) {
      console.error(`[ZYPhor Salas] Erro ao configurar ${guild.name}:`, error);
    }
  });
}

module.exports = { initializeSystems };
