"use strict";

const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const config = require("./config");
const panels = require("./panels");
const ticketSystem = require("./ticket-system");\nconst utils = require("./utils");\nconst storage = require("./storage");

const configCommand = new SlashCommandBuilder()
  .setName("config")
  .setDescription("Abrir a configuração privada do ZYPhor Salas");

const createCommand = new SlashCommandBuilder()
  .setName("criar")
  .setDescription("Localizar um modo cadastrado e abrir o painel de sala")
  .addStringOption(option =>
    option
      .setName("modo")
      .setDescription("Nome completo ou identificador do modo cadastrado")
      .setRequired(true)
      .setMaxLength(80)
  );

const ownerPanelCommand = new SlashCommandBuilder()
  .setName("painel-owner")
  .setDescription("Abrir o painel reservado ao proprietário");

const allData = [configCommand, createCommand, ownerPanelCommand];

async function executeConfig(interaction) {
  if (!interaction.guild) {
    return interaction.reply({ content: "Use este comando dentro de um servidor.", flags: MessageFlags.Ephemeral });
  }
  const data = storage.getGuild(interaction.guild.id);
  if (!utils.canManageConfig(interaction.guild, interaction.member, data)) {
    return interaction.reply({ content: "Você não tem permissão para configurar este servidor. O dono, administradores ou cargos gestores podem usar /config.", flags: MessageFlags.Ephemeral });
  }
  return interaction.reply({ ...panels.createHomePanel(interaction.guild.name), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
}

async function executeOwnerPanel(interaction) {
  if (interaction.user.id !== ticketSystem.OWNER_ID) {
    return interaction.reply({ content: "Acesso negado. Este painel é exclusivo do proprietário global.", flags: MessageFlags.Ephemeral });
  }
  if (!interaction.guild) {
    return interaction.reply({ content: "Abra este painel dentro de um servidor do bot.", flags: MessageFlags.Ephemeral });
  }
  return interaction.reply({ ...panels.createOwnerPanel(storage.getGlobal()), flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 });
}

