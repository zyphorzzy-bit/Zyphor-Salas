"use strict";
const { SlashCommandBuilder, ChannelType, PermissionFlagsBits, MessageFlags } = require("discord.js");
const storage=require("./storage"), utils=require("./utils"), panels=require("./panels");
const data=new SlashCommandBuilder().setName("config").setDescription("Configurar os canais do ZYPhor Salas")
.addChannelOption(o=>o.setName("salas").setDescription("Canal de avisos de salas criadas").addChannelTypes(ChannelType.GuildText))
.addChannelOption(o=>o.setName("compras").setDescription("Canal do painel de compras").addChannelTypes(ChannelType.GuildText))
.addChannelOption(o=>o.setName("vendas").setDescription("Canal de logs de vendas").addChannelTypes(ChannelType.GuildText))
.addChannelOption(o=>o.setName("logs").setDescription("Canal de logs de sistema").addChannelTypes(ChannelType.GuildText));
async function execute(interaction) {
  if(!interaction.guild) return interaction.reply({content:"Use dentro de um servidor.",flags:MessageFlags.Ephemeral});
  const current=storage.getGuild(interaction.guild.id);
  if(!utils.canManageConfig(interaction.guild,interaction.member,current)) return interaction.reply({content:"Você não tem permissão para configurar este servidor.",flags:MessageFlags.Ephemeral});
  const rooms=interaction.options.getChannel("salas"), purchases=interaction.options.getChannel("compras"), sales=interaction.options.getChannel("vendas"), logs=interaction.options.getChannel("logs");
  await storage.updateGuild(interaction.guild.id,g=>{
    if(rooms) g.roomChannelId=rooms.id;
    if(purchases) g.purchaseChannelId=purchases.id;
    if(sales) g.salesLogChannelId=sales.id;
    if(logs) g.systemLogChannelId=logs.id;
    return g;
  });
  await interaction.reply({content:"Configuração salva. O painel de controle está abaixo.",flags:MessageFlags.Ephemeral});
  await interaction.followUp({ ...panels.createHomePanel(),flags:MessageFlags.Ephemeral }).catch(async()=>{});
}
module.exports={data,execute};