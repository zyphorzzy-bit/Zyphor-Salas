"use strict";
module.exports = {
  name: "ZYPhor Salas",
  language: "pt-BR",
  componentsV2: true,
  ownerId: process.env.OWNER_ID || "",
  apiBaseUrl: process.env.NIX_API_BASE_URL || "https://salas.nixbot.vip",
  apiToken: process.env.NIX_API_TOKEN || "",
  discordToken: process.env.DISCORD_TOKEN || "",
  clientId: process.env.DISCORD_CLIENT_ID || "",
  storageFile: process.env.DATA_FILE || "./data.json",
  prefix: "!",
  status: { enabled: true, interval: 30000, activities: ["ZYPhor Salas • !criar", "Salas Free Fire • AP e BR", "ZYPhor Salas • !s"] }
};