"use strict";

module.exports = {
  name: "ZYPhor Salas",
  language: "pt-BR",
  componentsV2: true,
  ownerId: process.env.OWNER_ID || "",
  apiBaseUrl: "https://salas.nixbot.vip",
  apiToken: process.env.NIX_API_TOKEN || "",
  discordToken: process.env.DISCORD_TOKEN || "",
  clientId: process.env.DISCORD_CLIENT_ID || "",
  storageFile: "./data.json",
  status: {
    enabled: true,
    interval: 30000,
    activities: [
      "ZYPhor Salas • /config",
      "Salas Free Fire • AP e BR",
      "ZYPhor Salas • /info"
    ]
  }
};
