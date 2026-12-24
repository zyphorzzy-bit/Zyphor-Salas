"use strict";
module.exports = {
  name: "ZYPhor Salas",
  language: "pt-BR",
  componentsV2: true,
  ownerId: process.env.OWNER_ID || "1533306874513068093",
  apiBaseUrl: process.env.NIX_API_BASE_URL || "https://salas.nixbot.vip",
  apiToken: process.env.NIX_API_TOKEN || "",
  discordToken: process.env.DISCORD_TOKEN || "",
  clientId: process.env.DISCORD_CLIENT_ID || "",
  storageFile: process.env.DATA_FILE || "./data.json",
  prefix: "!",
  emojis: {
    cancelar: "1585569037239197818",
    confirmar: "1585555226650349621",
    alerta: "1585550935541678221",
    cadeado: "1585550920127746099",
    estatstica: "1585551878010437652",
    expulsar: "1585550839936848003",
    granadadegel: "1585552634431930389",
    horario: "1585550832219328574",
    infor: "1585550940377976955",
    kil: "1585551886692651091",
    listar: "1585550924875702304",
    logs: "1585550867619250317",
    modo: "1585550929837424672",
    sala: "1585552633027100825",
    saldo: "1585550881670303875",
    seta: "1585550891908341780"
  },
  status: { enabled: true, interval: 30000, activities: ["ZYPhor Salas • !criar", "Salas Free Fire • AP e BR", "ZYPhor Salas • !s"] }
};