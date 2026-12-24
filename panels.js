"use strict";
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags }=require("discord.js");
const config=require("./config");
const emojiNames={cancelar:"cancelar",confirmar:"confirmar",alerta:"alerta",cadeado:"cadeado",estatstica:"estatstica",expulsar:"expulsar",granadadegel:"granadadegel",horario:"horario",infor:"infor",kil:"kil",listar:"listar",logs:"logs",modo:"modo",sala:"sala",saldo:"saldo",seta:"seta"};
function button(id,label,style=ButtonStyle.Secondary,emojiKey){
 const b=new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
 const emojiId=config.emojis?.[emojiKey];
 if(emojiId)b.setEmoji({id:emojiId,name:emojiNames[emojiKey]||emojiKey});
 return b;
}
function row(...items){return new ActionRowBuilder().addComponents(items);}
function panel(title,body,rows=[]){const box=new ContainerBuilder();box.addTextDisplayComponents(new TextDisplayBuilder().setContent("# "+title+"\n"+body));box.addSeparatorComponents(new SeparatorBuilder());return {flags:MessageFlags.IsComponentsV2,components:[box,...rows]};}
function createHomePanel(){return panel("ZYPhor Salas — Configuração","<:infor:1585550940377976955> Escolha um botão para definir os canais deste servidor.",[
 row(button("zs:config:rooms","Canal de salas",ButtonStyle.Secondary,"sala"),button("zs:config:purchases","Canal de compras",ButtonStyle.Secondary,"saldo")),
 row(button("zs:config:sales","Canal de vendas",ButtonStyle.Secondary,"kil"),button("zs:config:logs","Canal de logs",ButtonStyle.Secondary,"logs")),
 row(button("zs:config:status","Ver configuração",ButtonStyle.Secondary,"listar"))
]);}
function createOwnerPanel(){return panel("ZYPhor Salas — Owner Panel","<:cadeado:1585550920127746099> Painel global do proprietário. Administre créditos e consulte o estado do sistema.",[
 row(button("zs:owner:grant","Dar salas grátis",ButtonStyle.Success,"confirmar"),button("zs:owner:balance","Consultar saldo API",ButtonStyle.Secondary,"estatstica")),
 row(button("zs:owner:maintenance","Alternar manutenção",ButtonStyle.Secondary,"alerta"),button("zs:owner:summary","Resumo global",ButtonStyle.Secondary,"listar"))
]);}
function createRoomModePanel(){return panel("Criar sala","<:modo:1585550929837424672> Escolha o modo de jogo. O modo 4x4 com armas específicas depende de suporte confirmado pela API Nix.",[
 row(button("zs:create:ap_padrao","1x1 Normal",ButtonStyle.Primary,"sala"),button("zs:create:gelo_inf","1x1 Gelo Infinito",ButtonStyle.Primary,"granadadegel"))
]);}
function createRoomConfirmPanel(mode){return panel("Confirmar criação","<:alerta:1585550935541678221> Modo escolhido: **"+mode+"**\nA criação utilizará 1 crédito. Configure senha e tempo de GO.",[
 row(button("zs:room:confirm:"+mode,"Configurar e criar",ButtonStyle.Success,"confirmar"),button("zs:room:cancel","Cancelar",ButtonStyle.Danger,"cancelar"))
]);}
module.exports={panel,createHomePanel,createOwnerPanel,createRoomModePanel,createRoomConfirmPanel};