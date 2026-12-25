"use strict";

const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  MessageFlags
} = require("discord.js");

const interactions = require("./interactions");
const systems = require("./systems");
const storage = require("./storage");
const ticketSystem = require("./ticket-system");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;

if (!TOKEN) throw new Error("A variável DISCORD_TOKEN não está configurada.");
if (!CLIENT_ID) throw new Error("A variável DISCORD_CLIENT_ID não está configurada.");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember]
});

async function clearRegisteredCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);

  console.log("[ZYPhor Salas] Removendo todos os comandos slash globais...");
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: [] });
  console.log("[ZYPhor Salas] Comandos slash globais removidos.");

  for (const guild of client.guilds.cache.values()) {
    try {
      await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guild.id), { body: [] });
      console.log("[ZYPhor Salas] Comandos slash removidos do servidor " + guild.id + ".");
    } catch (error) {
      console.error("[ZYPhor Salas] Não foi possível limpar os comandos do servidor " + guild.id + ":", error);
    }
  }
}

client.once("ready", async () => {
  console.log("[ZYPhor Salas] Online como " + client.user.tag);
  console.log("[ZYPhor Salas] Conectado em " + client.guilds.cache.size + " servidor(es).");
  storage.ensureDirectories();

  try {
    await clearRegisteredCommands();
  } catch (error) {
    console.error("[ZYPhor Salas] FALHA AO REMOVER COMANDOS SLASH:", error);
  }

  try {
    await systems.initializeSystems(client);
    console.log("[ZYPhor Salas] Sistemas auxiliares inicializados.");
  } catch (error) {
    console.error("[ZYPhor Salas] Falha ao inicializar sistemas auxiliares:", error);
  }

  console.log("[ZYPhor Salas] Inicialização concluída sem comandos de texto ou slash.");
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.isRepliable()) {
        await interaction.reply({
          content: "Os comandos antigos foram desativados. Aguarde a nova interface do ZYPhor Salas.",
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }
      return;
    }

    if (await ticketSystem.handle(interaction)) return;
    await interactions.handleInteraction(interaction);
  } catch (error) {
    console.error("[ZYPhor Salas] Erro na interação:", error);
    const response = {
      content: "Ocorreu um erro ao executar essa interação.",
      flags: MessageFlags.Ephemeral
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(response).catch(() => {});
    } else if (interaction.isRepliable()) {
      await interaction.reply(response).catch(() => {});
    }
  }
});

client.on("error", error => console.error("[ZYPhor Salas] Erro do Discord:", error));
process.on("unhandledRejection", error => {
  console.error("[ZYPhor Salas] Promise rejeitada sem tratamento:", error);
});

client.login(TOKEN).catch(error => {
  console.error("[ZYPhor Salas] Não foi possível conectar ao Discord:", error);
  process.exitCode = 1;
});
