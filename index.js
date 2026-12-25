"use strict";

const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  MessageFlags
} = require("discord.js");

const commands = require("./commands");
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

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const body = commands.allData.map(command => command.toJSON());

  const registered = await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body }
  );

  console.log(
    "[ZYPhor Salas] " + registered.length + " comando(s) slash registrado(s): " +
    registered.map(command => "/" + command.name).join(", ")
  );
}

client.once("ready", async () => {
  console.log(`[ZYPhor Salas] Online como ${client.user.tag}`);
  storage.ensureDirectories();
  await systems.initializeSystems(client);
  await registerCommands();
});

client.on("messageCreate", async message => {
  try {
    if (await ticketSystem.handlePrefix(message)) return;
    await commands.executePrefix(message);
  } catch (error) {
    console.error("[ZYPhor Salas] Erro no comando de mensagem:", error);
    if (message.channel?.isSendable()) {
      await message.reply("Ocorreu um erro ao processar o comando.").catch(() => {});
    }
  }
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      await commands.execute(interaction);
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
client.login(TOKEN);
