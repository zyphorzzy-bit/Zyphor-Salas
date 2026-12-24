"use strict";
const {SlashCommandBuilder}=require("discord.js");
module.exports=[new SlashCommandBuilder().setName("config").setDescription("Configurar ZYPhor Salas"),new SlashCommandBuilder().setName("criar").setDescription("Criar uma sala"),new SlashCommandBuilder().setName("saldo").setDescription("Consultar créditos"),new SlashCommandBuilder().setName("painel-owner").setDescription("Painel global do proprietário")].map(x=>x.toJSON());
