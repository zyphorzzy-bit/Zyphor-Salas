"use strict";

module.exports = {
  name: "ZYPhor Salas",
  prefix: "!",
  language: "pt-BR",
  componentsV2: true,
  buttonStyle: "Secondary",
  api: {
    baseUrl: process.env.ZYPHOR_API || process.env.ZYPHOR_API_URL || "",
    key: process.env.ZYPHOR_API_KEY || process.env.API_KEY || ""
  },
  status: {
    enabled: true,
    interval: 15000,
    activities: [
      "ZYPhor Salas • !c <modo>",
      "ZYPhor Salas • gerenciamento de salas",
      "ZYPhor Salas • /config"
    ]
  },
  storage: {
    directory: "./storage",
    guilds: "./storage/servers",
    backups: "./storage/backups"
  }
};
