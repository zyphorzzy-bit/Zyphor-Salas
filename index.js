"use strict";
const { Client, GatewayIntentBits, REST, Routes, ActivityType, SlashCommandBuilder } = require("discord.js");
const config = require("./config");
const configCommand = require("./commands");
const interactions = require("./interactions");
const payments = require("./payments");
const db = require("./storage");

if (!config.discordToken) throw new Error("Configure DISCORD_TOKEN nas variáveis de ambiente.");

const slashCommands = [
  configCommand.data,
  new SlashCommandBuilder().setName("criar").setDescription("Criar uma sala Free Fire"),
  new SlashCommandBuilder().setName("saldo").setDescription("Consultar seus créditos de salas"),
  new SlashCommandBuilder().setName("painel-owner").setDescription("Abrir o painel global do proprietário")
];

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once("ready", async () => {
  console.log("[ZYPhor Salas v2] online: " + client.user.tag);
  if (config.clientId) {
    try {
      await new REST({ version: "10" }).setToken(config.discordToken).put(
        Routes.applicationCommands(config.clientId),
        { body: slashCommands.map(command => command.toJSON()) }
      );
      console.log("[Slash] comandos registrados.");
    } catch (error) {
      console.error("[Slash]", error);
    }
  }
  payments.startWebhook(client);
  const status = config.status?.activities || ["ZYPhor Salas • !criar", "Salas Free Fire • AP e BR", "ZYPhor Salas • !s"];
  let index = 0;
  client.user.setActivity(status[index], { type: ActivityType.Watching });
  setInterval(() => {
    index = (index + 1) % status.length;
    client.user.setActivity(status[index], { type: ActivityType.Watching });
  }, config.status?.interval || 30000);
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === "config") {
      await configCommand.execute(interaction);
      return;
    }
    await interactions.handle(interaction);
  } catch (error) {
    console.error("[Interaction]", error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "Erro interno ao processar a ação.", ephemeral: true }).catch(() => {});
    }
  }
});

client.on("messageCreate", async message => {
  if (message.author.bot || !message.content.startsWith(config.prefix)) return;
  const command = message.content.slice(config.prefix.length).trim().toLowerCase();
  if (command === "s" || command === "saldo") {
    const user = db.user(message.author.id);
    return message.reply("Compradas: " + user.purchased + " • Usadas: " + user.used + " • Disponíveis: " + user.credits);
  }
  if (command === "criar") return message.reply("Use /criar para abrir o seletor de modos.");
  if (command === "painel owner") {
    if (message.author.id !== config.ownerId) return message.reply("Apenas o proprietário.");
    return message.reply(require("./panels").owner());
  }
});

client.login(config.discordToken);
