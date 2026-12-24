"use strict";
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags }=require("discord.js");
function button(id,label,style=ButtonStyle.Secondary){return new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);}
function row(...items){return new ActionRowBuilder().addComponents(items);}
function panel(title,body,rows=[]){const box=new ContainerBuilder();box.addTextDisplayComponents(new TextDisplayBuilder().setContent("# "+title+"\n"+body));box.addSeparatorComponents(new SeparatorBuilder());return {flags:MessageFlags.IsComponentsV2,components:[box,...rows]};}
function createHomePanel(){return panel("ZYPhor Salas — Configuração","Escolha um botão para definir os canais deste servidor. O comando /config também aceita os canais diretamente.",[
 row(button("zs:config:rooms","Canal de salas"),button("zs:config:purchases","Canal de compras")),
 row(button("zs:config:sales","Canal de vendas"),button("zs:config:logs","Canal de logs")),
 row(button("zs:config:status","Ver configuração"))
]);}
function createOwnerPanel(){return panel("ZYPhor Salas — Owner Panel","Painel global do proprietário. Administre créditos e consulte o estado do sistema.",[
 row(button("zs:owner:grant","Dar salas grátis",ButtonStyle.Success),button("zs:owner:balance","Consultar saldo API")),
 row(button("zs:owner:maintenance","Alternar manutenção"),button("zs:owner:summary","Resumo global"))
]);}
function createRoomModePanel(){return panel("Criar sala","Escolha o modo de jogo. A opção 4x4 com armas específicas ainda depende de suporte confirmado pela API Nix.",[
 row(button("zs:create:ap_padrao","1x1 Normal",ButtonStyle.Primary),button("zs:create:gelo_inf","1x1 Gelo Infinito",ButtonStyle.Primary))
]);}
function createRoomConfirmPanel(mode){return panel("Confirmar criação","Modo escolhido: **"+mode+"**\nA criação utilizará 1 crédito. Configure senha e tempo de GO no formulário.",[
 row(button("zs:room:confirm:"+mode,"Configurar e criar",ButtonStyle.Success),button("zs:room:cancel","Cancelar",ButtonStyle.Danger))
]);}
module.exports={panel,createHomePanel,createOwnerPanel,createRoomModePanel,createRoomConfirmPanel};