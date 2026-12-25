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

  console.log("[ZYPhor Salas] Registrando comandos slash na aplicação " + CLIENT_ID + "...");
  const registered = await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body }
  );

  const names = registered.map(command => "/" + command.name);
  console.log("[ZYPhor Salas] Registro slash concluído (" + names.length + "): " + names.join(", "));
  if (!names.includes("/config")) {
    throw new Error("O Discord não confirmou o registro de /config. Confira DISCORD_CLIENT_ID.");
  }
}

client.once("ready", async () => {
  console.log("[ZYPhor Salas] Online como " + client.user.tag);
  console.log("[ZYPhor Salas] Conectado em " + client.guilds.cache.size + " servidor(es).");
  storage.ensureDirectories();

  // Registra slash antes dos sistemas auxiliares para que uma falha neles
  // não impeça /config, /criar e /painel-owner de serem publicados.
  try {
    await registerCommands();
  } catch (error) {
    console.error("[ZYPhor Salas] FALHA AO REGISTRAR COMANDOS SLASH:", error);
  }

  try {
    await systems.initializeSystems(client);
    console.log("[ZYPhor Salas] Sistemas auxiliares inicializados.");
  } catch (error) {
    console.error("[ZYPhor Salas] Falha ao inicializar sistemas auxiliares:", error);
  }

  console.log("[ZYPhor Salas] Inicialização concluída.");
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
process.on("unhandledRejection", error => {
  console.error("[ZYPhor Salas] Promise rejeitada sem tratamento:", error);
});

client.login(TOKEN).catch(error => {
  console.error("[ZYPhor Salas] Não foi possível conectar ao Discord:", error);
  process.exitCode = 1;
});
