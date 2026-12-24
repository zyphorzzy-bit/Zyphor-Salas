"use strict";
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require("discord.js");
function button(id,label,style=ButtonStyle.Secondary) { return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style); }
function row(...items) { return new ActionRowBuilder().addComponents(items); }
function panel(title,body,rows=[]) {
  const box=new ContainerBuilder();
  box.addTextDisplayComponents(new TextDisplayBuilder().setContent("# "+title+"\n"+body));
  box.addSeparatorComponents(new SeparatorBuilder());
  return { flags: MessageFlags.IsComponentsV2, components:[box,...rows] };
}
function createHomePanel() {
  return panel("ZYPhor Salas — Configuração","Configure os canais de salas e compras usando as opções do comando /config.\n\n**Canais atuais** são salvos individualmente por servidor.",[
    row(button("zs:config:rooms","Canal de salas"),button("zs:config:sales","Canal de vendas")),
    row(button("zs:config:logs","Canal de logs"),button("zs:config:status","Ver configuração"))
  ]);
}
function createOwnerPanel() {
  return panel("ZYPhor Salas — Owner Panel","Painel global do proprietário. Use os controles para administrar créditos e consultar o estado do sistema.",[
    row(button("zs:owner:grant","Dar salas grátis",ButtonStyle.Success),button("zs:owner:balance","Consultar saldo API")),
    row(button("zs:owner:maintenance","Alternar manutenção"),button("zs:owner:summary","Resumo global"))
  ]);
}
function createRoomModePanel() {
  return panel("Criar sala","Escolha o modo de jogo. A opção 4x4 com armas específicas depende de suporte confirmado pela API Nix.",[
    row(button("zs:create:ap_padrao","1x1 Normal",ButtonStyle.Primary),button("zs:create:gelo_inf","1x1 Gelo Infinito",ButtonStyle.Primary))
  ]);
}
function createRoomConfirmPanel(mode) {
  return panel("Confirmar criação","Modo escolhido: **"+mode+"**\nA criação utilizará 1 crédito. Configure senha e tempo de GO no formulário.",[
    row(button("zs:room:confirm:"+mode,"Configurar e criar",ButtonStyle.Success),button("zs:room:cancel","Cancelar",ButtonStyle.Danger))
  ]);
}
function createSimplePanel(title,description) { return panel(title,description,[row(button("zs:back","Voltar"))]); }
module.exports={panel,createHomePanel,createOwnerPanel,createRoomModePanel,createRoomConfirmPanel,createSimplePanel};