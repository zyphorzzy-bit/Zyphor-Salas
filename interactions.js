"use strict";

const { MessageFlags } = require("discord.js");
const storage = require("./storage");
const utils = require("./utils");
const panels = require("./panels");

const SYSTEMS = {
  rooms: { title: "Salas e modos", description: "Os modos são cadastrados no Dashboard. Use !c <identificador> para localizar um modo." },
  permissions: { title: "Permissões", description: "As permissões de gerenciamento serão configuradas por servidor." },
  logs: { title: "Registros", description: "Os canais de registros serão configurados nesta área." }
};

async function handleButton(interaction) {
  if (!interaction.customId.startsWith("zyphor:")) return false;
  if (!interaction.guild) {
    await interaction.reply({ content: "Este painel só funciona dentro de um servidor.", flags: MessageFlags.Ephemeral });
    return true;
  }
  const data = storage.getGuild(interaction.guild.id);
  if (!utils.canManageConfig(interaction.guild, interaction.member, data)) {
    await interaction.reply({ content: "Você não tem permissão para usar este painel.", flags: MessageFlags.Ephemeral });
    return true;
  }
  const action = interaction.customId.slice("zyphor:".length);
  if (action === "back") {
    await interaction.update(panels.createHomePanel());
    return true;
  }
  const system = SYSTEMS[action];
  if (!system) {
    await interaction.reply({ content: "Essa opção ainda não está disponível.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.update(panels.createSimplePanel(system.title, system.description));
  return true;
}

async function handleInteraction(interaction) {
  try {
    if (interaction.isButton()) return await handleButton(interaction);
    if (interaction.isStringSelectMenu() || interaction.isModalSubmit()) {
      if (String(interaction.customId || "").startsWith("zyphor:")) {
        await interaction.reply({ content: "Esta ação ainda não está disponível.", flags: MessageFlags.Ephemeral });
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error("[ZYPhor Salas] Erro na interação:", error);
    const response = { content: "Ocorreu um erro ao processar esta interação.", flags: MessageFlags.Ephemeral };
    if (interaction.replied || interaction.deferred) await interaction.followUp(response).catch(() => {});
    else await interaction.reply(response).catch(() => {});
    return true;
  }
}

module.exports = { handleInteraction, handleButton };
